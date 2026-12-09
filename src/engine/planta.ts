import { altoInterior } from './alturas'
import type { Abertura, Ambiente, Cable, Muro, PlantaPiso, Proyecto } from './types'

export const HUELLA_TIPO = { w: 25, d: 14 } // planta tipo estimada (m)
/** Lienzo del proyecto (m): el definido por el usuario o la planta tipo. */
export const huellaDe = (p: Proyecto) => p.huella ?? HUELLA_TIPO
const ALTO_PUERTA = 2.1, ALTO_VENTANA_INF = 0.9

/** Planta tipo estimada (la que ya se dibujaba): piso 1 con sala de telecom., recepción y reuniones; pisos superiores diáfanos. */
export function plantaTipo(piso: number): PlantaPiso {
  const TW = HUELLA_TIPO.w
  const ext = (id: string, x1: number, z1: number, x2: number, z2: number): Muro => ({ id, x1, z1, x2, z2, tipo: 'exterior' })
  const muros: Muro[] = [ext(`P${piso}-M1`, 0, 0, TW, 0), ext(`P${piso}-M2`, TW, 0, TW, 14), ext(`P${piso}-M3`, TW, 14, 0, 14), ext(`P${piso}-M4`, 0, 14, 0, 0)]
  const ab: Abertura[] = [
    { id: `P${piso}-A1`, muroId: `P${piso}-M3`, pos: TW - 11.6, ancho: 1.6, tipo: 'puerta' },
    { id: `P${piso}-A2`, muroId: `P${piso}-M1`, pos: 11, ancho: 3, tipo: 'ventana' }, { id: `P${piso}-A3`, muroId: `P${piso}-M1`, pos: 19, ancho: 3.5, tipo: 'ventana' },
    { id: `P${piso}-A4`, muroId: `P${piso}-M2`, pos: 5, ancho: 3, tipo: 'ventana' }, { id: `P${piso}-A5`, muroId: `P${piso}-M2`, pos: 9.5, ancho: 2.5, tipo: 'ventana' },
    { id: `P${piso}-A6`, muroId: `P${piso}-M4`, pos: 4, ancho: 3, tipo: 'ventana' },
  ]
  if (piso !== 1) return { piso, muros, aberturas: ab, ambientes: [
    { id: `P${piso}-AMB1`, nombre: 'Oficinas', x: 0, z: 0, w: TW, d: 14, color: '#FFFFFF', uso: 'general', lx: 0.25, lz: 0.9 },
    { id: `P${piso}-AMB2`, nombre: 'Ducto', x: 1.35, z: 1.35, w: 1.3, d: 1.3, color: 'transparent', uso: 'ducto' }] }
  muros.push(
    { id: 'P1-M5', x1: 0, z1: 4.5, x2: 4.5, z2: 4.5, tipo: 'vidrio' }, { id: 'P1-M6', x1: 4.5, z1: 0, x2: 4.5, z2: 4.5, tipo: 'vidrio' },
    { id: 'P1-M7', x1: 4.5, z1: 2.6, x2: 9, z2: 2.6, tipo: 'interior' }, { id: 'P1-M8', x1: 15, z1: 0, x2: 15, z2: 2.6, tipo: 'interior' }, { id: 'P1-M9', x1: 15, z1: 2.6, x2: TW, z2: 2.6, tipo: 'interior' })
  ab.push({ id: 'P1-A7', muroId: 'P1-M5', pos: 2.45, ancho: 1.1, tipo: 'puerta' }, { id: 'P1-A8', muroId: 'P1-M9', pos: 0.3, ancho: 1, tipo: 'puerta' })
  return { piso, muros, aberturas: ab, ambientes: [
    { id: 'P1-AMB1', nombre: 'Área de trabajo', x: 0, z: 0, w: TW, d: 14, color: '#FFFFFF', uso: 'general', lx: 9.5, lz: 5.8 },
    { id: 'P1-AMB2', nombre: 'Sala telecom.', x: 0, z: 0, w: 4.5, d: 4.5, color: '#F4F5F7', uso: 'telecom', lx: 0.25, lz: 0.55 },
    { id: 'P1-AMB3', nombre: 'Recepción', x: 4.5, z: 0, w: 4.5, d: 2.6, color: '#F4F5F7', uso: 'recepcion', lx: 4.75, lz: 2.15 },
    { id: 'P1-AMB4', nombre: 'Reuniones', x: 15, z: 0, w: TW - 15, d: 2.6, color: '#DCFCE7', uso: 'reuniones', lx: 15.25, lz: 0.85 }] }
}
const nPisos = (p: Proyecto) => Math.max(...p.dispositivos.map(d => d.piso), ...p.racks.map(r => r.piso), 1)
/** Planta de un piso: la editada del proyecto o, si no existe, la planta tipo. */
/** Planta de un espacio vacío: 4 muros exteriores, una puerta al sur y un ambiente general. */
export function plantaVacia(piso: number, w: number, d: number): PlantaPiso {
  const ext = (id: string, x1: number, z1: number, x2: number, z2: number): Muro => ({ id: `P${piso}-${id}`, x1, z1, x2, z2, tipo: 'exterior' })
  return { piso, muros: [ext('M1', 0, 0, w, 0), ext('M2', w, 0, w, d), ext('M3', w, d, 0, d), ext('M4', 0, d, 0, 0)],
    aberturas: [{ id: `P${piso}-A1`, muroId: `P${piso}-M3`, pos: Math.max(0, Math.round(((w - 1) / 2) * 2) / 2), ancho: Math.min(1, w), tipo: 'puerta' }],
    ambientes: [{ id: `P${piso}-AMB1`, nombre: 'Espacio', x: 0, z: 0, w, d, color: '#FFFFFF', uso: 'general', lx: 0.25, lz: Math.max(0.55, d - 0.65) }] }
}
export const plantaDe = (p: Proyecto, piso: number): PlantaPiso => p.plantas?.find(x => x.piso === piso) ?? (p.huella ? plantaVacia(piso, p.huella.w, p.huella.d) : plantaTipo(piso))
/** Materializa la planta de todos los pisos en el proyecto (se hace al primer cambio arquitectónico). */
export const conPlantas = (p: Proyecto): PlantaPiso[] => p.plantas ?? Array.from({ length: nPisos(p) }, (_, i) => plantaDe(p, i + 1))
const snap = (v: number) => Math.round(v * 2) / 2
const lim = (v: number, max: number) => Math.min(max, Math.max(0, snap(v)))
const cambia = (p: Proyecto, piso: number, f: (pl: PlantaPiso) => PlantaPiso): Proyecto => {
  const base = conPlantas(p); const hay = base.some(x => x.piso === piso)
  return { ...p, plantas: (hay ? base : [...base, plantaDe(p, piso)]).map(x => (x.piso === piso ? f(x) : x)) }
}
const idLibre = (p: Proyecto, pref: string, piso: number) => { const usados = new Set(conPlantas(p).flatMap(x => [...x.muros, ...x.aberturas, ...x.ambientes].map(e => e.id))); let n = 1; while (usados.has(`P${piso}-${pref}${n}`)) n++; return `P${piso}-${pref}${n}` }

/** Agrega un muro; se fuerza horizontal o vertical (el eje dominante) y se ajusta a 0,5 m. Devuelve id vacío si queda de largo < 0,5 m. */
export function agregarMuro(p: Proyecto, piso: number, x1: number, z1: number, x2: number, z2: number, tipo: Muro['tipo'] = 'interior'): { p: Proyecto; id: string } {
  const { w: PW, d: PD } = huellaDe(p), a = { x: lim(x1, PW), z: lim(z1, PD) }, horiz = Math.abs(x2 - x1) >= Math.abs(z2 - z1)
  const b = horiz ? { x: lim(x2, PW), z: a.z } : { x: a.x, z: lim(z2, PD) }
  if (Math.hypot(b.x - a.x, b.z - a.z) < 0.5) return { p, id: '' }
  const id = idLibre(p, 'M', piso)
  return { p: cambia(p, piso, pl => ({ ...pl, muros: [...pl.muros, { id, x1: a.x, z1: a.z, x2: b.x, z2: b.z, tipo }] })), id }
}
export const largoMuro = (m: Muro) => Math.hypot(m.x2 - m.x1, m.z2 - m.z1)
/** Muro más cercano (≤ tol m) a un punto, con la distancia recorrida sobre él. */
export function muroCerca(pl: PlantaPiso, x: number, z: number, tol = 0.5): { muro: Muro; pos: number } | null {
  let mejor: { muro: Muro; pos: number; d: number } | null = null
  for (const m of pl.muros) {
    const L = largoMuro(m), ux = (m.x2 - m.x1) / L, uz = (m.z2 - m.z1) / L
    const t = (x - m.x1) * ux + (z - m.z1) * uz, d = Math.abs(-(x - m.x1) * uz + (z - m.z1) * ux)
    if (t >= 0 && t <= L && d <= tol && (!mejor || d < mejor.d)) mejor = { muro: m, pos: t, d }
  }
  return mejor
}
/** Agrega puerta o ventana centrada en la posición pedida; se recorta al muro y no puede solaparse con otra abertura. */
export function agregarAbertura(p: Proyecto, piso: number, x: number, z: number, tipo: Abertura['tipo']): { p: Proyecto; id: string } {
  const pl = plantaDe(p, piso), c = muroCerca(pl, x, z); if (!c) return { p, id: '' }
  const ancho = Math.min(tipo === 'puerta' ? 1 : 1.5, largoMuro(c.muro)), pos = Math.min(largoMuro(c.muro) - ancho, Math.max(0, snap(c.pos - ancho / 2)))
  if (pl.aberturas.some(a => a.muroId === c.muro.id && pos < a.pos + a.ancho && a.pos < pos + ancho)) return { p, id: '' }
  const id = idLibre(p, 'A', piso)
  return { p: cambia(p, piso, q => ({ ...q, aberturas: [...q.aberturas, { id, muroId: c.muro.id, pos, ancho, tipo }] })), id }
}
export function agregarAmbiente(p: Proyecto, piso: number, x1: number, z1: number, x2: number, z2: number, nombre?: string): { p: Proyecto; id: string } {
  const { w: PW, d: PD } = huellaDe(p), x = lim(Math.min(x1, x2), PW), z = lim(Math.min(z1, z2), PD), w = lim(Math.max(x1, x2), PW) - x, d = lim(Math.max(z1, z2), PD) - z
  if (w < 1 || d < 1) return { p, id: '' }
  const id = idLibre(p, 'AMB', piso), n = conPlantas(p).find(q => q.piso === piso)?.ambientes.length ?? 0
  return { p: cambia(p, piso, pl => ({ ...pl, ambientes: [...pl.ambientes, { id, nombre: nombre ?? `Ambiente ${n + 1}`, x, z, w, d, color: '#DCFCE7', uso: 'general' as const }] })), id }
}
export const renombrarAmbiente = (p: Proyecto, id: string, nombre: string): Proyecto => {
  const piso = conPlantas(p).find(q => q.ambientes.some(a => a.id === id))?.piso; return piso ? cambia(p, piso, pl => ({ ...pl, ambientes: pl.ambientes.map(a => (a.id === id ? { ...a, nombre } : a)) })) : p
}
export const esPlanta = (p: Proyecto, id: string) => conPlantas(p).some(q => [...q.muros, ...q.aberturas, ...q.ambientes].some(e => e.id === id))
/** Elimina un muro (con sus aberturas), una abertura o un ambiente. */
export function quitarPlanta(p: Proyecto, id: string): Proyecto {
  const piso = conPlantas(p).find(q => [...q.muros, ...q.aberturas, ...q.ambientes].some(e => e.id === id))?.piso; if (!piso) return p
  return cambia(p, piso, pl => ({ ...pl, muros: pl.muros.filter(m => m.id !== id), aberturas: pl.aberturas.filter(a => a.id !== id && a.muroId !== id), ambientes: pl.ambientes.filter(a => a.id !== id) }))
}
/** Área (m²) de un ambiente descontando los ambientes dibujados después que caen dentro (p. ej. el área de trabajo sin las salas). */
export function areaAmbiente(pl: PlantaPiso, a: Ambiente): number {
  const i = pl.ambientes.indexOf(a), ov = (b: Ambiente) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.z + a.d, b.z + b.d) - Math.max(a.z, b.z))
  return Math.max(0, a.w * a.d - pl.ambientes.slice(i + 1).filter(b => b.uso !== 'ducto').reduce((s, b) => s + ov(b), 0))
}
/** Cantidad de muros (interiores y vidrio) que atraviesa el recorrido horizontal de un cable. Informativo: el largo del cable NO cambia (supuesto: tendido sobre cielo falso). */
export function murosCruzados(p: Proyecto, c: Cable): number {
  const org = p.dispositivos.find(d => d.id === c.origen), dst = p.dispositivos.find(d => d.id === c.destino); if (!org || !dst || org.piso !== dst.piso) return 0
  const pl = plantaDe(p, org.piso), hs = c.ruta.slice(1, -1).filter((_, i, arr) => i < arr.length - 1)
  let n = 0; const vistos = new Set<string>()
  for (let i = 0; i < hs.length - 1; i++) {
    const [ax, , az] = hs[i], [bx, , bz] = hs[i + 1]
    for (const m of pl.muros.filter(m => m.tipo !== 'exterior')) {
      const mx0 = Math.min(m.x1, m.x2), mx1 = Math.max(m.x1, m.x2), mz0 = Math.min(m.z1, m.z2), mz1 = Math.max(m.z1, m.z2)
      const sx0 = Math.min(ax, bx), sx1 = Math.max(ax, bx), sz0 = Math.min(az, bz), sz1 = Math.max(az, bz)
      const cruza = m.z1 === m.z2 ? (sz0 === sz1 ? false : m.z1 > sz0 && m.z1 < sz1 && sx0 >= mx0 && sx0 <= mx1) : (sx0 === sx1 ? false : m.x1 > sx0 && m.x1 < sx1 && sz0 >= mz0 && sz0 <= mz1)
      if (cruza && !vistos.has(m.id)) { vistos.add(m.id); n++ }
    }
  }
  return n
}

export interface CambioMuro { x1?: number; z1?: number; largo?: number; orient?: 'h' | 'v'; alto?: number | null }
const r2 = (v: number) => Math.round(v * 100) / 100
/** Edita un muro (posición del punto inicial, largo, orientación y altura; null = altura del piso). Valida dimensiones positivas, límites del edificio, altura ≤ altura interior y que sus puertas/ventanas sigan cabiendo. Devuelve el proyecto sin cambios y el motivo si no es válido. */
export function editarMuro(p: Proyecto, id: string, c: CambioMuro): { p: Proyecto; error?: string } {
  const pl = conPlantas(p).find(q => q.muros.some(m => m.id === id)), m = pl?.muros.find(x => x.id === id); if (!pl || !m) return { p, error: 'El muro no existe.' }
  const { w: W, d: D } = huellaDe(p), horiz = Math.abs(m.z2 - m.z1) < 1e-9, orient = c.orient ?? (horiz ? 'h' : 'v')
  const x1 = c.x1 ?? m.x1, z1 = c.z1 ?? m.z1, L = c.largo ?? largoMuro(m)
  if (![x1, z1, L].every(Number.isFinite)) return { p, error: 'Los valores deben ser números.' }
  if (L <= 0) return { p, error: 'El largo debe ser positivo.' }
  if (L < 0.5) return { p, error: 'El largo mínimo de un muro es 0,5 m.' }
  const sg = orient === 'h' ? (m.x2 < m.x1 ? -1 : 1) : (m.z2 < m.z1 ? -1 : 1), x2 = orient === 'h' ? x1 + sg * L : x1, z2 = orient === 'h' ? z1 : z1 + sg * L
  const dentro = (x: number, z: number) => x >= -1e-9 && x <= W + 1e-9 && z >= -1e-9 && z <= D + 1e-9
  if (!dentro(x1, z1) || !dentro(x2, z2)) return { p, error: `El muro queda fuera del edificio (${W} × ${D} m). Ajusta la posición o el largo.` }
  let alto: number | undefined = m.alto
  if (c.alto === null) alto = undefined
  else if (c.alto !== undefined) {
    if (!Number.isFinite(c.alto) || c.alto <= 0) return { p, error: 'La altura debe ser positiva.' }
    const max = altoInterior(p, pl.piso); if (c.alto > max + 1e-9) return { p, error: `La altura no puede superar la altura interior del piso (${r2(max)} m).` }
    alto = c.alto >= max - 1e-9 ? undefined : r2(c.alto)
  }
  const mal = pl.aberturas.find(a => a.muroId === id && a.pos + a.ancho > L + 1e-9)
  if (mal) return { p, error: `${mal.id} (${mal.tipo}) no cabe en el muro de ${r2(L)} m: elimínala o acorta el muro menos.` }
  const nuevo: Muro = { ...m, x1: r2(x1), z1: r2(z1), x2: r2(x2), z2: r2(z2) }; if (alto === undefined) delete nuevo.alto; else nuevo.alto = alto
  return { p: { ...p, plantas: conPlantas(p).map(q => (q.piso === pl.piso ? { ...q, muros: q.muros.map(k => (k.id === id ? nuevo : k)) } : q)) } }
}
