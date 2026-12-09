import { redesDe, hostsUsables, prefijoValido } from './direccionamiento'
import type { Cable, Dispositivo, Proyecto, Rack } from './types'
import { modelo, COSTO_CABLE_M } from './catalog'

export const LIM_PERMANENTE_M = 90
export const LIM_CANAL_M = 100
export const U_MM = 44.45
export const BTU_POR_W = 3.412
const COBRE = ['cat5e', 'cat6', 'cat6a']

export const esCobre = (c: Cable) => COBRE.includes(c.medio)
export const largoRuta = (r: [number, number, number][]) =>
  r.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - r[i - 1][0], p[1] - r[i - 1][1], p[2] - r[i - 1][2]) : 0), 0)
/** Enlace permanente modelado = recorrido físico (H+V) + reserva de instalación. Excluye patch cords. */
export const largoPermanente = (c: Cable) => largoRuta(c.ruta) + c.reservaM
/** Canal = permanente + patch cords. */
export const largoCanal = (c: Cable) => largoPermanente(c) + c.patchM
/** Cantidad a comprar con desperdicio configurable (0.1 = 10 %). */
export const metrajeCompra = (c: Cable, desperdicio = 0.1) => largoCanal(c) * (1 + desperdicio)

export const enRack = (p: Proyecto, r: Rack) => p.dispositivos.filter(d => d.rackId === r.id)
export const dispositivo = (p: Proyecto, id: string) => p.dispositivos.find(d => d.id === id)

export function poeDemandaSwitch(p: Proyecto, swId: string) {
  return p.cables.filter(c => c.destino === swId)
    .reduce((s, c) => s + (dispositivo(p, c.origen)?.cargaPoeW ?? 0), 0)
}
export function puertosUsados(p: Proyecto, swId: string) {
  return p.cables.filter(c => esCobre(c) && (c.destino === swId || c.origen === swId)).length // RJ45: fibra y alimentación no ocupan estos puertos
}
/** U ocupadas, peso, consumo (propio + PoE entregado, sin doble conteo), térmica (solo disipación propia). */
export function metricasRack(p: Proyecto, r: Rack) {
  const ds = enRack(p, r)
  const uOcupadas = ds.reduce((s, d) => s + modelo(d.modeloId).u, 0)
  const pesoKg = ds.reduce((s, d) => s + modelo(d.modeloId).pesoKg, 0)
  const propioW = ds.reduce((s, d) => s + modelo(d.modeloId).consumoW, 0)
  const poeW = ds.filter(d => modelo(d.modeloId).categoria === 'switch').reduce((s, d) => s + poeDemandaSwitch(p, d.id), 0)
  const poeBudgetW = ds.reduce((s, d) => s + modelo(d.modeloId).poeBudgetW, 0)
  const sw = ds.filter(d => modelo(d.modeloId).categoria === 'switch')
  const puertos = sw.reduce((s, d) => s + modelo(d.modeloId).puertos, 0)
  const usados = sw.reduce((s, d) => s + puertosUsados(p, d.id), 0)
  return {
    uOcupadas, uLibres: r.uTotal - uOcupadas, ocupacion: uOcupadas / r.uTotal, pesoKg,
    consumoW: propioW + poeW, propioW, poeW, poeBudgetW, puertos, usados,
    btuh: propioW * BTU_POR_W, // PoE entregado sale del rack: no se disipa dentro
  }
}
/** Superposición y desbordes de U. */
export function conflictosU(p: Proyecto, r: Rack): string[] {
  const out: string[] = []
  const ds = enRack(p, r).filter(d => d.uPos)
  ds.forEach((d, i) => {
    const a0 = d.uPos!, a1 = a0 + modelo(d.modeloId).u - 1
    if (a1 > r.uTotal) out.push(`${d.id} excede el rack (${a1}U > ${r.uTotal}U)`)
    ds.slice(i + 1).forEach(e => {
      const b0 = e.uPos!, b1 = b0 + modelo(e.modeloId).u - 1
      if (a0 <= b1 && b0 <= a1) out.push(`${d.id} se superpone con ${e.id}`)
    })
  })
  return out
}
/** UPS: carga en W y VA (FP asumido, configurable). */
export function cargaUPS(p: Proyecto, fp = 0.9) {
  const w = p.racks.reduce((s, r) => s + metricasRack(p, r).consumoW, 0)
  return { w, va: w / fp, fp }
}
/** Autonomía estimada (min): energía nominal de UPS + módulos de baterías, 80 % utilizable (supuesto), a la carga actual. */
export function autonomiaUPS(p: Proyecto) {
  const wh = p.dispositivos.filter(d => d.modeloId && d.rackId).reduce((s, d) => s + (modelo(d.modeloId).bateriaWh ?? 0), 0)
  const w = cargaUPS(p).w
  return w > 0 ? (wh * 0.8 * 60) / w : 0
}
export const kwhMes = (w: number, horas = 24) => (w * horas * 30) / 1000
export const costoEnergiaMes = (p: Proyecto) => kwhMes(cargaUPS(p).w) * p.tarifaCLPkWh

export function presupuesto(p: Proyecto, desperdicio = 0.1) {
  const lineas: { desc: string; cant: number; unidad: string; unit: number; sub: number; origen: string }[] = []
  const cuenta: Record<string, number> = {}
  p.dispositivos.filter(d => d.modeloId).forEach(d => (cuenta[d.modeloId] = (cuenta[d.modeloId] ?? 0) + 1))
  for (const [id, n] of Object.entries(cuenta)) {
    const m = modelo(id)
    lineas.push({ desc: `${m.fabricante} ${m.modelo}`, cant: n, unidad: 'un', unit: m.precioCLPNeto, sub: n * m.precioCLPNeto, origen: m.precioOrigen })
  }
  const porMedio: Record<string, number> = {}
  p.cables.forEach(c => (porMedio[c.medio] = (porMedio[c.medio] ?? 0) + metrajeCompra(c, desperdicio)))
  for (const [mid, m] of Object.entries(porMedio))
    lineas.push({ desc: `Cable ${mid} (incl. ${desperdicio * 100}% desperdicio)`, cant: Math.ceil(m), unidad: 'm', unit: COSTO_CABLE_M[mid], sub: Math.ceil(m) * COSTO_CABLE_M[mid], origen: 'estimado' })
  const equipos = lineas.reduce((s, l) => s + l.sub, 0)
  const manoObra = Math.round(equipos * 0.25), contingencia = Math.round((equipos + manoObra) * 0.05)
  lineas.push({ desc: 'Mano de obra e instalación (25 % equipos, supuesto)', cant: 1, unidad: 'gl', unit: manoObra, sub: manoObra, origen: 'estimado' })
  lineas.push({ desc: 'Contingencia (5 %, supuesto)', cant: 1, unidad: 'gl', unit: contingencia, sub: contingencia, origen: 'estimado' })
  const neto = equipos + manoObra + contingencia
  const iva = Math.round(neto * 0.19)
  return { lineas, neto, iva, total: neto + iva, diferencia: p.presupuestoClienteCLP - (neto + iva) }
}
export type { Dispositivo }

/** Por VLAN: red /prefijo, gateway, hosts, requeridos con crecimiento y capacidad (utilizables menos el gateway reservado). */
export function vlans(p: Proyecto) {
  return redesDe(p).map(r => {
    const hosts = p.dispositivos.filter(d => d.vlan === r.vlan).length, requeridos = Math.ceil(hosts * (1 + p.crecimiento))
    const capacidad = Math.max(0, hostsUsables(prefijoValido(r.prefijo) ? r.prefijo : 32) - 1)
    return { vlan: r.vlan, subred: `${r.red}/${r.prefijo}`, red: r.red, prefijo: r.prefijo, gateway: r.gateway, hosts, requeridos, capacidad, ok: requeridos <= capacidad }
  }).filter(v => v.hosts > 0)
}
