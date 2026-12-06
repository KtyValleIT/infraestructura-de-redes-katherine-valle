import type { Hallazgo, Proyecto, Estado } from './types'
import { modelo } from './catalog'
import { esCobre, largoPermanente, largoCanal, LIM_PERMANENTE_M, LIM_CANAL_M, metricasRack, conflictosU, cargaUPS, poeDemandaSwitch, presupuesto, vlans } from './calc'

const h = (x: Partial<Hallazgo> & Pick<Hallazgo, 'codigo' | 'elemento' | 'criterio' | 'estado'>): Hallazgo => ({
  tipo: 'diseno', calculado: null, limite: null, unidad: '', explicacion: '', recomendacion: '', critico: false, ...x })
const est = (ok: boolean): Estado => (ok ? 'cumple' : 'no_cumple')

/** Motor de reglas. Referencias: límites convencionales de cobre 90 m permanente / 100 m canal (familia TIA-568 / ISO 11801); numerales pendientes de verificar. */
export function validar(p: Proyecto): Hallazgo[] {
  const out: Hallazgo[] = []
  for (const c of p.cables.filter(esCobre)) {
    const perm = largoPermanente(c), canal = largoCanal(c)
    const f = (n: number) => n.toFixed(1)
    out.push(h({ codigo: `L-PERM-${c.id}`, elemento: c.id, criterio: 'Enlace permanente de cobre ≤ 90 m (convencional, TIA-568/ISO 11801; numeral pendiente de verificar)', tipo: 'normativo',
      estado: est(perm <= LIM_PERMANENTE_M), calculado: +perm.toFixed(2), limite: LIM_PERMANENTE_M, unidad: 'm', critico: perm > LIM_PERMANENTE_M,
      explicacion: perm > LIM_PERMANENTE_M ? `El enlace permanente excede el límite en ${f(perm - LIM_PERMANENTE_M)} m.` : 'Dentro del límite.',
      recomendacion: perm > LIM_PERMANENTE_M ? 'Optimizar recorrido, reubicar rack, agregar distribuidor de telecomunicaciones o evaluar fibra. Cambiar Cat6→Cat6A no corrige la distancia.' : '' }))
    out.push(h({ codigo: `L-CANAL-${c.id}`, elemento: c.id, criterio: 'Canal completo de cobre ≤ 100 m (convencional)', tipo: 'normativo',
      estado: est(canal <= LIM_CANAL_M), calculado: +canal.toFixed(2), limite: LIM_CANAL_M, unidad: 'm', critico: canal > LIM_CANAL_M,
      explicacion: canal > LIM_CANAL_M ? `El canal completo excede el límite en ${f(canal - LIM_CANAL_M)} m.` : 'Dentro del límite.',
      recomendacion: canal > LIM_CANAL_M ? 'Reducir recorrido o patch cords; mismas alternativas que el enlace permanente.' : '' }))
  }
  for (const r of p.racks) {
    const m = metricasRack(p, r)
    const conf = conflictosU(p, r)
    out.push(h({ codigo: `R-U-${r.id}`, elemento: r.id, criterio: 'Unidades U suficientes y sin superposición', tipo: 'fabricante',
      estado: est(m.uOcupadas <= r.uTotal && conf.length === 0), calculado: m.uOcupadas, limite: r.uTotal, unidad: 'U', critico: m.uOcupadas > r.uTotal || conf.length > 0,
      explicacion: conf.join('; ') || `${m.uOcupadas} de ${r.uTotal} U ocupadas.`, recomendacion: 'Usar rack mayor, segundo rack o reubicar equipos.' }))
    const reservaOk = m.uLibres / r.uTotal >= p.crecimiento
    out.push(h({ codigo: `R-GROW-${r.id}`, elemento: r.id, criterio: `Reserva de crecimiento ≥ ${p.crecimiento * 100}% (requerimiento cliente)`, tipo: 'cliente',
      estado: reservaOk ? 'cumple' : 'advertencia', calculado: +(m.uLibres / r.uTotal * 100).toFixed(1), limite: p.crecimiento * 100, unidad: '%',
      explicacion: `Reserva libre ${(m.uLibres / r.uTotal * 100).toFixed(0)} %.`, recomendacion: 'Ampliar rack.' }))
    out.push(h({ codigo: `R-KG-${r.id}`, elemento: r.id, criterio: 'Peso instalado ≤ carga máxima del rack', tipo: 'fabricante',
      estado: est(m.pesoKg <= r.maxKg), calculado: +m.pesoKg.toFixed(1), limite: r.maxKg, unidad: 'kg', critico: m.pesoKg > r.maxKg, explicacion: `${m.pesoKg.toFixed(1)} de ${r.maxKg} kg.`, recomendacion: 'Redistribuir peso (UPS abajo) o rack de mayor capacidad.' }))
  }
  for (const d of p.dispositivos.filter(d => d.modeloId && modelo(d.modeloId).categoria === 'switch')) {
    const m = modelo(d.modeloId), dem = poeDemandaSwitch(p, d.id)
    out.push(h({ codigo: `POE-${d.id}`, elemento: d.id, criterio: 'Demanda PoE ≤ presupuesto PoE del switch (límite del fabricante)', tipo: 'fabricante',
      estado: est(dem <= m.poeBudgetW), calculado: dem, limite: m.poeBudgetW, unidad: 'W', critico: dem > m.poeBudgetW,
      explicacion: dem > m.poeBudgetW ? `Déficit de ${dem - m.poeBudgetW} W. Es limitación de capacidad del equipo, no de una norma.` : 'Presupuesto suficiente.',
      recomendacion: 'Switch con mayor presupuesto PoE o redistribuir cargas entre switches.' }))
  }
  const ups = p.upsId ? modelo(p.upsId) : null
  if (ups) {
    const c = cargaUPS(p)
    const ok = c.w <= ups.capW! && c.va <= ups.capVA!
    out.push(h({ codigo: 'UPS-CAP', elemento: p.upsDeviceId ?? 'UPS', criterio: 'Carga ≤ capacidad UPS en W y VA (FP 0,9 supuesto)', tipo: 'fabricante',
      estado: est(ok), calculado: Math.round(Math.max(c.w / ups.capW!, c.va / ups.capVA!) * 100), limite: 100, unidad: '% de carga', critico: !ok,
      explicacion: `Carga ${c.w.toFixed(0)} W / ${c.va.toFixed(0)} VA vs UPS ${ups.capW} W / ${ups.capVA} VA. Se recomienda margen (p. ej. ≤80 %, criterio de diseño).`,
      recomendacion: 'UPS de mayor capacidad o segunda UPS.' }))
  } else out.push(h({ codigo: 'UPS-CAP', elemento: 'UPS', criterio: 'Respaldo energético', estado: 'pendiente', explicacion: 'Sin UPS definida.', recomendacion: 'Seleccionar UPS.' }))
  const ids = p.dispositivos.map(d => d.id).concat(p.cables.map(c => c.id), p.racks.map(r => r.id))
  const dup = ids.filter((x, i) => ids.indexOf(x) !== i)
  out.push(h({ codigo: 'ID-UNIQ', elemento: dup[0] ?? 'Proyecto', criterio: 'Identificadores únicos (TIA-606, criterio de administración)', tipo: 'normativo', estado: est(dup.length === 0), calculado: dup.length, limite: 0, unidad: 'duplicados', critico: false, explicacion: dup.length ? `Duplicado: ${[...new Set(dup)].join(', ')}` : 'Sin duplicados.', recomendacion: 'Regenerar etiquetas.' }))
  const ips = p.dispositivos.filter(d => d.ip).map(d => d.ip)
  const dupIp = ips.filter((x, i) => ips.indexOf(x) !== i)
  out.push(h({ codigo: 'IP-UNIQ', elemento: dupIp[0] ?? 'Red', criterio: 'Direcciones IP únicas', tipo: 'configuracion', estado: est(dupIp.length === 0), calculado: dupIp.length, limite: 0, unidad: 'duplicadas', critico: dupIp.length > 0, explicacion: dupIp.length ? `IP duplicada ${dupIp[0]}` : 'Sin duplicadas.', recomendacion: 'Reasignar direccionamiento.' }))
  for (const n of vlans(p)) out.push(h({ codigo: `NET-VLAN${n.vlan}`, elemento: `VLAN ${n.vlan}`, criterio: 'Capacidad de direccionamiento con crecimiento', tipo: 'configuracion',
    estado: n.ok ? 'cumple' : 'no_cumple', calculado: n.requeridos, limite: n.capacidad, unidad: 'hosts', critico: !n.ok,
    explicacion: `${n.hosts} hosts + ${(p.crecimiento * 100).toFixed(0)} % crecimiento = ${n.requeridos}; subred ${n.subred} admite ${n.capacidad}.`, recomendacion: 'Ampliar prefijo (p. ej. /23) o dividir la VLAN.' }))
  const pr = presupuesto(p)
  out.push(h({ codigo: 'BUDGET', elemento: 'Proyecto', criterio: 'Presupuesto ≤ presupuesto del cliente (con IVA)', tipo: 'cliente', estado: p.presupuestoClienteCLP <= 0 ? 'pendiente' : pr.diferencia >= 0 ? 'cumple' : 'advertencia', calculado: pr.total, limite: p.presupuestoClienteCLP, unidad: 'CLP', explicacion: `Diferencia ${pr.diferencia.toLocaleString('es-CL')} CLP.`, recomendacion: 'Escenario económico o reducir alcance.' }))
  out.push(h({ codigo: 'TIA607', elemento: 'Racks', criterio: 'Puesta a tierra / equipotencialidad (TIA-607, normativa SEC)', tipo: 'normativo', estado: 'pendiente', explicacion: 'No verificable sin inspección o medición en sitio.', recomendacion: 'Verificar en terreno con profesional autorizado.' }))
  return out
}
export const resumen = (hs: Hallazgo[]) => ({
  total: hs.length,
  cumple: hs.filter(x => x.estado === 'cumple').length,
  adv: hs.filter(x => x.estado === 'advertencia').length,
  no: hs.filter(x => x.estado === 'no_cumple').length,
  pend: hs.filter(x => x.estado === 'pendiente').length,
  criticos: hs.filter(x => x.critico && x.estado === 'no_cumple').length,
})
