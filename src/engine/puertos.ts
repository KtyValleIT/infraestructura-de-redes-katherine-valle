import type { Cable, Dispositivo, ModeloComercial, Proyecto } from './types'
import { modelo } from './catalog'
import { esCobre, largoPermanente, largoCanal, largoRuta } from './calc'

/** Modelo de un dispositivo (undefined para equipos finales sin modelo, que tienen una sola NIC y no se validan por puerto). */
const mod = (d?: Dispositivo): ModeloComercial | undefined => (d?.modeloId ? (modelo(d.modeloId) as ModeloComercial | undefined) : undefined)
export const esFibra = (c: Cable) => c.medio === 'smf' || c.medio === 'mmf'
export const esDatos = (c: Cable) => c.medio !== 'power' // la alimentación eléctrica no usa puertos de datos
/** Puertos del dispositivo para el medio del cable: RJ45 para cobre, SFP para fibra; la alimentación no usa puertos. */
export const capacidadPuertos = (m: ModeloComercial | undefined, c: Cable) => (!m || !esDatos(c) ? 0 : esFibra(c) ? m.sfp ?? 0 : m.puertos)
const clase = (c: Cable) => (esFibra(c) ? 'fibra' : c.medio === 'power' ? 'power' : 'cobre')
const dev = (p: Proyecto, id: string) => p.dispositivos.find(d => d.id === id)
/** Enlace horizontal: cobre desde un equipo final (fuera de rack) hasta un switch; es el único tipo que termina en patch panel. */
export const esHorizontal = (p: Proyecto, c: Cable) => esCobre(c) && !dev(p, c.origen)?.rackId && mod(dev(p, c.destino))?.categoria === 'switch'
const ppDelRack = (p: Proyecto, sw: Dispositivo) => p.dispositivos.filter(d => d.rackId === sw.rackId && mod(d)?.categoria === 'patch')

/** Asigna los puertos que faltan (menor número libre): puertos de cada extremo con modelo y puerto de patch panel de los enlaces horizontales.
 *  Respeta lo ya asignado (no mueve nada) y devuelve el mismo objeto si no hay nada que asignar. */
export function conPuertos(p: Proyecto): Proyecto {
  const usados = new Map<string, Set<number>>(), uso = (k: string) => usados.get(k) ?? (usados.set(k, new Set()), usados.get(k)!)
  p.cables.forEach(c => {
    if (c.pOrigen) uso(`${c.origen}|${clase(c)}`).add(c.pOrigen)
    if (c.pDestino) uso(`${c.destino}|${clase(c)}`).add(c.pDestino)
    if (c.ppId && c.ppPuerto) uso(`${c.ppId}|pp`).add(c.ppPuerto)
  })
  const libre = (k: string, cap: number) => { const s = uso(k); for (let n = 1; n <= cap; n++) if (!s.has(n)) { s.add(n); return n } return undefined }
  let cambio = false
  const cables = p.cables.map(c => {
    const o = dev(p, c.origen), d = dev(p, c.destino), n: Cable = { ...c }
    if (esDatos(c)) {
      if (!n.pOrigen && mod(o)) n.pOrigen = libre(`${c.origen}|${clase(c)}`, capacidadPuertos(mod(o), c))
      if (!n.pDestino && mod(d)) n.pDestino = libre(`${c.destino}|${clase(c)}`, capacidadPuertos(mod(d), c))
    }
    if (esHorizontal(p, c) && d) {
      const pps = ppDelRack(p, d), pref = pps.filter(x => x.id.startsWith(d.id.replace('SW', 'PP'))), ok = n.ppId ? pps.some(x => x.id === n.ppId) : false
      if (!ok) { n.ppId = undefined; n.ppPuerto = undefined }
      if (!n.ppPuerto) for (const x of [...pref, ...pps.filter(y => !pref.includes(y))]) { const k = libre(`${x.id}|pp`, modelo(x.modeloId).puertos); if (k) { n.ppId = x.id; n.ppPuerto = k; break } }
    }
    if (n.pOrigen !== c.pOrigen || n.pDestino !== c.pDestino || n.ppId !== c.ppId || n.ppPuerto !== c.ppPuerto) { cambio = true; return n }
    return c
  })
  return cambio ? { ...p, cables } : p
}

export interface ProblemasPuertos {
  duplicados: { clave: string; cables: string[] }[]
  /** cableId -> motivo (puerto inexistente, sin puerto compatible o patch panel inexistente) */
  invalidos: Record<string, string>
  /** puertos ocupados por dispositivo y medio */
  uso: Record<string, { cobre: number; fibra: number }>
  /** puertos ocupados por patch panel */
  pp: Record<string, number>
  sinPP: Record<string, string[]> // rackId -> cables horizontales sin puerto de patch panel
}
export function problemasPuertos(p0: Proyecto): ProblemasPuertos {
  const p = conPuertos(p0), r: ProblemasPuertos = { duplicados: [], invalidos: {}, uso: {}, pp: {}, sinPP: {} }, vistos = new Map<string, string[]>()
  const ver = (k: string, id: string) => vistos.set(k, [...(vistos.get(k) ?? []), id])
  for (const c of p.cables) {
    for (const [lado, id, n] of [['origen', c.origen, c.pOrigen], ['destino', c.destino, c.pDestino]] as const) {
      const d = dev(p, id), m = mod(d)
      if (!m || !esDatos(c)) continue
      const cap = capacidadPuertos(m, c), cl = clase(c)
      if (cl !== 'power') (r.uso[id] ??= { cobre: 0, fibra: 0 })[cl === 'fibra' ? 'fibra' : 'cobre']++
      if (!n) r.invalidos[c.id] = `Sin puerto ${cl === 'fibra' ? 'SFP' : 'RJ45'} disponible en ${id} (${m.modelo}) para ${c.medio}: ${cap === 0 ? 'el equipo no tiene puertos de ese tipo' : 'todos ocupados'}.`
      else if (n > cap) r.invalidos[c.id] = `Puerto ${n} inexistente en ${id} (${m.modelo} tiene ${cap} ${cl === 'fibra' ? 'SFP' : 'RJ45'}), lado ${lado}.`
      else ver(`${id}|${cl}|${n}`, c.id)
    }
    if (c.ppId) {
      const pp = dev(p, c.ppId), m = mod(pp)
      if (!m) r.invalidos[c.id] = `Patch panel ${c.ppId} inexistente.`
      else { r.pp[c.ppId] = (r.pp[c.ppId] ?? 0) + 1; if (!c.ppPuerto || c.ppPuerto > m.puertos) r.invalidos[c.id] = `Puerto ${c.ppPuerto ?? '—'} inexistente en ${c.ppId} (${m.puertos} puertos).`; else ver(`${c.ppId}|pp|${c.ppPuerto}`, c.id) }
    } else if (esHorizontal(p, c)) (r.sinPP[dev(p, c.destino)?.rackId ?? '—'] ??= []).push(c.id)
  }
  vistos.forEach((cables, clave) => cables.length > 1 && r.duplicados.push({ clave, cables }))
  return r
}

/** Asigna manualmente el puerto del switch (lado destino); rechaza puertos inexistentes u ocupados. */
export function asignarPuertoDestino(p: Proyecto, cableId: string, n: number): Proyecto {
  const c = p.cables.find(x => x.id === cableId), d = c && dev(p, c.destino); if (!c || !d || !Number.isInteger(n) || n < 1 || n > capacidadPuertos(mod(d), c)) return p
  if (p.cables.some(x => x.id !== c.id && x.destino === c.destino && x.pDestino === n && clase(x) === clase(c))) return p
  return { ...p, cables: p.cables.map(x => (x.id === cableId ? { ...x, pDestino: n } : x)) }
}
export const puertosLibres = (p: Proyecto, swId: string, c: Cable) => {
  const cap = capacidadPuertos(mod(dev(p, swId)), c), ocup = new Set(p.cables.filter(x => x.destino === swId && x.id !== c.id && clase(x) === clase(c)).map(x => x.pDestino))
  return Array.from({ length: cap }, (_, i) => i + 1).filter(n => !ocup.has(n))
}

export interface Tramo { tipo: string; etiqueta: string; detalle: string }
/** Recorrido físico de un cable: cobre horizontal = equipo → toma → enlace permanente → patch panel → patch cord → switch; fibra y alimentación = enlace directo sin patch panel de cobre. */
export function recorridoFisico(p0: Proyecto, cableId: string): Tramo[] {
  const p = conPuertos(p0), c = p.cables.find(x => x.id === cableId); if (!c) return []
  const o = dev(p, c.origen), d = dev(p, c.destino), pu = (id: string, n?: number) => (mod(dev(p, id)) && esDatos(c) ? ` · puerto ${esFibra(c) ? 'SFP' : ''}${n ?? '—'}` : '')
  const extremo = (t: string, x: Dispositivo | undefined, id: string, n?: number): Tramo => ({ tipo: t, etiqueta: id, detalle: `${x?.rackId ? 'en rack' : 'equipo final'}${x?.ip ? ` · ${x.ip}` : ''}${pu(id, n)}${x ? '' : ' · NO EXISTE'}` })
  if (esHorizontal(p, c)) return [
    extremo('Dispositivo final', o, c.origen, c.pOrigen),
    { tipo: 'Toma de red', etiqueta: `TO-${c.origen}`, detalle: 'salida de pared (identificador derivado)' },
    { tipo: 'Enlace permanente', etiqueta: c.id, detalle: `${c.medio} · ${largoPermanente(c).toFixed(1)} m (ruta ${largoRuta(c.ruta).toFixed(1)} + reserva ${c.reservaM}) · límite 90 m` },
    { tipo: 'Patch panel', etiqueta: c.ppId ?? 'sin asignar', detalle: c.ppId ? `puerto ${c.ppPuerto ?? '—'}` : 'sin puerto de patch panel (terminación directa)' },
    { tipo: 'Patch cord', etiqueta: `PC-${c.id}`, detalle: `${c.patchM} m de patch cords en el canal (convención: usuario + rack) · canal total ${largoCanal(c).toFixed(1)} m · límite 100 m` },
    extremo('Switch', d, c.destino, c.pDestino)]
  const largo = largoRuta(c.ruta) + c.reservaM
  return [extremo('Origen', o, c.origen, c.pOrigen), { tipo: esFibra(c) ? 'Fibra óptica' : c.medio === 'power' ? 'Alimentación eléctrica' : o?.rackId && d?.rackId ? 'Uplink' : 'Cable', etiqueta: c.id, detalle: `${c.medio} · ${largo.toFixed(1)} m${esCobre(c) ? ' (patch cord directo)' : esFibra(c) ? ' (no aplican los límites de cobre 90/100 m)' : ''}` }, extremo('Destino', d, c.destino, c.pDestino)]
}
