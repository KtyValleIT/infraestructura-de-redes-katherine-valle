import type { BandaWifi, Dispositivo, MaterialMuro, Muro, ParamsWifiEdit, Proyecto } from './types'
import { modelo } from './catalog'
import { conPlantas, huellaDe, largoMuro, plantaDe } from './planta'
import { altoInterior, altoMuro, cotaPiso } from './alturas'
import { problemasPuertos } from './puertos'
import { simular, SIN_FALLAS, type Fallas } from './simulacion'

/** Estimación simplificada de cobertura WiFi: modelo log-distancia con atenuación por muros. NO es un estudio de radiofrecuencia ni una certificación.
 *  RSSI(dBm) = Tx − [PL(1 m) + 10·n·log10(d)] − Σ atenuación de muros/aberturas cruzados (línea recta AP→punto; sin reflexiones ni difracción).
 *  Todos los parámetros marcados «asumido» son estimaciones genéricas editables; no provienen de una ficha de fabricante. */
export type Banda = BandaWifi
export type Material = MaterialMuro
export const BANDAS: Banda[] = ['2.4', '5']
export const MATERIALES: Material[] = ['tabique', 'madera', 'vidrio', 'ladrillo', 'hormigon']
export const MATERIAL_ETQ: Record<Material, string> = { tabique: 'Tabique liviano', madera: 'Madera', vidrio: 'Vidrio', ladrillo: 'Ladrillo', hormigon: 'Hormigón' }
export interface Params { txDbm: Record<Banda, number>; exponente: number; atenuacion: Record<Material, Record<Banda, number>>; umbrales: { fuerte: number; aceptable: number; debil: number }; objetivoPct: number; soporta5: boolean; entrepiso: { material: Material; db: Record<Banda, number> } }
/** Atenuación estimada de un entrepiso (dB por piso atravesado), por material de la losa; asumida, editable. */
export const ENTREPISO_DEF: Record<Material, Record<Banda, number>> = { tabique: { '2.4': 4, '5': 5 }, madera: { '2.4': 8, '5': 10 }, vidrio: { '2.4': 4, '5': 5 }, ladrillo: { '2.4': 12, '5': 15 }, hormigon: { '2.4': 15, '5': 18 } }
/** Altura entre pisos usada para la distancia 3D (m), igual a la del modelo 3D. */
/** Alturas del modelo 3D: receptor (cliente) a 1 m del suelo y AP bajo el cielo del piso. */
export const ALT_RECEPTOR = 1.0, AP_BAJO_CIELO = 0.2
export const WIFI_DEFAULT: Params = {
  txDbm: { '2.4': 18, '5': 18 }, // asumido: potencia efectiva típica de un AP de techo; no es la especificación de ningún modelo
  exponente: 3.2, // asumido: entorno de oficina con obstáculos (2,7 a 3,5 según la literatura)
  atenuacion: { // dB por cruce, asumido (valores típicos de la literatura de planificación; varían con el espesor y la construcción real)
    tabique: { '2.4': 3, '5': 4 }, madera: { '2.4': 4, '5': 6 }, vidrio: { '2.4': 2, '5': 3 }, ladrillo: { '2.4': 8, '5': 10 }, hormigon: { '2.4': 12, '5': 16 } },
  umbrales: { fuerte: -60, aceptable: -70, debil: -80 }, // dBm: ≥ fuerte, ≥ aceptable, ≥ débil; por debajo = sin cobertura útil
  objetivoPct: 80, // % de superficie con señal aceptable que se espera en un piso con AP
  entrepiso: { material: 'hormigon', db: ENTREPISO_DEF.hormigon }, // asumido: losa de hormigón
  soporta5: true, // asumido: el AP genérico del catálogo es de doble banda (el catálogo no declara bandas)
}
/** Pérdida a 1 m en espacio libre: 20·log10(4π·d/λ) con λ a 2,45 y 5,5 GHz (física, no una especificación). */
export const PL1M: Record<Banda, number> = { '2.4': 40.2, '5': 47.2 }
export const FRECUENCIA_ETQ: Record<Banda, string> = { '2.4': '2,4 GHz', '5': '5 GHz' }
export const paramsDe = (p: Proyecto): Params => {
  const D = WIFI_DEFAULT, w: ParamsWifiEdit = p.wifi ?? {}
  return { txDbm: { ...D.txDbm, ...w.txDbm }, exponente: w.exponente ?? D.exponente, umbrales: { ...D.umbrales, ...w.umbrales }, objetivoPct: w.objetivoPct ?? D.objetivoPct, soporta5: w.soporta5 ?? D.soporta5,
    entrepiso: (() => { const m = w.entrepiso?.material ?? D.entrepiso.material; return { material: m, db: { '2.4': w.entrepiso?.db?.['2.4'] ?? ENTREPISO_DEF[m]['2.4'], '5': w.entrepiso?.db?.['5'] ?? ENTREPISO_DEF[m]['5'] } } })(),
    atenuacion: Object.fromEntries(MATERIALES.map(m => [m, { ...D.atenuacion[m], ...w.atenuacion?.[m] }])) as Params['atenuacion'] }
}
/** Material efectivo del muro: el asignado o el deducido de su tipo (exterior → hormigón, interior → tabique, vidrio → vidrio). */
export const materialDe = (m: Muro): Material => m.material ?? (m.tipo === 'exterior' ? 'hormigon' : m.tipo === 'vidrio' ? 'vidrio' : 'tabique')
/** Espesor visual predeterminado (m) según el material; no es editable ni interviene en el cálculo WiFi. */
export const ESPESOR_VISUAL: Record<Material, number> = { hormigon: 0.2, ladrillo: 0.15, tabique: 0.1, madera: 0.06, vidrio: 0.05 }
export const espesorVisual = (m: Muro) => ESPESOR_VISUAL[materialDe(m)]
/** Altura (m, sobre el suelo del piso evaluado) del AP: bajo el cielo de su piso. */
export const alturaAP = (p: Proyecto, ap: Dispositivo, piso = ap.piso) => cotaPiso(p, ap.piso) + altoInterior(p, ap.piso) - AP_BAJO_CIELO - cotaPiso(p, piso)
export type Nivel = 'fuerte' | 'aceptable' | 'debil' | 'sin'
export const nivelDe = (r: number, u: Params['umbrales']): Nivel => (r >= u.fuerte ? 'fuerte' : r >= u.aceptable ? 'aceptable' : r >= u.debil ? 'debil' : 'sin')
export const NIVEL_ETQ: Record<Nivel, string> = { fuerte: 'Señal fuerte', aceptable: 'Aceptable', debil: 'Débil', sin: 'Sin cobertura útil' }
/** Distancia en espacio libre (sin muros) a la que se alcanza un nivel dado; sirve para dimensionar las esferas 3D. */
export const radioAbierto = (prm: Params, b: Banda, dbm: number) => Math.min(80, Math.pow(10, (prm.txDbm[b] - PL1M[b] - dbm) / (10 * prm.exponente)))

export const esAP = (d: Dispositivo) => !!d.modeloId && modelo(d.modeloId)?.categoria === 'ap'
export const apsDe = (p: Proyecto, piso?: number) => p.dispositivos.filter(d => esAP(d) && (piso === undefined || d.piso === piso))

export interface EstadoAP { id: string; emite: boolean; alimentacion: 'PoE' | 'externa'; red: boolean; motivoSenal: string; motivoRed: string }
/** Distingue SEÑAL (emisión de radio, requiere alimentación), ALIMENTACIÓN (PoE por el mismo cable o fuente propia) y RED (acceso a la infraestructura cableada). */
export function estadoAP(p: Proyecto, f: Fallas, ap: Dispositivo, sim = simular(p, f), mal = problemasPuertos(p).invalidos): EstadoAP {
  const poe = (ap.cargaPoeW ?? 0) > 0, c = p.cables.find(x => x.origen === ap.id), red = sim.estado[ap.id] === 'ok', motivoRed = red ? 'Operativo' : sim.causa[ap.id] ?? 'Sin acceso'
  const base = { id: ap.id, alimentacion: (poe ? 'PoE' : 'externa') as 'PoE' | 'externa', red, motivoRed }
  if (f.off.includes(ap.id)) return { ...base, emite: false, motivoSenal: 'Apagado manualmente' }
  if (!poe) return { ...base, emite: !f.apagon, motivoSenal: f.apagon ? 'Corte eléctrico general: AP con alimentación externa sin respaldo' : 'Alimentación externa: emite aunque el enlace de datos falle' }
  if (!c) return { ...base, emite: false, motivoSenal: 'Sin cable: no recibe PoE' }
  if (f.cut.includes(c.id)) return { ...base, emite: false, motivoSenal: `Cable ${c.id} desconectado: pierde PoE (alimentación y datos van por el mismo cable)` }
  if (mal[c.id]) return { ...base, emite: false, motivoSenal: `Cable no válido: ${mal[c.id]}` }
  if (!sim.infraUp[c.destino]) return { ...base, emite: false, motivoSenal: `${c.destino} sin energía o apagado: sin PoE` }
  return { ...base, emite: true, motivoSenal: 'Alimentado por PoE' }
}

/** Atenuación total (dB) y número de cruces de la trayectoria (ax,az,hA)→(bx,bz,hB) con los muros del piso; hA y hB son alturas sobre el suelo del piso evaluado. Un muro solo atenúa si la recta 3D pasa por debajo de su altura (una división de media altura no atenúa una trayectoria que la sobrevuela) y sobre el suelo. Las puertas cuentan como madera (hasta 2,1 m) y las ventanas como vidrio (entre 0,9 y 2,1 m); fuera de ese tramo vale el material del muro. */
export function atenuacion(p: Proyecto, piso: number, ax: number, az: number, bx: number, bz: number, prm: Params, b: Banda, hA = ALT_RECEPTOR, hB = ALT_RECEPTOR) {
  const pl = plantaDe(p, piso); let db = 0, cruces = 0
  for (const m of pl.muros) {
    const dx = bx - ax, dz = bz - az, ex = m.x2 - m.x1, ez = m.z2 - m.z1, den = dx * ez - dz * ex; if (Math.abs(den) < 1e-9) continue
    const t = ((m.x1 - ax) * ez - (m.z1 - az) * ex) / den, u = ((m.x1 - ax) * dz - (m.z1 - az) * dx) / den
    if (t <= 1e-6 || t >= 1 - 1e-6 || u < 0 || u > 1) continue
    const h = hA + (hB - hA) * t; if (h < 0 || h >= altoMuro(p, piso, m)) continue // por debajo del suelo (otro piso) o por encima del muro
    const pos = u * largoMuro(m), ab = pl.aberturas.find(a => a.muroId === m.id && pos >= a.pos && pos <= a.pos + a.ancho && (a.tipo === 'puerta' ? h <= 2.1 : h >= 0.9 && h <= 2.1))
    db += prm.atenuacion[ab ? (ab.tipo === 'ventana' ? 'vidrio' : 'madera') : materialDe(m)][b]; cruces++
  }
  return { db, cruces }
}
/** RSSI estimada en (x,z) del piso evaluado desde un AP de cualquier piso. Distancia 3D con las alturas reales (cota de cada piso, AP bajo el cielo, receptor a 1 m); cada entrepiso atravesado resta la atenuación de losa; los muros considerados son los del piso evaluado, con la altura de la trayectoria en cada cruce. */
export const rssi = (p: Proyecto, ap: Dispositivo, x: number, z: number, prm: Params, b: Banda, piso = ap.piso) => {
  const np = Math.abs(piso - ap.piso), hA = alturaAP(p, ap, piso), dv = ALT_RECEPTOR - hA, d = Math.max(1, Math.hypot(x - ap.x, z - ap.z, dv)), a = atenuacion(p, piso, ap.x, ap.z, x, z, prm, b, hA, ALT_RECEPTOR), ent = np * prm.entrepiso.db[b]
  return { dbm: prm.txDbm[b] - (PL1M[b] + 10 * prm.exponente * Math.log10(d)) - a.db - ent, dist: d, db: a.db + ent, cruces: a.cruces, entrepisos: np }
}

export interface MapaWifi { piso: number; banda: Banda; w: number; d: number; cell: number; nx: number; nz: number; rssi: Float32Array; n: Uint8Array; aps: { id: string; x: number; z: number; piso: number }[]
  pct: Record<Nivel, number>; aceptable: number; solape: number; nota: string }
const cache = new WeakMap<Proyecto, Map<string, MapaWifi>>()
/** Mapa de intensidad del piso: mejor señal de los AP que emiten en la banda; recalcula solo cuando cambian el proyecto o las fallas simuladas. */
export function mapaWifi(p: Proyecto, f: Fallas, piso: number, b: Banda): MapaWifi {
  const key = `${piso}|${b}|${f.off.join(',')}|${f.cut.join(',')}|${f.apagon}`; let m = cache.get(p); if (!m) cache.set(p, (m = new Map()))
  const hit = m.get(key); if (hit) return hit
  const prm = paramsDe(p), { w, d } = huellaDe(p), cell = Math.round(Math.max(0.5, Math.sqrt((w * d) / 6000)) * 4) / 4, nx = Math.ceil(w / cell), nz = Math.ceil(d / cell)
  const sim = simular(p, f), mal = problemasPuertos(p).invalidos, hayBanda = b === '2.4' || prm.soporta5
  const aps = hayBanda ? apsDe(p).filter(a => estadoAP(p, f, a, sim, mal).emite) : []
  const R = new Float32Array(nx * nz).fill(-120), N = new Uint8Array(nx * nz), cnt: Record<Nivel, number> = { fuerte: 0, aceptable: 0, debil: 0, sin: 0 }; let sol = 0, cubiertas = 0
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = (i + 0.5) * cell, z = (j + 0.5) * cell; let best = -120
    for (const a of aps) { const r = rssi(p, a, x, z, prm, b, piso).dbm; if (r > best) best = r; if (r >= prm.umbrales.aceptable) N[j * nx + i]++ }
    R[j * nx + i] = best; const nv = nivelDe(best, prm.umbrales); cnt[nv]++
    if (N[j * nx + i] >= 1) cubiertas++; if (N[j * nx + i] >= 2) sol++
  }
  const T = nx * nz, pct = { fuerte: (cnt.fuerte / T) * 100, aceptable: (cnt.aceptable / T) * 100, debil: (cnt.debil / T) * 100, sin: (cnt.sin / T) * 100 }
  const out: MapaWifi = { piso, banda: b, w, d, cell, nx, nz, rssi: R, n: N, aps: aps.map(a => ({ id: a.id, x: a.x, z: a.z, piso: a.piso })), pct, aceptable: pct.fuerte + pct.aceptable, solape: cubiertas ? (sol / cubiertas) * 100 : 0,
    nota: !hayBanda ? 'El AP no soporta 5 GHz con los parámetros actuales.' : aps.length ? '' : 'Ningún AP emite en el edificio.' }
  m.set(key, out); return out
}
/** Intensidad estimada en un punto, por AP, para la consulta del plano. */
export function consulta(p: Proyecto, f: Fallas, piso: number, b: Banda, x: number, z: number) {
  const prm = paramsDe(p), sim = simular(p, f), mal = problemasPuertos(p).invalidos
  const l = apsDe(p).map(a => ({ a, e: estadoAP(p, f, a, sim, mal) })).filter(q => q.e.emite && (b === '2.4' || prm.soporta5)).map(q => ({ id: q.a.id, piso: q.a.piso, ...rssi(p, q.a, x, z, prm, b, piso) })).sort((u, v) => v.dbm - u.dbm)
  return { aps: l, mejor: l[0], nivel: nivelDe(l[0]?.dbm ?? -120, prm.umbrales) }
}
/** ¿El piso requiere cobertura WiFi? Por defecto sí si aloja equipos finales (fuera de racks) o un AP; el usuario puede forzarlo en cualquier sentido (p.wifi.requiere). */
export const requiereWifi = (p: Proyecto, piso: number) => p.wifi?.requiere?.[String(piso)] ?? p.dispositivos.some(d => d.piso === piso && (!d.rackId || esAP(d)))
/** Hallazgos de cobertura de TODOS los pisos (estimación de diseño, sin fallas simuladas). Un piso que requiere WiFi se evalúa en cada banda soportada, con AP propios o ajenos, y se advierte si alguna queda bajo el objetivo; el que no la requiere se informa aparte. */
export function problemasWifi(p: Proyecto, f: Fallas = SIN_FALLAS) {
  const prm = paramsDe(p), bandas: Banda[] = prm.soporta5 ? ['2.4', '5'] : ['2.4'], max = Math.max(1, ...p.dispositivos.map(d => d.piso), ...(p.plantas ?? []).map(q => q.piso))
  return Array.from({ length: max }, (_, i) => i + 1).map(piso => {
    const ms = bandas.map(b => ({ b, m: mapaWifi(p, f, piso, b) })), req = requiereWifi(p, piso), peor = ms.reduce((u, v) => (v.m.aceptable < u.m.aceptable ? v : u)), ok = ms.every(x => x.m.aceptable >= prm.objetivoPct)
    const propios = apsDe(p, piso).length, det = ms.map(({ b, m }) => `${FRECUENCIA_ETQ[b]}: ${m.aceptable.toFixed(0)} % aceptable (≥ ${prm.umbrales.aceptable} dBm), ${m.pct.debil.toFixed(0)} % débil, ${m.pct.sin.toFixed(0)} % sin cobertura útil, superposición ${m.solape.toFixed(0)} %`).join(' · ')
    const aps = Array.from(new Set([...apsDe(p, piso).map(a => a.id), ...ms.flatMap(x => x.m.aps.map(a => a.id))]))
    return { piso, requiere: req, id: `WIFI-P${piso}`, aps, pct: peor.m.aceptable, objetivo: prm.objetivoPct, ok, banda: peor.b,
      explicacion: req ? `Cobertura WiFi del piso ${piso} (${propios ? `${propios} AP propio(s)` : 'sin AP propios'}): ${det}. Estimación simplificada, no un estudio de radiofrecuencia.${aps.length ? ` AP que aportan: ${aps.join(', ')}.` : ''}` : `Piso ${piso}: no requiere cobertura WiFi (sin equipos finales ni AP; se puede cambiar en los parámetros WiFi). Recibe ${peor.m.aceptable.toFixed(0)} % aceptable en ${FRECUENCIA_ETQ[peor.b]} de forma incidental.` }
  })
}
/** Cambia el material de un muro (sin eliminarlo ni reconstruir): materializa las plantas si aún eran las estimadas. material undefined = volver al deducido del tipo. */
export function setMaterial(p: Proyecto, muroId: string, material?: Material): Proyecto {
  const base = conPlantas(p); if (!base.some(pl => pl.muros.some(m => m.id === muroId))) return p
  return { ...p, plantas: base.map(pl => ({ ...pl, muros: pl.muros.map(m => (m.id === muroId ? (material ? { ...m, material } : (({ material: _x, ...r }) => r)(m)) : m)) })) }
}
/** Edita parámetros WiFi (fusión superficial por sección); valores no numéricos se ignoran. */
export function editarParams(p: Proyecto, c: ParamsWifiEdit): Proyecto {
  const w = p.wifi ?? {}, num = (v: unknown) => typeof v === 'number' && Number.isFinite(v)
  const n: ParamsWifiEdit = { ...w, txDbm: { ...w.txDbm, ...c.txDbm }, umbrales: { ...w.umbrales, ...c.umbrales }, atenuacion: { ...w.atenuacion } }
  if (c.atenuacion) for (const k of Object.keys(c.atenuacion) as Material[]) n.atenuacion![k] = { ...w.atenuacion?.[k], ...c.atenuacion[k] }
  if (c.entrepiso) n.entrepiso = { ...w.entrepiso, ...c.entrepiso, db: { ...w.entrepiso?.db, ...c.entrepiso.db } }
  if (num(c.exponente) && c.exponente! > 0.5) n.exponente = c.exponente; if (num(c.objetivoPct)) n.objetivoPct = Math.min(100, Math.max(0, c.objetivoPct!)); if (c.requiere) n.requiere = { ...w.requiere, ...c.requiere }
  if (typeof c.soporta5 === 'boolean') n.soporta5 = c.soporta5
  return { ...p, wifi: n }
}
