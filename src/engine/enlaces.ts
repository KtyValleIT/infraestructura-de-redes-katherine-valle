import { cotaPiso } from './alturas'
import type { Cable, Dispositivo, Proyecto } from './types'
import { modelo } from './catalog'
import { conPuertos, esDatos } from './puertos'

const cat = (d?: Dispositivo) => (d?.modeloId ? modelo(d.modeloId)?.categoria : undefined)
const dev = (p: Proyecto, id: string) => p.dispositivos.find(d => d.id === id)
/** Equipos de infraestructura de red en rack (los servidores y el patch panel no enrutan ni conmutan). */
export const esInfraRack = (d?: Dispositivo) => !!d?.rackId && ['switch', 'router', 'firewall'].includes(cat(d) ?? '')
/** Enlace de infraestructura (uplink): dato entre dos equipos de infraestructura. Convención: origen = lado usuarios, destino = lado WAN. */
export const esEnlaceInfra = (p: Proyecto, c: Cable) => esDatos(c) && esInfraRack(dev(p, c.origen)) && esInfraRack(dev(p, c.destino))
export const enlacesInfra = (p: Proyecto) => p.cables.filter(c => esEnlaceInfra(p, c))

/** Topología base determinista: conmutadores secundarios → núcleo (primer switch, preferentemente P01-SW01) → firewall (si hay) → router; routers adicionales al mismo equipo interno. */
/** Recorrido vertical del uplink entre dos equipos de rack (depende de su U). Única fuente: también la usa el movimiento de equipos. */
export function rutaUplink(p: Proyecto, a: Dispositivo, b: Dispositivo): [number, number, number][] {
  const uy = (d: Dispositivo) => cotaPiso(p, d.piso) + 0.2 + (d.uPos ?? 1) * 0.04445
  return [[a.x, uy(a), a.z], [b.x, uy(b), b.z]]
}
function enlacesBase(p: Proyecto): Cable[] {
  const infra = p.dispositivos.filter(d => esInfraRack(d)), sw = infra.filter(d => cat(d) === 'switch'), rt = infra.filter(d => cat(d) === 'router'), fw = infra.filter(d => cat(d) === 'firewall')
  if (!sw.length) return []
  const nucleo = sw.find(d => d.id === 'P01-SW01') ?? sw[0], pares: [Dispositivo, Dispositivo][] = [], interno = fw[0] ?? nucleo
  sw.filter(s => s !== nucleo).forEach(s => pares.push([s, nucleo]))
  if (fw[0]) pares.push([nucleo, fw[0]])
  rt.forEach(r => (r === rt[0] && fw[0] ? pares.push([fw[0], r]) : pares.push([interno, r])))
  return pares.filter(([a, b]) => a !== b).map(([a, b]) => ({ id: `UPL-${a.id}-${b.id}`, medio: 'cat6' as const, origen: a.id, destino: b.id, ruta: rutaUplink(p, a, b), reservaM: 0.5, patchM: 0.5 }))
}
/** Migración y generación: agrega los uplinks explícitos que faltan una sola vez (marca `infraV`). Los proyectos ya marcados no se tocan,
 *  así que un uplink eliminado a propósito no reaparece. Nunca sobrescribe cables existentes entre el mismo par de equipos. */
export function conEnlacesInfra(p: Proyecto): Proyecto {
  if (p.infraV) return conPuertos(p)
  const hay = (a: string, b: string) => p.cables.some(c => (c.origen === a && c.destino === b) || (c.origen === b && c.destino === a))
  const nuevos = enlacesBase(p).filter(c => !hay(c.origen, c.destino))
  return conPuertos({ ...p, cables: [...p.cables, ...nuevos], infraV: 1 })
}

/** Equipos de infraestructura alcanzables desde algún router vivo por enlaces no cortados (grafo no dirigido). */
export function alcanzaRouter(p: Proyecto, vivo: (id: string) => boolean, cortado: (c: Cable) => boolean): Set<string> {
  const ady = new Map<string, string[]>()
  enlacesInfra(p).filter(c => !cortado(c)).forEach(c => { ady.set(c.origen, [...(ady.get(c.origen) ?? []), c.destino]); ady.set(c.destino, [...(ady.get(c.destino) ?? []), c.origen]) })
  const vistos = new Set<string>(), cola = p.dispositivos.filter(d => esInfraRack(d) && cat(d) === 'router' && vivo(d.id)).map(d => d.id)
  cola.forEach(i => vistos.add(i))
  while (cola.length) for (const v of ady.get(cola.shift()!) ?? []) if (!vistos.has(v) && vivo(v)) { vistos.add(v); cola.push(v) }
  return vistos
}

/** Caminos físicos independientes (sin compartir equipos ni cables) desde un equipo hasta los routers: flujo máximo con división de nodos.
 *  Es redundancia FÍSICA potencial: no implica conmutación operativa (no se modelan STP, VRRP ni routing). */
export function caminosIndependientes(p: Proyecto, id: string): number {
  const cap = new Map<string, number>(), ady = new Map<string, Set<string>>()
  const arco = (a: string, b: string, c: number) => { cap.set(`${a}>${b}`, (cap.get(`${a}>${b}`) ?? 0) + c); cap.set(`${b}>${a}`, cap.get(`${b}>${a}`) ?? 0); for (const [x, y] of [[a, b], [b, a]]) (ady.get(x) ?? ady.set(x, new Set()).get(x)!).add(y) }
  const inf = esInfraRack, ids = p.dispositivos.filter(d => inf(d)).map(d => d.id)
  ids.forEach(v => arco(v + '#i', v + '#o', v === id ? 99 : 1))
  enlacesInfra(p).forEach(c => { arco(c.origen + '#o', c.destino + '#i', 1); arco(c.destino + '#o', c.origen + '#i', 1) })
  p.dispositivos.filter(d => inf(d) && cat(d) === 'router').forEach(d => arco(d.id + '#o', 'T', 99))
  if (!ids.includes(id)) return 0
  let flujo = 0
  for (;;) {
    const prev = new Map<string, string>([[id + '#i', '']]), cola = [id + '#i']
    while (cola.length && !prev.has('T')) { const v = cola.shift()!; for (const w of ady.get(v) ?? []) if (!prev.has(w) && (cap.get(`${v}>${w}`) ?? 0) > 0) { prev.set(w, v); cola.push(w) } }
    if (!prev.has('T')) return flujo
    for (let w = 'T'; prev.get(w); w = prev.get(w)!) { const v = prev.get(w)!; cap.set(`${v}>${w}`, cap.get(`${v}>${w}`)! - 1); cap.set(`${w}>${v}`, cap.get(`${w}>${v}`)! + 1) }
    flujo++
    if (flujo > 8) return flujo
  }
}
