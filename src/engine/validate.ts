import { alcanzaRouter, esEnlaceInfra, esInfraRack } from './enlaces'
import type { Hallazgo, Proyecto, Estado } from './types'
import { modelo } from './catalog'
import { problemasIP } from './direccionamiento'
import { problemasWifi } from './wifi'
import { SIN_FALLAS, type Fallas } from './simulacion'
import { problemasPuertos } from './puertos'
import { esCobre, largoPermanente, largoCanal, LIM_PERMANENTE_M, LIM_CANAL_M, metricasRack, conflictosU, cargaUPS, autonomiaUPS, poeDemandaSwitch, puertosUsados, presupuesto, vlans } from './calc'

const h = (x: Partial<Hallazgo> & Pick<Hallazgo, 'codigo' | 'elemento' | 'criterio' | 'estado'>): Hallazgo => ({
  tipo: 'diseno', calculado: null, limite: null, unidad: '', explicacion: '', recomendacion: '', critico: false, ...x })
const est = (ok: boolean): Estado => (ok ? 'cumple' : 'no_cumple')

/** Motor de reglas. Referencias: límites convencionales de cobre 90 m permanente / 100 m canal (familia TIA-568 / ISO 11801); numerales pendientes de verificar. */
export function validar(p: Proyecto, fallas: Fallas = SIN_FALLAS): Hallazgo[] {
  const out: Hallazgo[] = []
  for (const c of p.cables.filter(c => esCobre(c) && !esEnlaceInfra(p, c))) { // los uplinks son patch cords dentro del rack: no son enlaces permanentes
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
      explicacion: `Carga ${c.w.toFixed(0)} W / ${c.va.toFixed(0)} VA vs UPS ${ups.capW} W / ${ups.capVA} VA. Se recomienda margen (p. ej. ≤80 %, criterio de diseño). Autonomía estimada: ${autonomiaUPS(p).toFixed(0)} min (80 % de la energía nominal, supuesto).`,
      recomendacion: 'UPS de mayor capacidad o segunda UPS.' }))
  } else out.push(h({ codigo: 'UPS-CAP', elemento: 'UPS', criterio: 'Respaldo energético', estado: 'pendiente', explicacion: 'Sin UPS definida.', recomendacion: 'Seleccionar UPS.' }))
  const pp = problemasPuertos(p)
  for (const d of p.dispositivos.filter(x => x.modeloId && modelo(x.modeloId).categoria === 'switch')) {
    const m = modelo(d.modeloId), u = pp.uso[d.id]?.cobre ?? 0, f = pp.uso[d.id]?.fibra ?? 0, ok = u <= m.puertos
    out.push(h({ codigo: `PORTS-${d.id}`, elemento: d.id, criterio: 'Puertos RJ45 ocupados ≤ puertos del switch (incompatibilidad técnica)', tipo: 'fabricante', estado: est(ok), calculado: u, limite: m.puertos, unidad: 'puertos', critico: !ok,
      explicacion: `${d.id} (${m.modelo}) tiene ${u} cables de cobre conectados y ${m.puertos} puertos RJ45.`, recomendacion: 'Sustituir por un switch con más puertos, agregar otro switch o mover equipos a otro switch.' }))
    if (f > 0) out.push(h({ codigo: `SFP-${d.id}`, elemento: d.id, criterio: 'Enlaces de fibra ≤ puertos SFP del switch (compatibilidad del medio)', tipo: 'fabricante', estado: est(f <= (m.sfp ?? 0)), calculado: f, limite: m.sfp ?? 0, unidad: 'puertos SFP', critico: f > (m.sfp ?? 0),
      explicacion: `${f} enlace(s) de fibra hacia ${d.id}; el modelo tiene ${m.sfp ?? 0} puertos SFP.`, recomendacion: 'Usar un switch con puertos SFP suficientes o convertidor de medios.' }))
  }
  for (const d of pp.duplicados) out.push(h({ codigo: `PORT-DUP-${d.clave.replace(/\|/g, '-')}`, elemento: d.cables[0], criterio: 'Un puerto no puede tener dos cables (identificación única de puertos)', tipo: 'conectividad', estado: 'no_cumple', calculado: d.cables.length, limite: 1, unidad: 'cables por puerto', critico: true,
    explicacion: `Puerto ${d.clave.split('|').join(' / ')} compartido por ${d.cables.join(', ')}.`, recomendacion: 'Reasignar uno de los cables a un puerto libre.' }))
  for (const [id, motivo] of Object.entries(pp.invalidos)) out.push(h({ codigo: `PORT-REF-${id}`, elemento: id, criterio: 'Conexión hacia un puerto existente y compatible con el medio', tipo: 'conectividad', estado: 'no_cumple', calculado: 0, limite: 1, unidad: 'puertos válidos', critico: true, explicacion: motivo + ' El enlace se considera sin conectividad en la simulación.', recomendacion: 'Elegir un puerto existente del equipo o un modelo/medio compatible.' }))
  for (const d of p.dispositivos.filter(x => x.modeloId && modelo(x.modeloId).categoria === 'patch')) {
    const m = modelo(d.modeloId), u = pp.pp[d.id] ?? 0
    out.push(h({ codigo: `PP-${d.id}`, elemento: d.id, criterio: 'Enlaces horizontales terminados ≤ puertos del patch panel', tipo: 'fabricante', estado: est(u <= m.puertos), calculado: u, limite: m.puertos, unidad: 'puertos', critico: u > m.puertos, explicacion: `${u} de ${m.puertos} puertos ocupados en ${d.id}.`, recomendacion: 'Agregar otro patch panel.' }))
  }
  for (const [rack, ids] of Object.entries(pp.sinPP)) { const hay = p.dispositivos.some(d => d.rackId === rack && d.modeloId && modelo(d.modeloId).categoria === 'patch')
    out.push(h({ codigo: `PP-FALTA-${rack}`, elemento: rack, criterio: 'Enlaces horizontales de cobre con puerto de patch panel (la fibra y la alimentación no pasan por patch panel de cobre)', tipo: 'diseno', estado: hay ? 'no_cumple' : 'advertencia', calculado: ids.length, limite: 0, unidad: 'enlaces sin puerto de patch panel', critico: false,
      explicacion: `${ids.length} enlace(s) sin puerto de patch panel (${ids.slice(0, 4).join(', ')}${ids.length > 4 ? '…' : ''}). ${hay ? 'Los patch panels existentes están llenos.' : 'El rack no tiene patch panel: terminación directa en el switch.'}`, recomendacion: 'Agregar un patch panel de 24 puertos al rack.' })) }
  if (p.infraV && p.dispositivos.some(d => esInfraRack(d) && modelo(d.modeloId).categoria === 'router')) {
    const alc = alcanzaRouter(p, () => true, c => !!pp.invalidos[c.id])
    for (const d of p.dispositivos.filter(x => esInfraRack(x) && modelo(x.modeloId).categoria !== 'router' && !alc.has(x.id)))
      out.push(h({ codigo: `ENL-${d.id}`, elemento: d.id, criterio: 'Enlace de infraestructura hacia el router (pérdida de conectividad)', tipo: 'conectividad', estado: 'no_cumple', calculado: 0, limite: 1, unidad: 'caminos', critico: true,
        explicacion: `${d.id} no tiene un camino de uplinks válidos hasta un router: sus equipos quedan sin salida.`, recomendacion: 'Conectar el equipo (uplink) a un switch o firewall con puerto libre y compatible, o reponer el enlace eliminado.' }))
  }
  const conCable = new Set(p.cables.flatMap(c => [c.origen, c.destino]))
  for (const d of p.dispositivos.filter(x => !x.rackId && !conCable.has(x.id)))
    out.push(h({ codigo: `CONEX-${d.id}`, elemento: d.id, criterio: 'Equipo final con enlace de red (pérdida de conectividad)', tipo: 'conectividad', estado: 'no_cumple', calculado: 0, limite: 1, unidad: 'enlaces', critico: true,
      explicacion: `${d.id} no tiene cable: no recibe red${d.cargaPoeW ? ' ni PoE' : ''}.`, recomendacion: 'Conectarlo a un switch con puerto libre (o agregar puertos) y tender el cable.' }))
  const idsD = new Set(p.dispositivos.map(d => d.id)), huerf = p.cables.filter(c => !idsD.has(c.origen) || !idsD.has(c.destino)).map(c => c.id), dupC = p.cables.map(c => c.id).filter((x, i, a) => a.indexOf(x) !== i)
  if (huerf.length || dupC.length) out.push(h({ codigo: 'INT-REF', elemento: huerf[0] ?? dupC[0], criterio: 'Integridad: cables con extremos existentes e identificadores únicos', tipo: 'conectividad', estado: 'no_cumple', calculado: huerf.length + dupC.length, limite: 0, unidad: 'referencias inválidas', critico: true,
    explicacion: `Cables con extremos inexistentes: ${huerf.join(', ') || '—'}; identificadores duplicados: ${dupC.join(', ') || '—'}.`, recomendacion: 'Eliminar o reconectar los cables afectados.' }))
  const q = p.requisitos
  if (q) {
    const srv = p.dispositivos.filter(d => d.modeloId === 'srv-1u').length
    if (q.servidores != null) out.push(h({ codigo: 'REQ-SRV', elemento: 'Servidores', criterio: 'Servidores declarados incluidos en el diseño', tipo: 'cliente', estado: est(srv >= q.servidores), calculado: srv, limite: q.servidores, unidad: 'servidores', explicacion: `${srv} de ${q.servidores} servidores declarados están en el rack.`, recomendacion: 'Agregar servidores o ampliar rack.' }))
    if (q.puntosRed != null) { const cab = p.cables.length; out.push(h({ codigo: 'REQ-PTO', elemento: 'Puntos de red', criterio: 'Puntos de red cableados ≥ declarados', tipo: 'cliente', estado: est(cab >= q.puntosRed), calculado: cab, limite: q.puntosRed, unidad: 'puntos', explicacion: `${cab} enlaces cableados vs ${q.puntosRed} puntos declarados.`, recomendacion: 'Agregar tomas al diseño.' })) }
    if (q.vlans != null) { const n = new Set(p.dispositivos.filter(d => d.vlan !== undefined).map(d => d.vlan)).size; out.push(h({ codigo: 'REQ-VLAN', elemento: 'VLAN', criterio: 'VLAN definidas ≥ solicitadas', tipo: 'cliente', estado: n >= q.vlans ? 'cumple' : 'advertencia', calculado: n, limite: q.vlans, unidad: 'VLAN', explicacion: `${n} VLAN definidas vs ${q.vlans} solicitadas.`, recomendacion: 'Definir con el cliente el criterio de las VLAN adicionales.' })) }
    if (q.autonomiaMin != null && p.upsId) { const a = autonomiaUPS(p); out.push(h({ codigo: 'UPS-AUT', elemento: p.upsDeviceId ?? 'UPS', criterio: 'Autonomía estimada ≥ solicitada (80 % de energía nominal, supuesto)', tipo: 'cliente', estado: est(a >= q.autonomiaMin), calculado: Math.round(a), limite: q.autonomiaMin, unidad: 'min', explicacion: `Autonomía estimada ${a.toFixed(0)} min a ${cargaUPS(p).w.toFixed(0)} W.`, recomendacion: 'Más módulos de baterías, UPS mayor o generador.' })) }
    if (q.redundancia) { const r = p.dispositivos.filter(d => d.modeloId && modelo(d.modeloId).categoria === 'router').length; out.push(h({ codigo: 'REQ-RED', elemento: 'Routers', criterio: 'Redundancia solicitada: ≥ 2 routers de salida', tipo: 'cliente', estado: est(r >= 2), calculado: r, limite: 2, unidad: 'routers', explicacion: `${r} router(s) en el diseño; la conmutación automática (VRRP/failover) queda por configurar.`, recomendacion: 'Agregar segundo router y enlace WAN.' })) }
    if (q.firewall) { const f = p.dispositivos.some(d => d.modeloId && modelo(d.modeloId).categoria === 'firewall'); out.push(h({ codigo: 'REQ-FW', elemento: 'Firewall', criterio: 'Firewall solicitado presente en el diseño', tipo: 'cliente', estado: est(f), explicacion: f ? 'Equipo UTM de referencia en rack; reglas por definir.' : 'No hay firewall.', recomendacion: 'Agregar firewall.' })) }
  }
  const ids = p.dispositivos.map(d => d.id).concat(p.cables.map(c => c.id), p.racks.map(r => r.id))
  const dup = ids.filter((x, i) => ids.indexOf(x) !== i)
  out.push(h({ codigo: 'ID-UNIQ', elemento: dup[0] ?? 'Proyecto', criterio: 'Identificadores únicos (TIA-606, criterio de administración)', tipo: 'normativo', estado: est(dup.length === 0), calculado: dup.length, limite: 0, unidad: 'duplicados', critico: false, explicacion: dup.length ? `Duplicado: ${[...new Set(dup)].join(', ')}` : 'Sin duplicados.', recomendacion: 'Regenerar etiquetas.' }))
  const ips = p.dispositivos.filter(d => d.ip).map(d => d.ip)
  const dupIp = ips.filter((x, i) => ips.indexOf(x) !== i)
  out.push(h({ codigo: 'IP-UNIQ', elemento: dupIp[0] ?? 'Red', criterio: 'Direcciones IP únicas', tipo: 'configuracion', estado: est(dupIp.length === 0), calculado: dupIp.length, limite: 0, unidad: 'duplicadas', critico: dupIp.length > 0, explicacion: dupIp.length ? `IP duplicada ${dupIp[0]}` : 'Sin duplicadas.', recomendacion: 'Reasignar direccionamiento.' }))
  for (const n of vlans(p)) out.push(h({ codigo: `NET-VLAN${n.vlan}`, elemento: `VLAN ${n.vlan}`, criterio: 'Capacidad de direccionamiento con crecimiento', tipo: 'configuracion',
    estado: n.ok ? 'cumple' : 'no_cumple', calculado: n.requeridos, limite: n.capacidad, unidad: 'hosts', critico: !n.ok,
    explicacion: `${n.hosts} hosts + ${(p.crecimiento * 100).toFixed(0)} % crecimiento = ${n.requeridos}; subred ${n.subred} admite ${n.capacidad} equipos (se reservan red, broadcast y gateway).`, recomendacion: 'Ampliar prefijo (p. ej. /23) o dividir la VLAN.' }))
  for (const q2 of problemasIP(p)) out.push(h({ codigo: q2.codigo, elemento: q2.elemento, criterio: q2.criterio, tipo: 'configuracion', estado: q2.estado, calculado: q2.calculado ?? null, limite: q2.limite ?? null, unidad: '', critico: false, explicacion: q2.explicacion, recomendacion: q2.recomendacion }))
  for (const w of problemasWifi(p, fallas)) out.push(h({ codigo: `WIFI-COB-P${w.piso}`, elemento: w.id, criterio: 'Cobertura WiFi aceptable estimada ≥ objetivo (estimación, no estudio RF)', tipo: 'diseno', estado: !w.requiere ? 'na' : w.ok ? 'cumple' : 'advertencia', calculado: +w.pct.toFixed(1), limite: w.objetivo, unidad: '%', critico: false, explicacion: w.explicacion, recomendacion: !w.requiere ? 'Sin acción; marcar el piso como que requiere WiFi si se usarán equipos inalámbricos.' : w.ok ? 'Confirmar con un estudio de campo profesional.' : 'Agregar o reubicar AP, revisar el material de los muros o los parámetros WiFi.' }))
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
