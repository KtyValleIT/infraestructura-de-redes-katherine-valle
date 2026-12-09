import { conEnlacesInfra } from './enlaces'
import { asignarDireccionamiento } from './direccionamiento'
import type { Cable, Dispositivo, Proyecto } from './types'
import type { Req } from './requerimientos'
import { CATALOGO, modelo } from './catalog'
import { ruta } from './demo'
import { HUELLA_TIPO } from './planta'


export type Perfil = 'economico' | 'equilibrado' | 'empresarial'
const MARGEN_POE: Record<Perfil, number> = { economico: 1.1, equilibrado: 1.2, empresarial: 1.5 }
const FACTOR_UPS: Record<Perfil, number> = { economico: 0.9, equilibrado: 0.8, empresarial: 0.7 }
const RACKS = [6, 9, 12, 18, 24, 42]
const KG_RACK: Record<number, number> = { 6: 40, 9: 50, 12: 60, 18: 70, 24: 80, 42: 150 } // supuesto referencial
const POE_W = { cam: 12, ap: 13, tel: 7 } // potencias típicas ESTIMADAS por clase de dispositivo
const reparte = (n: number, k: number) => Array.from({ length: k }, (_, i) => Math.floor(n / k) + (i < n % k ? 1 : 0))

export function generar(req: Req, perfil: Perfil, texto = ''): Proyecto {
  const sup: string[] = []
  const g = req.crecimiento ?? (sup.push('Crecimiento no indicado: se asume 30 %.'), 0.3)
  const pisos = req.pisos ?? (sup.push('Pisos no indicados: se asume 1.'), 1)
  const pcs = req.pcs ?? req.usuarios ?? 0
  if (req.pcs === null) sup.push('Computadores no indicados: se asume uno por usuario.')
  const tel = req.telefoniaIP ? (req.telefonos ?? (sup.push('Teléfonos IP: se asume uno por computador.'), pcs)) : (req.telefonos ?? 0)
  const camaras = req.camaras ?? 0, aps = req.aps ?? 0, imp = req.impresoras ?? 0
  // Dimensiones declaradas -> huella real por piso (largo × ancho; si solo hay superficie, proporción de la planta tipo).
  let huella: { w: number; d: number } | undefined
  if (req.largoM != null && req.anchoM != null) huella = { w: req.largoM, d: req.anchoM }
  else if (req.areaM2 != null) { const w = Math.sqrt((req.areaM2 * HUELLA_TIPO.w) / HUELLA_TIPO.d); huella = { w, d: req.areaM2 / w }; sup.push(`Superficie ${req.areaM2} m² interpretada por piso con proporción ${HUELLA_TIPO.w}:${HUELLA_TIPO.d} (sin largo y ancho declarados).`) }
  if (huella) { huella = { w: Math.min(200, Math.max(8, +huella.w.toFixed(1))), d: Math.min(200, Math.max(6, +huella.d.toFixed(1))) }; sup.push(`Planta de ${huella.w} × ${huella.d} m por piso según requerimiento (sin plano interior): ubicación de equipos y largos de cable derivados de estas dimensiones.`) }
  else sup.push(`Planta tipo estimada de ${HUELLA_TIPO.w} × ${HUELLA_TIPO.d} m por piso (sin plano real). Distancias no válidas para cumplimiento dimensional definitivo.`)
  const W = huella?.w ?? HUELLA_TIPO.w, D = huella?.d ?? HUELLA_TIPO.d
  sup.push(`Potencia PoE estimada: cámara ${POE_W.cam} W, AP ${POE_W.ap} W, teléfono ${POE_W.tel} W.`)
  sup.push('Rack único en sala de telecomunicaciones del piso 1; todos los pisos se cablean a él (sin distribuidores por piso).')

  const dispositivos: Dispositivo[] = [], cables: Cable[] = []
  const fin: Dispositivo[] = []
  const porPiso = (n: number) => reparte(n, pisos)
  const hab = req.habitaciones ?? 0, nSrv = req.servidores ?? 0
  const funcionales = new Set<number>(); if (pcs > 0) funcionales.add(10); if (tel > 0) funcionales.add(40); if (camaras > 0) funcionales.add(30); if (aps > 0) funcionales.add(req.invitados ? 20 : 10); if (imp > 0) funcionales.add(50); if (hab > 0) funcionales.add(15); if (nSrv > 0) funcionales.add(60)
  const nVlanReq = req.vlans ?? 0, vlanPisos = nVlanReq > funcionales.size && pisos > 1 ? Math.min(pisos, nVlanReq - funcionales.size + 1, 5) : 1 // VLAN de usuarios por piso solo si faltan VLAN
  const vlanPC = (f: number) => 10 + Math.min(f - 1, vlanPisos - 1)
  const pcP = porPiso(pcs), habP = porPiso(hab), camP = porPiso(camaras), apP = porPiso(aps), telP = porPiso(tel)
  const mk = (id: string, piso: number, x: number, z: number, vlan: number, poe = 0, modeloId = ''): Dispositivo =>
    ({ id, modeloId, piso, x, z, etiqueta: id, vlan, cargaPoeW: poe || undefined })
  const grid = (i: number, n: number): [number, number] => { const cols = Math.max(4, Math.ceil(n / 4)), rows = Math.ceil(n / cols), step = Math.min(4 * (W / HUELLA_TIPO.w), (W - 8) / cols), dz = Math.min(3 * (D / HUELLA_TIPO.d), Math.max(0.5, (D - 5) / rows)); return [6 + (i % cols) * step, 3 + Math.floor(i / cols) * dz] }
  for (let f = 1; f <= pisos; f++) {
    const P = `P0${f}`
    for (let i = 0; i < pcP[f - 1]; i++) { const [x, z] = grid(i, pcP[f - 1]); fin.push(mk(`${P}-PC${i + 1}`, f, x, z, vlanPC(f))) }
    for (let i = 0; i < telP[f - 1]; i++) { const [x, z] = grid(i, telP[f - 1]); fin.push(mk(`${P}-TEL${i + 1}`, f, x + 0.5, z + 0.5, 40, POE_W.tel)) }
    for (let i = 0; i < camP[f - 1]; i++) fin.push(mk(`${P}-CAM${i + 1}`, f, (W * (i + 0.5)) / camP[f - 1], D - 1.2, 30, POE_W.cam))
    for (let i = 0; i < apP[f - 1]; i++) fin.push(mk(`${P}-AP${i + 1}`, f, (W * (i + 0.5)) / apP[f - 1], D / 2, req.invitados ? 20 : 10, POE_W.ap, 'ap-omada'))
  }
  for (let f = 1; f <= pisos; f++) for (let i = 0; i < habP[f - 1]; i++) { const [x, z] = grid(i, habP[f - 1]); fin.push(mk(`P0${f}-HAB${i + 1}`, f, x, z, 15)) }
  if (hab > 0) sup.push(`Habitaciones: ${hab}; se cablea 1 punto de datos por habitación (VLAN 15), sin equipamiento activo adicional.`)
  // Puntos de red declarados: si superan los equipos finales, el resto son tomas pasivas (puertos de switch y patch panel reservados).
  if (req.puntosRed != null) {
    const extra = req.puntosRed - fin.length - imp
    if (extra > 0) { porPiso(extra).forEach((n, k) => { for (let i = 0; i < n; i++) { const [x, z] = grid(i, n); fin.push(mk(`P0${k + 1}-PTO${i + 1}`, k + 1, x + 0.5, z + 1.2, vlanPC(k + 1))) } }); sup.push(`Puntos de red declarados: ${req.puntosRed}; se agregan ${extra} tomas pasivas además de los equipos finales (cada una ocupa puerto de switch y patch panel).`) }
    else sup.push(`Puntos de red declarados: ${req.puntosRed}; los equipos finales y habitaciones ya requieren ${fin.length + imp}, que es lo que se cablea.`)
  }
  for (let i = 0; i < nSrv; i++) fin.push({ ...mk(`P01-SRV${i + 1}`, 1, 2, 2, 60, 0, 'srv-1u'), rackId: 'RACK-01' })
  if (nSrv > 0) sup.push(`Servidores: ${nSrv} de rack 1U (350 W c/u, estimado) en VLAN 60; consumen U, peso, energía UPS y puerto de switch.`)
  for (let i = 0; i < imp; i++) fin.push(mk(`P01-IMP${i + 1}`, 1, W - 3, Math.min(D - 1, 3 + i * 1.5), 50))

  // Switches por piso: menor k de equipos que satisface puertos y PoE; elección según perfil.
  const swCat = CATALOGO.filter(m => m.categoria === 'switch')
  const swsPiso: { id: string; modeloId: string; piso: number; n: number }[] = []
  for (let f = 1; f <= pisos; f++) {
    const ds = fin.filter(d => d.piso === f)
    const need = Math.ceil(ds.length * (1 + g)), dem = ds.reduce((s, d) => s + (d.cargaPoeW ?? 0), 0)
    let elegido: { k: number; m: typeof swCat[0] } | null = null
    for (let k = 1; k <= 8 && !elegido; k++) {
      const ok = swCat.filter(m => m.puertos >= Math.ceil(need / k) && m.poeBudgetW >= Math.ceil(dem / k) * MARGEN_POE[perfil])
      if (ok.length) elegido = { k, m: perfil === 'empresarial' ? ok.sort((a, b) => b.poeBudgetW - a.poeBudgetW)[0] : ok.sort((a, b) => a.precioCLPNeto - b.precioCLPNeto)[0] }
    }
    if (!elegido) { elegido = { k: 8, m: swCat.sort((a, b) => b.puertos - a.puertos)[0] }; sup.push(`Piso ${f}: ningún modelo del catálogo cumple con 8 switches; revisar manualmente.`) }
    reparte(ds.length, elegido.k).forEach((n, i) => swsPiso.push({ id: `P0${f}-SW0${i + 1}`, modeloId: elegido!.m.id, piso: f, n }))
  }
  // Rack: UPS (2U, abajo) + router + [patch panel, organizador, switch] por switch.
  const tiene = (...et: string[]) => (req.detalles ?? []).some(d => et.includes(d.etiqueta))
  const pideRed = tiene('Redundancia / alta disponibilidad', 'Doble enlace / proveedor'), pideFw = tiene('Firewall')
  const pila: { id: string; modeloId: string }[] = [{ id: 'P01-RT01', modeloId: 'rt-mikrotik' }]
  if (perfil === 'empresarial' || pideRed) { pila.push({ id: 'P01-RT02', modeloId: 'rt-mikrotik' }); sup.push(perfil === 'empresarial' ? 'Empresarial: segundo router (redundancia de salida WAN, a configurar) y reserva de rack ≥ 50 %.' : 'Redundancia solicitada: segundo router para salida WAN (a configurar; no se modela conmutación automática).') }
  if (pideFw) { pila.push({ id: 'P01-FW01', modeloId: 'fw-ref' }); sup.push('Firewall solicitado: equipo UTM de referencia en rack (reglas y licencias a definir).') }
  fin.filter(d => d.modeloId === 'srv-1u').forEach(d => pila.push({ id: d.id, modeloId: 'srv-1u' }))
  swsPiso.forEach(s => { const pp = Math.ceil(s.n / 24); for (let i = 0; i < pp; i++) pila.push({ id: `${s.id.replace('SW', 'PP')}${pp > 1 ? '-' + (i + 1) : ''}`, modeloId: 'pp-24' }); pila.push({ id: s.id.replace('SW', 'ORG'), modeloId: 'org-1u' }, { id: s.id, modeloId: s.modeloId }) })
  // UPS: potencia (factor del perfil) y, si hay autonomía solicitada, módulos de baterías mínimos que la cumplan.
  const wPre = pila.reduce((s, x) => s + modelo(x.modeloId).consumoW, 0) + fin.reduce((s, d) => s + (d.cargaPoeW ?? 0), 0)
  let upsSel: (typeof CATALOGO)[0] | null = null, nBat = 0
  if (req.ups !== false) {
    const f = FACTOR_UPS[perfil], objetivo = req.autonomiaUpsMin ?? null, whBat = modelo('bat-ext').bateriaWh!
    const cand = CATALOGO.filter(m => m.categoria === 'ups').sort((a, b) => a.capW! - b.capW!).filter(m => m.capW! * f >= wPre && m.capVA! * f >= wPre / 0.9)
    const opc = cand.flatMap(m => [0, 1, 2, 3, 4].map(n => ({ m, n, min: ((m.bateriaWh! + n * whBat) * 0.8 * 60) / Math.max(wPre, 1), precio: m.precioCLPNeto + n * modelo('bat-ext').precioCLPNeto })))
    if (!cand.length) { const ups = CATALOGO.filter(m => m.categoria === 'ups').sort((a, b) => a.capW! - b.capW!); upsSel = ups[ups.length - 1]; sup.push('Carga mayor que toda UPS del catálogo: se requiere UPS mayor o dos unidades.') }
    else if (objetivo === null) upsSel = cand[0]
    else {
      const ok = opc.filter(o => o.min >= objetivo).sort((a, b) => a.precio - b.precio)[0]
      const mejor = ok ?? opc.sort((a, b) => b.min - a.min)[0]
      upsSel = mejor.m; nBat = mejor.n
      sup.push(ok ? `Autonomía solicitada ${objetivo} min: UPS ${mejor.m.modelo}${nBat ? ` + ${nBat} módulo(s) de baterías` : ''}, autonomía estimada ${mejor.min.toFixed(0)} min a ${wPre.toFixed(0)} W (80 % de la energía nominal utilizable, supuesto).` : `Autonomía solicitada ${objetivo} min NO alcanzable con el catálogo (máx. estimada ${mejor.min.toFixed(0)} min con ${nBat} módulos): se requiere banco de baterías mayor o generador.`)
    }
  }
  const uUsadas = 2 + nBat * 2 + pila.reduce((s, x) => s + modelo(x.modeloId).u, 0)
  const uTotal = RACKS.find(u => (u - uUsadas) / u >= (perfil === 'empresarial' ? Math.max(g, 0.5) : g)) ?? (sup.push('Ningún rack estándar ≤42 U deja la reserva solicitada; revisar con segundo rack.'), 42)
  let u = 3
  for (let i = 0; i < nBat; i++) { dispositivos.push({ id: `BAT-0${i + 1}`, modeloId: 'bat-ext', piso: 1, x: 2, z: 2, rackId: 'RACK-01', uPos: u, etiqueta: `BAT-0${i + 1}` }); u += 2 }
  pila.forEach(x => { dispositivos.push({ ...(fin.find(d => d.id === x.id) ?? {}), id: x.id, modeloId: x.modeloId, piso: 1, x: 2, z: 2, rackId: 'RACK-01', uPos: u, etiqueta: x.id }); u += modelo(x.modeloId).u })
  const raiz = dispositivos.find(d => d.id === swsPiso[0].id)!
  // Cables: cada dispositivo final al switch de su piso (reparto equilibrado).
  const cont: Record<string, number> = {}
  fin.forEach(d => {
    const cand = swsPiso.filter(s => s.piso === d.piso)
    const s = cand.reduce((a, b) => ((cont[a.id] ?? 0) / a.n <= (cont[b.id] ?? 0) / b.n ? a : b)); cont[s.id] = (cont[s.id] ?? 0) + 1
    if (d.modeloId !== 'srv-1u') dispositivos.push(d)
    cables.push({ id: `CBL-${d.id}`, medio: 'cat6', origen: d.id, destino: s.id, ruta: ruta(d, raiz), reservaM: 3, patchM: 5 })
  })
  const p: Proyecto = { nombre: `Propuesta · ${perfil}`, cliente: 'Según requerimientos ingresados', demo: false, racks: [{ id: 'RACK-01', piso: 1, x: 2, z: 2, uTotal, maxKg: KG_RACK[uTotal], profundidadMm: 800 }],
    dispositivos, cables, tarifaCLPkWh: 150, presupuestoClienteCLP: req.presupuestoCLP ?? 0, crecimiento: g, supuestos: sup, textoOriginal: texto, perfil, ...(huella ? { huella } : {}) }
  if (upsSel) {
    dispositivos.push({ id: 'UPS-01', modeloId: upsSel.id, piso: 1, x: 2, z: 2, rackId: 'RACK-01', uPos: 1, etiqueta: 'UPS-01' })
    p.upsId = upsSel.id; p.upsDeviceId = 'UPS-01'
    sup.push(`UPS dimensionada con factor de carga máximo ${FACTOR_UPS[perfil] * 100} % (criterio del perfil ${perfil}) y FP 0,9 supuesto.`)
  } else sup.push('Cliente no solicitó respaldo energético: sin UPS.')
  const definidas = new Set(dispositivos.filter(d => d.vlan !== undefined).map(d => d.vlan)).size
  if (req.vlans != null) sup.push(req.vlans > definidas ? `VLAN solicitadas: ${req.vlans}; se definieron ${definidas} (por función${vlanPisos > 1 ? ' y por piso para usuarios' : ''}). Las restantes requieren criterio de segmentación del cliente.` : req.vlans < definidas ? `VLAN solicitadas: ${req.vlans}; se mantienen ${definidas} separadas por función (menos VLAN mezclaría tráfico de distinta clase).` : `VLAN solicitadas: ${req.vlans}; coinciden con las definidas por función.`)
  p.requisitos = { servidores: req.servidores ?? undefined, puntosRed: req.puntosRed ?? undefined, habitaciones: req.habitaciones ?? undefined, vlans: req.vlans ?? undefined, autonomiaMin: req.autonomiaUpsMin ?? undefined, firewall: pideFw || undefined, redundancia: pideRed || undefined }
  return conEnlacesInfra(asignarDireccionamiento(p))
}

/** Requerimientos declarados que el generador todavía NO dimensiona (se conservan como advertencia explícita). */
export function noDimensionados(req: Req): string[] {
  const out: string[] = [], ds = req.detalles ?? []
  if (req.alturaM != null) out.push(`Altura indicada: ${req.alturaM} m (las rutas de cable usan altura de techo fija de 2,7 m).`)
  const sin = (tipo: string, ya: string[], t: string) => { const x = ds.filter(d => d.tipo === tipo && !ya.includes(d.etiqueta)).map(d => d.etiqueta); if (x.length) out.push(`${t} declaradas: ${x.join('; ')}.`) }
  sin('seguridad', ['Firewall'], 'Seguridad (solo se dimensiona el firewall; el resto es configuración o licenciamiento)')
  sin('redundancia', ['Redundancia / alta disponibilidad', 'Doble enlace / proveedor'], 'Redundancia (solo se dimensiona un segundo router)')
  for (const [t, n] of [['norma', 'Normas'], ['tecnico', 'Requisitos técnicos'], ['restriccion', 'Restricciones']] as const) sin(t, [], n)
  return out
}
