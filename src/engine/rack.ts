import type { Dispositivo, Proyecto, Rack } from './types'
import { modelo, CATALOGO } from './catalog'
import { metricasRack, enRack } from './calc'
import { ruta } from './demo'
import { conPuertos } from './puertos'
import { esEnlaceInfra, rutaUplink } from './enlaces'

/** Categorías que se montan en rack (el AP, las cámaras y los equipos finales no). */
export const CATEG_RACK = ['switch', 'router', 'firewall', 'ups', 'bateria', 'patch', 'organizador', 'servidor', 'pdu']
export const instalable = (modeloId: string) => !!modeloId && CATEG_RACK.includes(modelo(modeloId)?.categoria)
const alto = (modeloId: string) => modelo(modeloId).u

/** Mapa U → id del equipo que la ocupa (U1 = abajo). `excluir` permite simular la posición sin el propio equipo. */
export function ocupacionU(p: Proyecto, r: Rack, excluir?: string): Map<number, string> {
  const m = new Map<number, string>()
  enRack(p, r).filter(d => d.uPos && d.id !== excluir).forEach(d => { for (let i = 0; i < alto(d.modeloId); i++) m.set(d.uPos! + i, d.id) })
  return m
}
/** Bloques contiguos de U libres, de abajo hacia arriba. */
export function bloquesLibres(p: Proyecto, r: Rack, excluir?: string): { desde: number; hasta: number; u: number }[] {
  const o = ocupacionU(p, r, excluir), out: { desde: number; hasta: number; u: number }[] = []
  let ini = 0
  for (let u = 1; u <= r.uTotal + 1; u++) {
    const libre = u <= r.uTotal && !o.has(u)
    if (libre && !ini) ini = u
    if (!libre && ini) { out.push({ desde: ini, hasta: u - 1, u: u - ini }); ini = 0 }
  }
  return out
}
/** Capacidad visible del rack. Peso/profundidad/energía solo con datos del catálogo; sin dato → null (no se inventa). */
export function capacidadRack(p: Proyecto, r: Rack) {
  const m = metricasRack(p, r), bl = bloquesLibres(p, r), ds = enRack(p, r).filter(d => d.modeloId)
  const profMax = ds.reduce((a, d) => Math.max(a, modelo(d.modeloId).profundidadMm), 0)
  const upsW = ds.reduce((a, d) => a + (modelo(d.modeloId).capW ?? 0), 0)
  return {
    uTotal: r.uTotal, uOcupadas: m.uOcupadas, uLibres: m.uLibres, ocupacion: m.ocupacion,
    mayorBloque: bl.reduce((a, b) => Math.max(a, b.u), 0), bloques: bl,
    pesoKg: m.pesoKg, maxKg: r.maxKg, kgLibres: r.maxKg - m.pesoKg,
    profMaxMm: profMax, profRackMm: r.profundidadMm,
    consumoW: m.consumoW, upsW: upsW || null, wLibres: upsW ? upsW - m.consumoW : null,
  }
}
export interface Validacion { ok: boolean; motivos: string[]; avisos: string[] }
/** ¿Cabe `modeloId` con su U inferior en `uPos`? (`excluir` = el equipo que se mueve). Bloquea: fuera del rack, superposición, profundidad y peso máximo. */
export function validarColocacion(p: Proyecto, r: Rack, modeloId: string, uPos: number, excluir?: string): Validacion {
  const m = modelo(modeloId), motivos: string[] = [], avisos: string[] = []
  if (!Number.isInteger(uPos) || uPos < 1) motivos.push('La posición debe ser una U entera desde 1.')
  else if (uPos + m.u - 1 > r.uTotal) motivos.push(`Excede el rack: necesita hasta U${uPos + m.u - 1} y el rack tiene ${r.uTotal} U.`)
  else { const o = ocupacionU(p, r, excluir), choque = new Set<string>(); for (let i = 0; i < m.u; i++) if (o.has(uPos + i)) choque.add(o.get(uPos + i)!); if (choque.size) motivos.push(`Ocupado por ${[...choque].join(', ')}.`) }
  if (m.profundidadMm > r.profundidadMm) motivos.push(`Profundidad ${m.profundidadMm} mm mayor que la del rack (${r.profundidadMm} mm).`)
  const otros = enRack(p, r).filter(d => d.id !== excluir && d.modeloId).reduce((a, d) => a + modelo(d.modeloId).pesoKg, 0)
  if (otros + m.pesoKg > r.maxKg) motivos.push(`Superaría el peso máximo (${(otros + m.pesoKg).toFixed(1)} > ${r.maxKg} kg).`)
  if (!m.verificado) avisos.push('Especificaciones del catálogo no verificadas.')
  return { ok: motivos.length === 0, motivos, avisos }
}
/** U inferior más cercana a `uDeseada` donde cabe el equipo, o null. Útil para el arrastre (snap) y el filtro de instalación. */
export function ubicacionValida(p: Proyecto, r: Rack, modeloId: string, uDeseada: number, excluir?: string): number | null {
  const lim = r.uTotal - alto(modeloId) + 1, u0 = Math.max(1, Math.min(lim, Math.round(uDeseada)))
  for (let k = 0; k <= r.uTotal; k++) for (const u of k ? [u0 - k, u0 + k] : [u0]) if (u >= 1 && u <= lim && validarColocacion(p, r, modeloId, u, excluir).ok) return u
  return null
}
const PREF: Record<string, string> = { switch: 'SW', router: 'RT', firewall: 'FW', patch: 'PP', servidor: 'SRV', organizador: 'ORG', pdu: 'PDU' }
function idNuevo(p: Proyecto, modeloId: string, piso: number): string {
  const c = modelo(modeloId).categoria, uno = c === 'ups' || c === 'bateria', pre = uno ? (c === 'ups' ? 'UPS' : 'BAT') : PREF[c] ?? 'EQ'
  for (let n = 1; ; n++) { const id = uno ? `${pre}-${String(n).padStart(2, '0')}` : `P0${piso}-${pre}${String(n).padStart(2, '0')}`; if (!p.dispositivos.some(d => d.id === id)) return id }
}
/** Tras cambiar la U o el rack de un equipo, recalcula SOLO los recorridos que dependen de él: los uplinks (altura) y, si cambió de rack, los cables que lo tocan. Los demás no se tocan. */
function recalcular(p: Proyecto, id: string, cambioRack: boolean): Proyecto {
  const por = (i: string) => p.dispositivos.find(d => d.id === i)!
  return { ...p, cables: p.cables.map(c => {
    if (c.origen !== id && c.destino !== id) return c
    if (esEnlaceInfra(p, c)) return { ...c, ruta: rutaUplink(p, por(c.origen), por(c.destino)) }
    return cambioRack ? { ...c, ruta: ruta(por(c.origen), por(c.destino), p, c.via) } : c
  }) }
}
/** Mueve un equipo ya instalado a otra U (y opcionalmente a otro rack). Mismo dispositivo: conserva id, IP, VLAN, puertos, cables y precio. Devuelve el mismo `p` si no es válido. */
export function moverEnRack(p: Proyecto, id: string, uPos: number, rackId?: string): Proyecto {
  const d = p.dispositivos.find(x => x.id === id); if (!d?.rackId || !d.modeloId) return p
  const r = p.racks.find(x => x.id === (rackId ?? d.rackId)); if (!r || !validarColocacion(p, r, d.modeloId, uPos, id).ok) return p
  if (r.id === d.rackId && d.uPos === uPos) return p
  const cambio = r.id !== d.rackId
  return conPuertos(recalcular({ ...p, dispositivos: p.dispositivos.map(x => (x.id === id ? { ...x, rackId: r.id, uPos, piso: r.piso, x: r.x, z: r.z } : x)) }, id, cambio))
}
/** Equipos del proyecto con modelo montable en rack que no están instalados (p. ej. retirados del rack). */
export const sinInstalar = (p: Proyecto) => p.dispositivos.filter(d => !d.rackId && instalable(d.modeloId))
/** Catálogo montable (opcionalmente solo lo que cabe en alguna U libre del rack). */
export const catalogoInstalable = (p: Proyecto, r: Rack) => CATALOGO.filter(m => instalable(m.id) && m.u <= r.uTotal).filter(m => ubicacionValida(p, r, m.id, 1) !== null)
/** Instala un modelo nuevo del catálogo: crea el dispositivo en el estado central (cuenta en inventario y presupuesto). No crea conexiones. */
export function instalarModelo(p: Proyecto, rackId: string, modeloId: string, uPos: number): { p: Proyecto; id: string } | null {
  const r = p.racks.find(x => x.id === rackId); if (!r || !instalable(modeloId) || !validarColocacion(p, r, modeloId, uPos).ok) return null
  const id = idNuevo(p, modeloId, r.piso), d: Dispositivo = { id, modeloId, piso: r.piso, x: r.x, z: r.z, rackId, uPos, etiqueta: id }
  return { p: conPuertos({ ...p, dispositivos: [...p.dispositivos, d] }), id }
}
/** Instala en rack un equipo existente sin instalar: mismo dispositivo (sin duplicar ni cambiar precio). */
export function instalarExistente(p: Proyecto, devId: string, rackId: string, uPos: number): Proyecto {
  const d = p.dispositivos.find(x => x.id === devId), r = p.racks.find(x => x.id === rackId)
  if (!d || d.rackId || !r || !instalable(d.modeloId) || !validarColocacion(p, r, d.modeloId, uPos).ok) return p
  return conPuertos(recalcular({ ...p, dispositivos: p.dispositivos.map(x => (x.id === devId ? { ...x, rackId, uPos, piso: r.piso, x: r.x, z: r.z } : x)) }, devId, true))
}
/** Retira el equipo del rack sin borrarlo del proyecto (queda «sin instalar»; conserva IP y VLAN). Solo si no tiene cables: retirar un equipo conectado dejaría enlaces sin extremo físico. */
export const puedeRetirar = (p: Proyecto, devId: string) => !p.cables.some(c => c.origen === devId || c.destino === devId)
export function retirarDeRack(p: Proyecto, devId: string): Proyecto {
  const d = p.dispositivos.find(x => x.id === devId); if (!d?.rackId || !puedeRetirar(p, devId)) return p
  return { ...p, dispositivos: p.dispositivos.map(x => (x.id === devId ? { ...x, rackId: undefined, uPos: undefined } : x)) }
}
