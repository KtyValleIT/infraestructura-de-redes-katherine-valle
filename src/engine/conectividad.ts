import type { Dispositivo, Medio, Proyecto } from './types'
import { modelo } from './catalog'
import { esDatos, problemasPuertos } from './puertos'
import { simular, type Fallas } from './simulacion'
import { baseDe, gatewayDe, ipANum, prefijoValido, redDe } from './direccionamiento'

/** Conectividad LÓGICA simplificada y determinista (ping ICMP simulado). No emula protocolos ni mide tiempos: no hay latencias.
 *  Limitación: el modelo no representa puertos access/trunk ni interfaces/enrutamiento del router; la pertenencia a VLAN se infiere del equipo final. */
export interface Salto { cableId: string; de: string; a: string; medio: Medio; pDe?: number; pA?: number }
export type Resultado = 'entregado' | 'descartado' | 'no_comprobable'
export interface ResultadoPing {
  clase?: string // descripción del tipo de comunicación, calculada por el motor
  origen: string; destino: string; alcance: 'local' | 'otra_red' | 'indeterminado'; resultado: Resultado; motivo: string
  saltos: Salto[] // recorrido PREVISTO de la solicitud (ida)
  recorridos: number // saltos efectivamente completados: solo los primeros `recorridos` saltos se atravesaron; el resto es previsto y no recorrido
  interrupcion?: { en: string; cableId?: string; tipo: 'equipo' | 'cable' | 'logico' }
  nodos: string[]; notas: string[]; validado: false
}
const cat = (d?: Dispositivo) => (d?.modeloId ? modelo(d.modeloId)?.categoria : 'final')
export const NOTA_MODELO = 'Conectividad lógica estimada: el modelo no representa puertos access/trunk ni enrutamiento entre VLAN, por lo que no es una configuración de red validada. Paquete y resultado simulados (sin latencias ni tráfico real).'

export function ping(p: Proyecto, f: Fallas, idO?: string, idD?: string): ResultadoPing | null {
  const O0 = p.dispositivos.find(d => d.id === idO), D0 = p.dispositivos.find(d => d.id === idD)
  if (!O0 || !D0 || O0.id === D0.id) return null
  // El router no guarda una IP propia: su interfaz lógica en una VLAN es el gateway de esa VLAN (derivado de las redes del proyecto, no configurado en el equipo).
  const ifaz = (r: Dispositivo, h: Dispositivo): Dispositivo => { const red = cat(r) === 'router' && cat(h) !== 'router' && cat(h) !== 'switch' ? redDe(p, h.vlan) : undefined; return red && ipANum(red.gateway) !== null ? { ...r, ip: red.gateway, prefijo: red.prefijo, vlan: red.vlan } : r }
  const O = ifaz(O0, D0), D = ifaz(D0, O0), viaRouter = O !== O0 || D !== D0, rt = O !== O0 ? O : D
  const base = { origen: O.id, destino: D.id, saltos: [] as Salto[], recorridos: 0, nodos: [O.id], notas: [NOTA_MODELO, ...(viaRouter ? [`La dirección ${rt.ip} de ${rt.id} es la del gateway de la VLAN ${rt.vlan} (interfaz lógica derivada de la red del proyecto). El modelo no configura ni verifica las interfaces del router, ni enrutamiento entre VLAN.`] : [])], validado: false as const }
  const fin = (r: Partial<ResultadoPing> & Pick<ResultadoPing, 'resultado' | 'motivo'>): ResultadoPing => ({ ...base, alcance: 'indeterminado', ...r })
  const sim = simular(p, f), mal = problemasPuertos(p).invalidos, upsOk = !!p.upsId && !f.off.includes(p.upsDeviceId ?? '')
  const up = (d: Dispositivo) => !f.off.includes(d.id) && (!f.apagon || (d.rackId ? (d.id in sim.infraUp ? sim.infraUp[d.id] : upsOk) : !!d.cargaPoeW))
  const motivoDev = (d: Dispositivo) => (f.off.includes(d.id) ? `${d.id} está apagado` : `${d.id} sin energía (corte eléctrico)`)
  // 2. Camino físico (solo datos; los cables de alimentación no transportan paquetes)
  const cablesDatos = p.cables.filter(esDatos), mover = (u: string) => cablesDatos.filter(c => c.origen === u || c.destino === u)
  const caminar = (meta: (d: Dispositivo) => boolean, transita: (d: Dispositivo) => boolean, vivo: boolean) => {
    const prev = new Map<string, { de: string; c: typeof cablesDatos[number] }>(), cola = [O.id], visto = new Set([O.id]); let hallado: string | null = null
    while (cola.length && !hallado) { const u = cola.shift()!
      for (const c of mover(u)) { const v = c.origen === u ? c.destino : c.origen, dv = p.dispositivos.find(d => d.id === v); if (!dv || visto.has(v)) continue
        if (vivo && (f.cut.includes(c.id) || mal[c.id] || !up(dv))) continue
        if (meta(dv)) { prev.set(v, { de: u, c }); hallado = v; break }
        if (transita(dv)) { visto.add(v); prev.set(v, { de: u, c }); cola.push(v) } } }
    if (!hallado) return null
    const saltos: Salto[] = []; let x = hallado
    while (x !== O.id) { const q = prev.get(x)!, c = q.c, dir = c.origen === q.de; saltos.unshift({ cableId: c.id, de: q.de, a: x, medio: c.medio, pDe: dir ? c.pOrigen : c.pDestino, pA: dir ? c.pDestino : c.pOrigen }); x = q.de }
    return saltos
  }
  const sw = (d: Dispositivo) => cat(d) === 'switch', swfw = (d: Dispositivo) => sw(d) || cat(d) === 'firewall'
  /** Fallos de direccionamiento: se muestra el camino previsto hacia el destino; el paquete llega hasta el equipo donde se identifica el fallo (origen: 0 saltos). */
  const previo = (en: string) => { const vivo = up(O) ? caminar(d => d.id === D.id, sw, true) : null, nom = vivo ?? caminar(d => d.id === D.id, sw, false) ?? []
    return { saltos: nom, nodos: [O.id, ...nom.map(x => x.a)], recorridos: en === O.id ? 0 : vivo ? vivo.length : 0 } }
  // 1. Direccionamiento
  for (const d of [O, D]) if (ipANum(d.ip) === null) return fin({ resultado: 'descartado', motivo: `${d.id}: IP ${d.ip ? `"${d.ip}" inválida` : 'no asignada'}; no puede enviar ni recibir ICMP`, ...previo(d.id), interrupcion: { en: d.id, tipo: 'logico' } })
  for (const d of [O, D]) if (!prefijoValido(d.prefijo)) return fin({ resultado: 'descartado', motivo: `${d.id}: máscara /${d.prefijo ?? '—'} inválida`, ...previo(d.id), interrupcion: { en: d.id, tipo: 'logico' } })
  for (const d of [O, D]) { const otros = p.dispositivos.filter(x => x.id !== d.id && x.ip?.trim() === d.ip?.trim()); if (otros.length) return fin({ resultado: 'no_comprobable', motivo: `IP duplicada ${d.ip} (también en ${otros.map(x => x.id).join(', ')}): la respuesta sería ambigua`, ...previo(d.id), interrupcion: { en: d.id, tipo: 'logico' } }) }
  const vistoLocal = (a: Dispositivo, b: Dispositivo) => baseDe(ipANum(a.ip)!, a.prefijo!) === baseDe(ipANum(b.ip)!, a.prefijo!)
  const lo = vistoLocal(O, D), ld = vistoLocal(D, O)
  if (lo !== ld) return fin({ resultado: 'descartado', motivo: `Máscaras incompatibles (/${O.prefijo} y /${D.prefijo}): un equipo ve al otro como local y el otro no`, ...previo(lo ? D.id : O.id), interrupcion: { en: lo ? D.id : O.id, tipo: 'logico' } })
  const local = lo
  const alcance = local ? 'local' as const : 'otra_red' as const
  const meta = local ? (d: Dispositivo) => d.id === D.id : (d: Dispositivo) => cat(d) === 'router'
  const transita = local ? sw : swfw
  const detalle = (s: Salto[]) => ({ saltos: s, nodos: [O.id, ...s.map(x => x.a)] })
  const diagnostico = (): Partial<ResultadoPing> & { motivo: string } => {
    if (!up(O)) return { motivo: motivoDev(O), recorridos: 0, interrupcion: { en: O.id, tipo: 'equipo' } }
    const nominal = caminar(meta, transita, false)
    if (!nominal) return { motivo: local ? `Sin camino físico de datos entre ${O.id} y ${D.id} (falta cable o equipo conmutador)` : `${O.id} no tiene camino físico hacia un router`, interrupcion: { en: O.id, tipo: 'cable' } }
    for (let i = 0; i < nominal.length; i++) { const s = nominal[i], c = p.cables.find(x => x.id === s.cableId)!, dev = p.dispositivos.find(x => x.id === s.a)!
      if (f.cut.includes(c.id)) return { ...detalle(nominal), recorridos: i, motivo: `Cable ${c.id} desconectado entre ${s.de} y ${s.a}`, interrupcion: { en: c.id, cableId: c.id, tipo: 'cable' } }
      if (mal[c.id]) return { ...detalle(nominal), recorridos: i, motivo: `Cable ${c.id} no válido: ${mal[c.id]}`, interrupcion: { en: c.id, cableId: c.id, tipo: 'cable' } }
      if (!up(dev)) return { ...detalle(nominal), recorridos: i + 1, motivo: `${motivoDev(dev)}${dev.id === D.id ? '' : ': el paquete no puede atravesarlo'}`, interrupcion: { en: dev.id, tipo: 'equipo' } } }
    return { ...detalle(nominal), recorridos: nominal.length, motivo: 'Sin camino operativo', interrupcion: { en: D.id, tipo: 'equipo' } }
  }
  const viva = up(O) ? caminar(meta, transita, true) : null
  if (lo && O.vlan !== D.vlan) { // aislamiento de VLAN: se estima en el primer switch del camino (el modelo no representa puertos access/trunk)
    const prev = viva ?? caminar(meta, transita, false) ?? [], corte = prev[0]?.a ?? O.id
    return fin({ alcance, resultado: 'descartado', clase: 'misma subred IP, VLAN distinta', ...detalle(prev), recorridos: Math.min(1, prev.length), motivo: `Misma subred IP pero VLAN distinta (${O.id} en VLAN ${O.vlan ?? '—'}, ${D.id} en VLAN ${D.vlan ?? '—'}): no comparten dominio de difusión; el tráfico se descarta en ${corte} (estimado)`, interrupcion: { en: corte, tipo: corte === O.id ? 'logico' : 'equipo' } })
  }
  if (local) {
    if (!viva) return fin({ alcance, resultado: 'descartado', ...diagnostico() })
    return fin({ alcance, resultado: 'entregado', clase: viaRouter ? 'comunicación con el gateway (interfaz lógica del router)' : 'comunicación local (misma VLAN y subred)', motivo: viaRouter ? `Echo Request y Echo Reply entre ${O0.id} y ${D0.id} (interfaz ${rt.ip}, gateway de la VLAN ${rt.vlan}) por ${viva.length} enlace${viva.length > 1 ? 's' : ''} físicos operativos. Interfaz derivada del gateway de la VLAN: no se verifica la configuración real del router.` : `Echo Request y Echo Reply entregados dentro de la misma VLAN/subred (${viva.length} enlace${viva.length > 1 ? 's' : ''}). Los routers no intervienen.`, ...detalle(viva), recorridos: viva.length })
  }
  // 3. Comunicación hacia otra red: gateway y capacidad de enrutamiento
  const gw = gatewayDe(p, O), r = redDe(p, O.vlan), g = ipANum(gw), b = ipANum(O.ip)!
  if (g === null || baseDe(g, O.prefijo!) !== baseDe(b, O.prefijo!) || g === b) return fin({ alcance, resultado: 'descartado', motivo: `Gateway incompatible: ${gw ?? 'sin gateway'} no pertenece a la subred de ${O.id} (${r ? `${r.red}/${r.prefijo}` : `/${O.prefijo}`}) o coincide con su IP`, interrupcion: { en: O.id, tipo: 'logico' }, notas: [NOTA_MODELO, `Gateway ${O.gateway ? 'personalizado' : 'heredado de la VLAN'}.`] })
  const nota = `Gateway ${gw} (${O.gateway ? 'personalizado' : 'heredado de la VLAN'}).`
  if (!viva) { const dg = diagnostico(); return fin({ alcance, resultado: 'descartado', ...dg, motivo: `Sin salida hacia el gateway: ${dg.motivo}`, notas: [NOTA_MODELO, nota] }) }
  return fin({ alcance, resultado: 'no_comprobable', motivo: 'Comunicación hacia otra red no comprobable: el gateway es alcanzable físicamente, pero el modelo no configura interfaces ni enrutamiento entre VLAN en el router.', ...detalle(viva), recorridos: viva.length, interrupcion: { en: viva[viva.length - 1].a, tipo: 'logico' }, notas: [NOTA_MODELO, nota, `Camino físico hasta el router ${viva[viva.length - 1].a} existe, pero eso no implica conectividad entre VLAN.`] })
}
/** Pérdidas por tipo para el panel de impacto: local (sin enlace/apagado) frente a salida hacia otras redes. */
export function perdidas(s: ReturnType<typeof simular>) {
  const e = Object.values(s.estado); return { local: e.filter(x => x === 'sin_enlace' || x === 'apagado').length, salida: e.filter(x => x === 'sin_salida').length }
}
/** Clave estable del resultado: si cambia, la animación en curso queda invalidada (no se muestran recorridos obsoletos). */
export const claveRes = (r: ResultadoPing | null) => (r ? JSON.stringify([r.origen, r.destino, r.resultado, r.recorridos, r.saltos.map(s => s.cableId), r.interrupcion]) : '')
