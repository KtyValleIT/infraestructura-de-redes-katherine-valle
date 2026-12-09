import type { Dispositivo, Proyecto, Red } from './types'

// ── Aritmética IPv4 (enteros sin signo de 32 bits) ─────────────────────────────
const OCTETO = /^(0|[1-9]\d{0,2})$/
/** IPv4 válida: cuatro octetos decimales 0-255 sin ceros a la izquierda; null si no lo es. */
export function ipANum(s?: string | null): number | null {
  if (!s) return null
  const t = s.trim().split('.')
  if (t.length !== 4 || !t.every(o => OCTETO.test(o) && +o <= 255)) return null
  return (((+t[0] << 24) | (+t[1] << 16) | (+t[2] << 8) | +t[3]) >>> 0)
}
export const numAIp = (n: number) => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.')
export const mascara = (pref: number) => (pref <= 0 ? 0 : (0xffffffff << (32 - pref)) >>> 0)
export const baseDe = (n: number, pref: number) => (n & mascara(pref)) >>> 0
export const totalDir = (pref: number) => 2 ** (32 - pref)
/** Hosts utilizables: total - red - broadcast (el gateway se descuenta aparte). */
export const hostsUsables = (pref: number) => (pref >= 31 ? 0 : totalDir(pref) - 2)
export const prefijoValido = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= 32
const rango = (r: Red): [number, number] | null => { const b = ipANum(r.red); return b === null || !prefijoValido(r.prefijo) ? null : [baseDe(b, r.prefijo), baseDe(b, r.prefijo) + totalDir(r.prefijo) - 1] }
const choca = (redes: Red[], b: number, pref: number) => redes.some(r => { const g = rango(r); return !!g && b <= g[1] && b + totalDir(pref) - 1 >= g[0] })

/** Primer bloque alineado y libre: el preferido (192.168.V.0 o 10.V.0.0) y, si choca, el primero libre dentro de 10.0.0.0/8. */
function bloqueLibre(redes: Red[], pref: number, preferido?: number): number {
  const t = totalDir(pref)
  if (preferido !== undefined && !choca(redes, baseDe(preferido, pref), pref)) return baseDe(preferido, pref)
  for (let b = ipANum('10.0.0.0')!; b < ipANum('11.0.0.0')!; b += t) if (!choca(redes, b, pref)) return b
  return ipANum('10.0.0.0')!
}
const nuevaRed = (redes: Red[], vlan: number, pref: number): Red => {
  const pre = vlan <= 255 ? ipANum(pref >= 24 ? `192.168.${vlan}.0` : `10.${vlan}.0.0`) ?? undefined : undefined, b = bloqueLibre(redes, pref, pre)
  return { vlan, red: numAIp(b), prefijo: pref, gateway: numAIp(b + 1) }
}
/** Prefijo mínimo que aloja hosts + crecimiento + 1 gateway (más red y broadcast); mínimo /29 y máximo /8. */
export function dimensionar(hosts: number, crecimiento: number): number {
  const need = Math.ceil(hosts * (1 + crecimiento)) + 1
  return Math.min(29, Math.max(8, 32 - Math.ceil(Math.log2(need + 2))))
}

/** Redes por VLAN: las guardadas en el proyecto y, para las VLAN que aún no tienen registro (proyectos antiguos), las derivadas de sus equipos
 *  (red = IP & máscara del primer equipo con IP válida; gateway = primera dirección utilizable). No modifica el proyecto. */
export function redesDe(p: Proyecto): Red[] {
  const out: Red[] = [...(p.redes ?? [])]
  for (const v of [...new Set(p.dispositivos.filter(d => d.vlan !== undefined).map(d => d.vlan!))].sort((a, b) => a - b)) {
    if (out.some(r => r.vlan === v)) continue
    const ref = p.dispositivos.find(d => d.vlan === v && ipANum(d.ip) !== null)
    if (ref) { const pref = prefijoValido(ref.prefijo) ? ref.prefijo : 24, b = baseDe(ipANum(ref.ip)!, pref); out.push({ vlan: v, red: numAIp(b), prefijo: pref, gateway: numAIp(b + 1) }) }
    else out.push(nuevaRed(out, v, 24))
  }
  return out.sort((a, b) => a.vlan - b.vlan)
}
export const redDe = (p: Proyecto, vlan?: number) => (vlan === undefined ? undefined : redesDe(p).find(r => r.vlan === vlan))
/** Interfaces lógicas de un router: una por VLAN, con la dirección del gateway de esa VLAN (derivadas de las redes del proyecto; el modelo no las configura en el equipo). */
export const interfacesRouter = (p: Proyecto) => redesDe(p).map(r => ({ vlan: r.vlan, nombre: r.nombre, ip: r.gateway, prefijo: r.prefijo, red: r.red }))
export const gatewayDe = (p: Proyecto, d: Dispositivo) => d.gateway ?? redDe(p, d.vlan)?.gateway

/** Generación: crea las redes que faltan dimensionadas por función (hosts + crecimiento + gateway) y asigna IP a los equipos que no tienen,
 *  en orden desde la primera dirección tras el gateway. Respeta redes e IP ya definidas. */
export function asignarDireccionamiento(p: Proyecto): Proyecto {
  const redes: Red[] = [...(p.redes ?? [])], ds = p.dispositivos.map(d => ({ ...d }))
  for (const v of [...new Set(ds.filter(d => d.vlan !== undefined).map(d => d.vlan!))].sort((a, b) => a - b)) {
    const grupo = ds.filter(d => d.vlan === v)
    let r = redes.find(x => x.vlan === v); if (!r) { r = nuevaRed(redes, v, dimensionar(grupo.length, p.crecimiento)); redes.push(r) }
    const usadas = new Set(grupo.map(d => ipANum(d.ip)).filter((x): x is number => x !== null)), b = ipANum(r.red)!, gw = ipANum(r.gateway), ultimo = b + totalDir(r.prefijo) - 1
    let n = b + 1
    for (const d of grupo) if (!d.ip) { do n++; while (n < ultimo && (usadas.has(n) || n === gw)); if (n >= ultimo) break; d.ip = numAIp(n); d.prefijo = r.prefijo; usadas.add(n) }
  }
  return { ...p, redes, dispositivos: ds }
}
/** Edición: reserva la siguiente IP libre de la VLAN (crea la red si no existe). Sin espacio: ip undefined (la validación lo advierte; nunca se amplía la red en silencio). */
export function reservarIP(p: Proyecto, vlan: number): { p: Proyecto; ip?: string; prefijo: number } {
  let q = p, r = redesDe(p).find(x => x.vlan === vlan)
  if (!r) { r = nuevaRed(redesDe(p), vlan, 24); q = { ...p, redes: [...(p.redes ?? []), r] } }
  const usadas = new Set(p.dispositivos.map(d => ipANum(d.ip)).filter((x): x is number => x !== null)), b = ipANum(r.red), gw = ipANum(r.gateway)
  if (b === null || !prefijoValido(r.prefijo)) return { p: q, prefijo: r.prefijo }
  for (let n = b + 1; n < b + totalDir(r.prefijo) - 1; n++) if (n !== gw && !usadas.has(n)) return { p: q, ip: numAIp(n), prefijo: r.prefijo }
  return { p: q, prefijo: r.prefijo }
}

export interface ProblemaIP { codigo: string; elemento: string; criterio: string; explicacion: string; recomendacion: string; estado: 'no_cumple' | 'advertencia'; calculado?: number; limite?: number }
/** Problemas de direccionamiento (no se corrige nada): formato, subred, máscara, gateway, redes mal formadas y superposiciones. */
export function problemasIP(p: Proyecto): ProblemaIP[] {
  const out: ProblemaIP[] = [], redes = redesDe(p)
  for (const r of redes) {
    const g = rango(r), b = ipANum(r.red)
    if (!g || b === null || baseDe(b, r.prefijo) !== b) out.push({ codigo: `NET-RED-${r.vlan}`, elemento: `VLAN ${r.vlan}`, criterio: 'Red de la VLAN válida y alineada con su prefijo', estado: 'no_cumple', explicacion: `${r.red}/${r.prefijo} no es una dirección de red válida (¿octeto fuera de 0-255, prefijo inválido o bits de host distintos de cero?).`, recomendacion: 'Corregir la dirección de red o el prefijo de la VLAN.' })
    const gw = ipANum(r.gateway)
    if (g && (gw === null || gw < g[0] + 1 || gw > g[1] - 1)) out.push({ codigo: `GW-VLAN${r.vlan}`, elemento: `VLAN ${r.vlan}`, criterio: 'Gateway válido, dentro de la subred y distinto de red y broadcast', estado: 'no_cumple', explicacion: `Gateway ${r.gateway || '—'} no es utilizable en ${r.red}/${r.prefijo}.`, recomendacion: 'Usar una dirección utilizable de la subred (p. ej. la primera).' })
  }
  redes.forEach((a, i) => redes.slice(i + 1).forEach(b => { const x = rango(a), y = rango(b); if (x && y && x[0] <= y[1] && y[0] <= x[1]) out.push({ codigo: `NET-SOLAPE-${a.vlan}-${b.vlan}`, elemento: `VLAN ${a.vlan} / VLAN ${b.vlan}`, criterio: 'Subredes sin superposición', estado: 'no_cumple', explicacion: `${a.red}/${a.prefijo} (VLAN ${a.vlan}) se superpone con ${b.red}/${b.prefijo} (VLAN ${b.vlan}).`, recomendacion: 'Reasignar una de las redes a un bloque libre o reducir su prefijo.' }) }))
  const porIp = new Map<string, string[]>()
  for (const d of p.dispositivos) if (ipANum(d.ip) !== null) porIp.set(d.ip!.trim(), [...(porIp.get(d.ip!.trim()) ?? []), d.id])
  for (const [ip, ids] of porIp) if (ids.length > 1) for (const id of ids) out.push({ codigo: `IP-DUP-${id}`, elemento: id, criterio: 'Dirección IP única en el proyecto', estado: 'no_cumple', explicacion: `${ip} también está asignada a ${ids.filter(x => x !== id).join(', ')}.`, recomendacion: 'Reasignar una de las dos direcciones.' })
  for (const d of p.dispositivos.filter(x => x.vlan !== undefined)) {
    const r = redes.find(x => x.vlan === d.vlan), g = r && rango(r), n = ipANum(d.ip)
    if (!d.ip) { out.push({ codigo: `IP-SIN-${d.id}`, elemento: d.id, criterio: 'Equipo con dirección IP asignada', estado: 'no_cumple', explicacion: `${d.id} (VLAN ${d.vlan}) no tiene IP: la subred no tuvo direcciones libres o se borró.`, recomendacion: 'Asignar una IP libre o ampliar la subred (menor prefijo).' }); continue }
    if (n === null) { out.push({ codigo: `IP-FMT-${d.id}`, elemento: d.id, criterio: 'Dirección IPv4 válida (4 octetos decimales 0-255)', estado: 'no_cumple', explicacion: `"${d.ip}" no es una IPv4 válida.`, recomendacion: 'Escribir cuatro octetos entre 0 y 255.' }); continue }
    if (d.prefijo !== undefined && !prefijoValido(d.prefijo)) out.push({ codigo: `IP-MASCARA-${d.id}`, elemento: d.id, criterio: 'Prefijo de red válido (1-32)', estado: 'no_cumple', explicacion: `Prefijo /${d.prefijo} inválido.`, recomendacion: 'Usar un prefijo entre 1 y 32.' })
    else if (r && d.prefijo !== undefined && d.prefijo !== r.prefijo) out.push({ codigo: `IP-MASCARA-${d.id}`, elemento: d.id, criterio: 'Máscara del equipo igual a la de la subred de su VLAN', estado: 'no_cumple', explicacion: `${d.id} usa /${d.prefijo} pero la VLAN ${d.vlan} es /${r.prefijo}.`, recomendacion: 'Igualar el prefijo del equipo al de la VLAN.' })
    if (r && g) {
      const motivo = n < g[0] || n > g[1] ? `fuera de la subred ${r.red}/${r.prefijo}` : n === g[0] ? 'es la dirección de red' : n === g[1] ? 'es la dirección de broadcast' : n === ipANum(r.gateway) ? 'coincide con el gateway reservado' : ''
      if (motivo) out.push({ codigo: `IP-SUBRED-${d.id}`, elemento: d.id, criterio: 'IP utilizable dentro de la subred de su VLAN (excluye red, broadcast y gateway)', estado: 'no_cumple', explicacion: `${d.ip} ${motivo} (VLAN ${d.vlan}).`, recomendacion: 'Asignar una IP libre de la subred o mover el equipo a la VLAN correcta.' })
    }
    if (d.gateway !== undefined) {
      const gw = ipANum(d.gateway), ok = gw !== null && !!g && gw > g[0] && gw < g[1] && gw !== n
      if (!ok) out.push({ codigo: `GW-${d.id}`, elemento: d.id, criterio: 'Gateway del equipo válido, dentro de su subred y distinto de su IP', estado: 'no_cumple', explicacion: `Gateway "${d.gateway}" no es válido para ${d.id}${r ? ` en ${r.red}/${r.prefijo}` : ''}.`, recomendacion: 'Usar el gateway de la VLAN o una dirección utilizable de la misma subred.' })
      else if (r && d.gateway !== r.gateway) out.push({ codigo: `GW-${d.id}`, elemento: d.id, criterio: 'Gateway del equipo igual al de su VLAN', estado: 'advertencia', explicacion: `${d.id} usa ${d.gateway}; el gateway de la VLAN ${d.vlan} es ${r.gateway}.`, recomendacion: 'Confirmar que es intencional (gateway manual).' })
    }
  }
  return out
}

/** Datos para la futura simulación: relación lógica entre dos equipos (misma VLAN/subred o entre VLAN, con sus gateways). No simula paquetes. */
export function relacionIP(p: Proyecto, idA: string, idB: string) {
  const A = p.dispositivos.find(d => d.id === idA), B = p.dispositivos.find(d => d.id === idB)
  if (!A || !B || A.vlan === undefined || B.vlan === undefined) return { tipo: 'indeterminada' as const }
  const rA = redDe(p, A.vlan), rB = redDe(p, B.vlan), sa = rA && rango(rA), sb = rB && rango(rB), na = ipANum(A.ip), nb = ipANum(B.ip)
  const mismaSubred = !!sa && !!sb && na !== null && nb !== null && na >= sa[0] && na <= sa[1] && nb >= sa[0] && nb <= sa[1]
  return { tipo: (A.vlan === B.vlan ? 'intra_vlan' : 'inter_vlan') as 'intra_vlan' | 'inter_vlan', vlanA: A.vlan, vlanB: B.vlan, mismaSubred, requiereGateway: !mismaSubred, gatewayA: gatewayDe(p, A), gatewayB: gatewayDe(p, B) }
}

const vlanOk = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 4094
/** Edita IP, prefijo, gateway propio y/o VLAN de un equipo. Se guarda lo escrito (aunque sea inválido) y la validación lo advierte; no se corrige nada en silencio.
 *  Cambiar de VLAN no cambia la IP. Prefijos fuera de 1-32 se ignoran. */
export function editarDireccion(p: Proyecto, id: string, c: { ip?: string; prefijo?: number; gateway?: string; vlan?: number }): Proyecto {
  const d = p.dispositivos.find(x => x.id === id); if (!d || d.vlan === undefined) return p
  const n: Dispositivo = { ...d }; let redes = p.redes ?? redesDe(p) // primera edición: las redes derivadas se fijan para que no dependan de los equipos
  if (c.ip !== undefined) n.ip = c.ip.trim() || undefined
  if (c.prefijo !== undefined && prefijoValido(c.prefijo)) n.prefijo = c.prefijo
  if (c.gateway !== undefined) n.gateway = c.gateway.trim() || undefined
  if (vlanOk(c.vlan) && c.vlan !== d.vlan) { n.vlan = c.vlan; if (!redes.some(r => r.vlan === c.vlan)) redes = [...redes, nuevaRed(redes, c.vlan, 24)] }
  return { ...p, redes, dispositivos: p.dispositivos.map(x => (x.id === id ? n : x)) }
}
/** Edita el prefijo y/o gateway de la red de una VLAN. El prefijo se propaga a la máscara de sus equipos (acción explícita); las IP no se tocan. */
export function editarRed(p: Proyecto, vlan: number, c: { prefijo?: number; gateway?: string }): Proyecto {
  const redes = redesDe(p), r = redes.find(x => x.vlan === vlan); if (!r) return p
  const pref = c.prefijo !== undefined && prefijoValido(c.prefijo) ? c.prefijo : r.prefijo
  const nueva: Red = { ...r, prefijo: pref, gateway: c.gateway !== undefined ? c.gateway.trim() || numAIp((ipANum(r.red) ?? 0) + 1) : r.gateway }
  return { ...p, redes: redes.map(x => (x.vlan === vlan ? nueva : x)), dispositivos: p.dispositivos.map(d => (d.vlan === vlan && d.prefijo !== undefined && pref !== r.prefijo ? { ...d, prefijo: pref } : d)) }
}
