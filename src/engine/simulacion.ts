import type { Dispositivo, Proyecto } from './types'
import { modelo } from './catalog'
import { largoPermanente, largoCanal } from './calc'

/** Simulación LÓGICA por grafos y reglas. No emula protocolos ni mide tráfico real. */
export interface Fallas { off: string[]; cut: string[]; apagon: boolean }
export const SIN_FALLAS: Fallas = { off: [], cut: [], apagon: false }
export type EstadoDisp = 'ok' | 'apagado' | 'sin_enlace' | 'sin_salida'
export interface Sim { estado: Record<string, EstadoDisp>; causa: Record<string, string>; afectados: string[]; infraUp: Record<string, boolean> }
const cat = (d: Dispositivo) => (d.modeloId ? modelo(d.modeloId).categoria : 'final')
export const esInfra = (d: Dispositivo) => !!d.rackId && ['switch', 'router'].includes(cat(d))
const SERVICIOS: Record<number, string> = { 10: 'Usuarios', 20: 'WiFi / invitados', 30: 'Cámaras IP', 40: 'Telefonía IP', 50: 'Impresión' }

/** Supuestos: troncal implícito de cada switch a cada router (mismo rack); con UPS el rack y la carga PoE siguen operando durante el corte (autonomía NO calculada); equipos de oficina sin PoE requieren red eléctrica. */
export function simular(p: Proyecto, f: Fallas): Sim {
  const upsOk = !!p.upsId && !f.off.includes(p.upsDeviceId ?? '')
  const infraUp: Record<string, boolean> = {}
  p.dispositivos.filter(esInfra).forEach(d => (infraUp[d.id] = !f.off.includes(d.id) && (!f.apagon || upsOk)))
  const routers = p.dispositivos.filter(d => esInfra(d) && cat(d) === 'router')
  const salida = routers.some(r => infraUp[r.id])
  const estado: Record<string, EstadoDisp> = {}, causa: Record<string, string> = {}
  for (const d of p.dispositivos.filter(x => !x.rackId)) {
    const c = p.cables.find(x => x.origen === d.id)
    const set = (e: EstadoDisp, why: string) => { estado[d.id] = e; causa[d.id] = why }
    if (f.off.includes(d.id)) set('apagado', 'Apagado manualmente')
    else if (f.apagon && !d.cargaPoeW) set('apagado', 'Corte eléctrico: equipo sin respaldo ni PoE')
    else if (!c) set('sin_enlace', 'Sin cable asignado')
    else if (f.cut.includes(c.id)) set('sin_enlace', `Cable ${c.id} desconectado`)
    else if (!infraUp[c.destino]) set('sin_enlace', `${c.destino} sin energía o apagado${d.cargaPoeW ? ' (pierde PoE)' : ''}`)
    else if (!salida) set('sin_salida', 'Sin router operativo')
    else set('ok', 'Operativo')
  }
  return { estado, causa, afectados: Object.keys(estado).filter(k => estado[k] !== 'ok'), infraUp }
}
export function impacto(p: Proyecto, s: Sim) {
  const ds = s.afectados.map(id => p.dispositivos.find(d => d.id === id)!)
  const porServicio: Record<string, number> = {}
  ds.forEach(d => { const n = SERVICIOS[d.vlan ?? 0] ?? `VLAN ${d.vlan}`; porServicio[n] = (porServicio[n] ?? 0) + 1 })
  return { dispositivos: ds.length, usuarios: ds.filter(d => d.id.includes('-PC')).length, porServicio, internet: Object.values(s.infraUp).some(Boolean) && p.dispositivos.some(d => esInfra(d) && cat(d) === 'router' && s.infraUp[d.id]) }
}
/** Falla individual de cada elemento crítico: si deja equipos sin servicio, es punto único de fallo. */
export function puntosUnicosFallo(p: Proyecto) {
  const out: { id: string; afectados: number; motivo: string }[] = []
  for (const d of p.dispositivos.filter(esInfra)) {
    const n = simular(p, { ...SIN_FALLAS, off: [d.id] }).afectados.length
    if (n > 0) out.push({ id: d.id, afectados: n, motivo: cat(d) === 'router' ? 'Sin router alterno' : 'Sin switch alterno: los equipos conectados no tienen ruta de respaldo' })
  }
  if (!p.upsId) out.push({ id: 'Energía', afectados: p.dispositivos.length, motivo: 'Sin UPS: un corte eléctrico apaga toda la infraestructura' })
  return out
}
/** Estado de cada puerto de un switch según el cable asignado (orden de conexión = número de puerto). */
export function ledsSwitch(p: Proyecto, s: Sim, f: Fallas, swId: string): ('off' | 'on' | 'poe')[] {
  const sw = modelo(p.dispositivos.find(d => d.id === swId)!.modeloId)
  return Array.from({ length: sw.puertos }, (_, i) => {
    const c = p.cables.filter(x => x.destino === swId)[i]
    if (!c || !s.infraUp[swId] || f.cut.includes(c.id)) return 'off'
    const o = p.dispositivos.find(d => d.id === c.origen)!
    if (s.estado[o.id] === 'apagado') return 'off'
    return o.cargaPoeW ? 'poe' : 'on'
  })
}
/** Cadena: dispositivo → cable → switch → router. Longitudes del modelo. */
export function trazarConexion(p: Proyecto, id: string) {
  const c = p.cables.find(x => x.origen === id); if (!c) return null
  const rt = p.dispositivos.filter(d => esInfra(d) && cat(d) === 'router')
  return { cable: c, permanente: largoPermanente(c), canal: largoCanal(c), switch: c.destino, routers: rt.map(r => r.id),
    pasos: [id, `patch cord ${c.patchM} m`, `${c.id} (${c.medio}, ${largoPermanente(c).toFixed(1)} m)`, c.destino, ...rt.map(r => r.id)] }
}
