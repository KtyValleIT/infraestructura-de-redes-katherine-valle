import type { Cable, Medio, Proyecto } from './types'
import { evaluarConexion, puertosLibresDe, MEDIOS_CONEXION } from './conexion'
import { conPuertos, problemasPuertos, recorridoFisico, esHorizontal, esFibra, type Tramo } from './puertos'
import { largoPermanente, largoCanal, esCobre, LIM_PERMANENTE_M, LIM_CANAL_M } from './calc'
import { ruta } from './demo'
import { esEnlaceInfra } from './enlaces'

/**
 * Cambio directo de una conexión existente (etapa 9.4). Reutiliza `evaluarConexion` (misma validación que la herramienta «Conectar cable»)
 * sobre el proyecto SIN el cable que se edita, de modo que sus puertos quedan libres para el nuevo trazado. Es atómico: o devuelve un
 * proyecto nuevo con el cable sustituido (misma identidad, mismo lugar en la lista) o devuelve el original sin tocar.
 * Nunca modifica IP, VLAN ni gateway.
 */
export interface CambioCx { origen?: string; destino?: string; pOrigen?: number | null; pDestino?: number | null; medio?: Medio } // null = puerto automático
export interface VistaCx {
  ok: boolean; motivo?: string; avisos: string[]; antes: string; despues?: string
  libresO: number[]; libresD: number[]; p?: Proyecto; cable?: Cable
}
const clase = (m: Medio) => (m === 'smf' || m === 'mmf' ? 'fibra' : 'cobre')
const dev = (p: Proyecto, id: string) => p.dispositivos.find(d => d.id === id)
const nomMedio = (m: Medio) => MEDIOS_CONEXION.find(x => x.m === m)?.t ?? m
/** Descripción corta de una conexión: «P01-PC1 → P01-SW01 p3 · Cat 6 · 14,2 m». */
export function describirCx(p: Proyecto, c: Cable): string {
  const e = (id: string, n?: number) => `${id}${n ? ` p${n}` : ''}`
  return `${e(c.origen, c.pOrigen)} → ${e(c.destino, c.pDestino)} · ${nomMedio(c.medio)} · ${largoCanal(c).toFixed(1)} m`
}
/** Puertos libres de un equipo para un medio si el cable `id` se retirara (incluye el que hoy ocupa). */
export function libresSin(p: Proyecto, id: string, equipo: string, medio: Medio): number[] {
  return puertosLibresDe({ ...p, cables: p.cables.filter(x => x.id !== id) }, equipo, medio)
}
export function evaluarCambio(p0: Proyecto, id: string, ch: CambioCx): VistaCx {
  const p = conPuertos(p0), c = p.cables.find(x => x.id === id)
  if (!c) return { ok: false, motivo: `El cable ${id} no existe.`, avisos: [], antes: '—', libresO: [], libresD: [] }
  const antes = describirCx(p, c), no = (motivo: string, x: Partial<VistaCx> = {}): VistaCx => ({ ok: false, motivo, avisos: [], antes, libresO: [], libresD: [], ...x })
  if (c.medio === 'power') return no('Los cables de alimentación eléctrica no se reasignan desde aquí.')
  const sin: Proyecto = { ...p, cables: p.cables.filter(x => x.id !== id) }
  const medio = ch.medio ?? c.medio, origen = ch.origen ?? c.origen, destino = ch.destino ?? c.destino, mismaClase = clase(medio) === clase(c.medio)
  const pO = ch.pOrigen === null ? undefined : ch.pOrigen ?? (origen === c.origen && mismaClase ? c.pOrigen : undefined)
  const pD = ch.pDestino === null ? undefined : ch.pDestino ?? (destino === c.destino && mismaClase ? c.pDestino : undefined)
  const r = evaluarConexion(sin, { medio, origen, destino, pOrigen: pO, pDestino: pD })
  const libresO = origen ? libresSin(p, id, origen, medio) : [], libresD = destino ? libresSin(p, id, destino, medio) : []
  if (!r.ok || !r.cable) return no(r.motivo ?? 'Conexión no válida.', { libresO, libresD })
  const n: Cable = { ...r.cable, id: c.id, reservaM: c.reservaM, patchM: c.patchM }
  const o = dev(sin, n.origen)!, d = dev(sin, n.destino)!
  if (n.origen === c.origen && n.destino === c.destino && c.via?.length) { n.via = c.via; n.ruta = ruta(o, d, sin, c.via) } // el trazado manual se conserva si los extremos no cambian
  else { n.via = undefined; n.ruta = ruta(o, d, sin) }
  if (n.destino === c.destino && c.ppId && c.ppPuerto && esHorizontal(sin, n) && !sin.cables.some(x => x.ppId === c.ppId && x.ppPuerto === c.ppPuerto)) { n.ppId = c.ppId; n.ppPuerto = c.ppPuerto }
  const pf = conPuertos({ ...p, cables: p.cables.map(x => (x.id === id ? n : x)) }), nn = pf.cables.find(x => x.id === id)!
  const pp = problemasPuertos(pf)
  if (pp.invalidos[id]) return no(pp.invalidos[id], { libresO, libresD })
  if (pp.duplicados.some(x => x.cables.includes(id))) return no('El cambio dejaría dos cables en el mismo puerto.', { libresO, libresD })
  // Advertencias técnicas (no impiden el diseño): se recalculan con la reserva real del cable.
  const avisos = r.avisos.filter(a => !/^(Enlace permanente|Canal) de /.test(a))
  const lim = esCobre(nn) && !esEnlaceInfra(pf, nn) // los límites de 90/100 m son del cobre horizontal, no de fibra ni de enlaces entre equipos de infraestructura
  if (lim && largoPermanente(nn) > LIM_PERMANENTE_M) avisos.push(`Enlace permanente de ${largoPermanente(nn).toFixed(1)} m: excede el límite convencional de ${LIM_PERMANENTE_M} m y generará un hallazgo en la auditoría.`)
  if (lim && largoCanal(nn) > LIM_CANAL_M) avisos.push(`Canal de ${largoCanal(nn).toFixed(1)} m: excede el límite convencional de ${LIM_CANAL_M} m y generará un hallazgo en la auditoría.`)
  const fin = dev(sin, nn.origen)
  if (fin && !fin.rackId && fin.vlan === undefined) avisos.push(`${fin.id} no tiene VLAN asignada: NEXORA no la modifica; revísala en «Direccionamiento».`)
  return { ok: true, avisos, antes, despues: describirCx(pf, nn), libresO, libresD, p: pf, cable: nn }
}
/** Aplica el cambio (todo o nada). */
export function cambiarConexion(p: Proyecto, id: string, ch: CambioCx): { p: Proyecto; error?: string; avisos: string[] } {
  const v = evaluarCambio(p, id, ch); return v.ok && v.p ? { p: v.p, avisos: v.avisos } : { p, error: v.motivo, avisos: [] }
}
/** Cambia la identificación de un cable (única y sin espacios). Las referencias dentro del proyecto son por posición, no por id. */
export function renombrarCable(p: Proyecto, id: string, nuevo: string): { p: Proyecto; error?: string } {
  const n = nuevo.trim()
  if (!/^[A-Za-z0-9._-]{2,40}$/.test(n)) return { p, error: 'La identificación admite letras, números, punto, guion y guion bajo (2 a 40 caracteres).' }
  if (n !== id && p.cables.some(c => c.id === n)) return { p, error: `Ya existe un cable ${n}.` }
  if (!p.cables.some(c => c.id === id)) return { p, error: `El cable ${id} no existe.` }
  return { p: { ...p, cables: p.cables.map(c => (c.id === id ? { ...c, id: n } : c)) } }
}
/** Cable (de datos) que ocupa el puerto n de un equipo, o undefined si está libre. */
export const cableEnPuerto = (p: Proyecto, devId: string, n: number) => conPuertos(p).cables.find(c => c.medio !== 'power' && ((c.destino === devId && c.pDestino === n) || (c.origen === devId && c.pOrigen === n)))
/** Trazabilidad en ambos sentidos: la misma cadena física, empezando por el equipo final o por el puerto del switch. Solo aparecen los componentes que existen. */
export function cadenaDesde(p: Proyecto, cableId: string, desde: string): Tramo[] {
  const t = recorridoFisico(p, cableId), c = p.cables.find(x => x.id === cableId)
  return c && desde === c.destino && desde !== c.origen ? [...t].reverse() : t
}
/** Clase de enlace para el inspector (los límites de 90/100 m solo aplican al cobre horizontal). */
export function tipoEnlace(p: Proyecto, c: Cable): string {
  const pf = conPuertos(p)
  if (esFibra(c)) return 'Fibra óptica (sin los límites de cobre de 90/100 m)'
  if (c.medio === 'power') return 'Alimentación eléctrica'
  if (esHorizontal(pf, c)) return 'Enlace horizontal: enlace permanente (≤ 90 m) + patch cord, canal ≤ 100 m'
  const o = dev(pf, c.origen), d = dev(pf, c.destino)
  return o?.rackId && d?.rackId ? 'Enlace entre equipos del rack (uplink / patch cord directo)' : 'Conexión directa (sin patch panel)'
}
