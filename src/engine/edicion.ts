import type { Cable, Dispositivo, Proyecto } from './types'
import { modelo, COSTO_CABLE_M } from './catalog'
import { esPlanta, quitarPlanta, huellaDe } from './planta'
import { ruta } from './demo'
import { reservarIP } from './direccionamiento'
import { puertosUsados, esCobre } from './calc'
import { conPuertos, esFibra } from './puertos'
/** Reubica un rack y sus equipos; recalcula la ruta física de todo cable que termina en equipos del rack. */
export function moverRack(p: Proyecto, id: string, x: number, z: number): Proyecto {
  const r = p.racks.find(k => k.id === id); if (!r) return p
  const dispositivos = p.dispositivos.map(d => (d.rackId === id ? { ...d, x, z } : d))
  const por = (i: string) => dispositivos.find(d => d.id === i)!
  const cables = p.cables.map(c => (por(c.destino)?.rackId === id || por(c.origen)?.rackId === id ? { ...c, ruta: ruta(por(c.origen), por(c.destino), p, c.via) } : c))
  return { ...p, racks: p.racks.map(k => (k.id === id ? { ...k, x, z } : k)), dispositivos, cables }
}
/** Texto codificado en el QR: identificador consultable, sin datos sensibles. */
export const textoQR = (p: Proyecto, id: string) => `NEXORA|${p.nombre}|${id}`
export function etiquetas(p: Proyecto) {
  return [
    ...p.racks.map(r => ({ id: r.id, tipo: 'Rack', detalle: `${r.uTotal} U · piso ${r.piso}` })),
    ...p.dispositivos.filter(d => d.rackId).map(d => ({ id: d.id, tipo: 'Equipo', detalle: `${d.modeloId} · U${d.uPos}` })),
    ...p.cables.map(c => ({ id: c.id, tipo: 'Cable', detalle: `${c.origen} → ${c.destino} · ${c.medio}` })),
  ]
}

/** Tipos de equipo final que se pueden colocar en el plano. VLAN y PoE son valores ESTIMADOS (mismos que el generador). */
export type TipoFinal = 'pc' | 'telefono' | 'camara' | 'impresora' | 'ap'
export const TIPOS_FINAL: Record<TipoFinal, { pref: string; nombre: string; vlan: number; poe: number; modeloId?: string }> = {
  pc: { pref: 'PC', nombre: 'Computador', vlan: 10, poe: 0 },
  telefono: { pref: 'TEL', nombre: 'Teléfono IP', vlan: 40, poe: 7 },
  camara: { pref: 'CAM', nombre: 'Cámara IP', vlan: 30, poe: 12 },
  impresora: { pref: 'IMP', nombre: 'Impresora', vlan: 50, poe: 0 },
  ap: { pref: 'AP', nombre: 'Access point', vlan: 10, poe: 13, modeloId: 'ap-omada' },
}
export const esFinal = (d: Dispositivo) => !d.rackId
const redondea = (v: number) => Math.round(v * 2) / 2
const limita = (v: number, max: number) => Math.min(max - 0.5, Math.max(0.5, redondea(v)))
const hw = (p: Proyecto) => huellaDe(p).w, hd = (p: Proyecto) => huellaDe(p).d
/** Switch de destino: el del piso (prefijo P0n-SW) con más puertos libres; sin puerto libre en ninguno no se crea cable (nunca se sobrepasa la capacidad en silencio). */
function switchDestino(p: Proyecto, piso: number): Dispositivo | undefined {
  const sws = p.dispositivos.filter(d => d.modeloId && modelo(d.modeloId).categoria === 'switch')
  const del = sws.filter(d => d.id.startsWith(`P0${piso}-SW`)), cand = del.length ? del : sws
  const libres = (d: Dispositivo) => modelo(d.modeloId).puertos - puertosUsados(p, d.id)
  const mejor = cand.sort((a, b) => libres(b) - libres(a))[0]
  return mejor && libres(mejor) > 0 ? mejor : undefined
}
/** Coloca un equipo final y lo cablea (cat6) al switch del piso. Sin switch o sin puerto libre: lo agrega sin cable (la validación CONEX y la simulación lo mostrarán). */
export function agregarFinal(p: Proyecto, tipo: TipoFinal, piso: number, x: number, z: number): { p: Proyecto; id: string } {
  const t = TIPOS_FINAL[tipo]
  let n = 1; while (p.dispositivos.some(d => d.id === `P0${piso}-${t.pref}${n}`)) n++
  const id = `P0${piso}-${t.pref}${n}`
  const rs = reservarIP(p, t.vlan); p = rs.p
  const d: Dispositivo = { id, modeloId: t.modeloId ?? '', piso, x: limita(x, hw(p)), z: limita(z, hd(p)), etiqueta: id, vlan: t.vlan, ip: rs.ip, prefijo: rs.ip ? rs.prefijo : undefined, cargaPoeW: t.poe || undefined }
  const sw = switchDestino(p, piso)
  const cables: Cable[] = sw ? [...p.cables, { id: `CBL-${id}`, medio: 'cat6', origen: id, destino: sw.id, ruta: ruta(d, sw, p), reservaM: 3, patchM: 5 }] : p.cables
  return { p: conPuertos({ ...p, dispositivos: [...p.dispositivos, d], cables }), id }
}
/** Mueve un equipo final y recalcula la ruta de sus cables. */
export function moverFinal(p: Proyecto, id: string, x: number, z: number): Proyecto {
  const d = p.dispositivos.find(k => k.id === id); if (!d || !esFinal(d)) return p
  const n = { ...d, x: limita(x, hw(p)), z: limita(z, hd(p)) }
  const dispositivos = p.dispositivos.map(k => (k.id === id ? n : k))
  const por = (i: string) => dispositivos.find(k => k.id === i)!
  return { ...p, dispositivos, cables: p.cables.map(c => (c.origen === id || c.destino === id ? { ...c, ruta: ruta(por(c.origen), por(c.destino), p, c.via) } : c)) }
}
/** Agrega un rack vacío de 24 U (peso máx. referencial 80 kg). Sus equipos se agregan aparte. */
export function agregarRack(p: Proyecto, piso: number, x: number, z: number): { p: Proyecto; id: string } {
  let n = p.racks.length + 1; while (p.racks.some(r => r.id === `RACK-0${n}`)) n++
  const id = `RACK-0${n}`
  return { p: { ...p, racks: [...p.racks, { id, piso, x: limita(x, hw(p)), z: limita(z, hd(p)), uTotal: 24, maxKg: 80, profundidadMm: 800 }] }, id }
}
/** ¿Se puede eliminar este elemento desde el plano? Equipos finales y racks sí (nunca el último rack: varias vistas lo necesitan); equipos dentro de un rack no (se rediseñan con el generador). */
export const eliminable = (p: Proyecto, id: string) => esPlanta(p, id) || (p.racks.length > 1 && p.racks.some(r => r.id === id)) || !!p.dispositivos.find(d => d.id === id && esFinal(d))
/** Elimina un equipo final (con sus cables) o un rack (con sus equipos y todos los cables que tocan esos equipos). */
export function quitarElemento(p: Proyecto, id: string): Proyecto {
  if (!eliminable(p, id)) return p
  if (esPlanta(p, id)) return quitarPlanta(p, id)
  const rack = p.racks.find(r => r.id === id)
  const fuera = new Set(rack ? p.dispositivos.filter(d => d.rackId === id).map(d => d.id) : [id])
  const dispositivos = p.dispositivos.filter(d => !fuera.has(d.id))
  const upsFuera = p.upsDeviceId && fuera.has(p.upsDeviceId)
  return { ...p, racks: p.racks.filter(r => r.id !== id), dispositivos, cables: p.cables.filter(c => !fuera.has(c.origen) && !fuera.has(c.destino)), ...(upsFuera ? { upsId: undefined, upsDeviceId: undefined } : {}) }
}

/** Elimina un cable (desconecta el equipo). No toca ningún otro elemento: el equipo queda sin enlace y la validación lo advierte. */
export const quitarCable = (p: Proyecto, id: string): Proyecto => (p.cables.some(c => c.id === id) ? { ...p, cables: p.cables.filter(c => c.id !== id) } : p)
/** Modifica medio y/o márgenes (reserva y patch, m) de un cable; el largo de la ruta se conserva. Valores inválidos se ignoran. */
export function editarCable(p: Proyecto, id: string, cambio: { medio?: Cable['medio']; reservaM?: number; patchM?: number }): Proyecto {
  const c = p.cables.find(x => x.id === id); if (!c) return p
  const num = (v: number | undefined, actual: number) => (v === undefined || !Number.isFinite(v) ? actual : Math.min(500, Math.max(0, v)))
  const cambia = !!cambio.medio && cambio.medio in COSTO_CABLE_M && (esFibra({ ...c, medio: cambio.medio }) !== esFibra(c) || esCobre({ ...c, medio: cambio.medio }) !== esCobre(c)) // cambia de cobre/fibra/alimentación: la numeración de puertos ya no aplica
  const n: Cable = { ...c, ...(cambia ? { pOrigen: undefined, pDestino: undefined, ppId: undefined, ppPuerto: undefined } : {}), medio: cambio.medio && cambio.medio in COSTO_CABLE_M ? cambio.medio : c.medio, reservaM: num(cambio.reservaM, c.reservaM), patchM: num(cambio.patchM, c.patchM) }
  return conPuertos({ ...p, cables: p.cables.map(x => (x.id === id ? n : x)) })
}
/** Potencia PoE (W) que consume un equipo final. */
export function editarPoe(p: Proyecto, id: string, w: number): Proyecto {
  const d = p.dispositivos.find(x => x.id === id); if (!d || !esFinal(d) || !Number.isFinite(w)) return p
  const v = Math.min(100, Math.max(0, w))
  return { ...p, dispositivos: p.dispositivos.map(x => (x.id === id ? { ...x, cargaPoeW: v || undefined } : x)) }
}
