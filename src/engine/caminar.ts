import type { Proyecto, Muro, PlantaPiso } from './types'
import { plantaDe, huellaDe, largoMuro } from './planta'
import { espesorVisual } from './wifi'
import { altoInterior } from './alturas'
import { modelo } from './catalog'
import { rectDe, MUEBLES, type R } from './mobiliario'

/**
 * Geometría del recorrido en primera persona. Todo es 2D (planta) con un cilindro de radio fijo para el visitante:
 * no hay motor físico. Las colisiones se construyen UNA vez por (proyecto, piso, estado de puertas, mobiliario visible) y se reutilizan.
 *
 * Política de colisiones documentada:
 *  - Muros (exteriores, interiores y vidrio) y ventanas: sólidos. Un muro de media altura también bloquea.
 *  - Puertas CERRADAS: sólidas. Puertas ABIERTAS: el hueco completo es transitable; la hoja abierta no colisiona.
 *  - Racks y equipos físicos de piso (puestos, impresoras, teléfonos): sólidos con la huella con que se dibujan.
 *    AP y cámaras van en el cielo raso: no colisionan.
 *  - Mobiliario: sólido SOLO mientras su capa está visible. Si se oculta, deja de ser sólido y la interfaz lo indica; si se vuelve a mostrar con el visitante dentro, se le expulsa al espacio libre más cercano.
 */
export const RADIO = 0.22, ALTURA_OJOS = 1.65, PASO_MAX = 0.08

export interface Puerta { id: string; muroId: string; horiz: boolean; centro: [number, number]; ancho: number; gap: R; abierta: boolean }
export interface Colisiones { rects: R[]; paredes: R[]; puertas: Puerta[]; limites: R }

const rectTramo = (m: Muro, t0: number, t1: number, hw: number): R => {
  const L = largoMuro(m) || 1, ux = (m.x2 - m.x1) / L, uz = (m.z2 - m.z1) / L
  const ax = m.x1 + ux * t0, az = m.z1 + uz * t0, bx = m.x1 + ux * t1, bz = m.z1 + uz * t1
  if (Math.abs(uz) < 1e-6) return [Math.min(ax, bx), m.z1 - hw, Math.max(ax, bx), m.z1 + hw]
  if (Math.abs(ux) < 1e-6) return [m.x1 - hw, Math.min(az, bz), m.x1 + hw, Math.max(az, bz)]
  return [Math.min(ax, bx) - hw, Math.min(az, bz) - hw, Math.max(ax, bx) + hw, Math.max(az, bz) + hw] // muro oblicuo (no se genera): caja envolvente
}
/** Límites del edificio: caja envolvente de los muros del piso (o del lienzo si no hay muros). */
export function limitesEdificio(p: Proyecto, pl: PlantaPiso): R {
  if (!pl.muros.length) { const { w, d } = huellaDe(p); return [0, 0, w, d] }
  return [Math.min(...pl.muros.flatMap(m => [m.x1, m.x2])), Math.min(...pl.muros.flatMap(m => [m.z1, m.z2])), Math.max(...pl.muros.flatMap(m => [m.x1, m.x2])), Math.max(...pl.muros.flatMap(m => [m.z1, m.z2]))]
}
/** Cajas de los equipos de piso (puestos, impresoras, teléfonos): la misma huella con que se dibuja y se selecciona el equipo. */
export const esDeCielo = (id: string, modeloId: string) => id.includes('CAM') || /^ap/i.test(modeloId)
const rectEquipo = (x: number, z: number): R => [x - 0.65, z - 0.31, x + 0.65, z + 0.79]
const rectRack = (x: number, z: number): R => [x - 0.31, z - 0.325, x + 0.31, z + 0.325]

export function colisiones(p: Proyecto, piso: number, abiertas: Record<string, boolean>, conMobiliario: boolean): Colisiones {
  const pl = plantaDe(p, piso), paredes: R[] = [], puertas: Puerta[] = [], rects: R[] = []
  for (const m of pl.muros) {
    const hw = Math.max(0.04, espesorVisual(m) / 2), L = largoMuro(m); if (L < 1e-6) continue
    const huecos = pl.aberturas.filter(a => a.muroId === m.id && a.tipo === 'puerta').sort((a, b) => a.pos - b.pos)
    let t = 0
    for (const a of huecos) {
      if (a.pos > t) paredes.push(rectTramo(m, t, a.pos, hw))
      const gap = rectTramo(m, a.pos, a.pos + a.ancho, hw + 0.04), c = [(gap[0] + gap[2]) / 2, (gap[1] + gap[3]) / 2] as [number, number]
      puertas.push({ id: a.id, muroId: m.id, horiz: Math.abs(m.z2 - m.z1) < 1e-6, centro: c, ancho: a.ancho, gap, abierta: !!abiertas[a.id] })
      t = a.pos + a.ancho
    }
    if (t < L) paredes.push(rectTramo(m, t, L, hw))
  }
  rects.push(...paredes)
  for (const q of puertas) if (!q.abierta) rects.push(q.gap) // puerta cerrada = sólido
  p.racks.filter(r => r.piso === piso).forEach(r => rects.push(rectRack(r.x, r.z)))
  p.dispositivos.filter(d => d.piso === piso && !d.rackId && !esDeCielo(d.id, d.modeloId)).forEach(d => rects.push(rectEquipo(d.x, d.z)))
  if (conMobiliario) (p.mobiliario ?? []).filter(m => m.piso === piso && MUEBLES[m.tipo].h >= 0.25).forEach(m => rects.push(rectDe(m)))
  return { rects, paredes, puertas, limites: limitesEdificio(p, pl) }
}

/** Distancia del punto al rectángulo (0 si está dentro). */
const distRect = (x: number, z: number, r: R) => { const cx = Math.min(r[2], Math.max(r[0], x)), cz = Math.min(r[3], Math.max(r[1], z)); return Math.hypot(x - cx, z - cz) }
/** Holgura: distancia libre al obstáculo más cercano (menos el radio del visitante). */
export const holgura = (c: Colisiones, x: number, z: number) => { let m = Infinity; for (const r of c.rects) m = Math.min(m, distRect(x, z, r)); return m - RADIO }

/** Expulsa el cilindro fuera de todos los rectángulos y lo mantiene dentro del edificio. Es lo que produce el deslizamiento junto a los muros. */
function resolver(c: Colisiones, x: number, z: number): [number, number] {
  const L = c.limites, k = 0.12
  for (let it = 0; it < 4; it++) {
    let mov = false
    for (const r of c.rects) {
      const cx = Math.min(r[2], Math.max(r[0], x)), cz = Math.min(r[3], Math.max(r[1], z)), dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz)
      if (d >= RADIO) continue
      mov = true
      if (d > 1e-9) { x += (dx / d) * (RADIO - d); z += (dz / d) * (RADIO - d) }
      else { // el centro quedó dentro del rectángulo: salida por la cara más cercana
        const o = [x - r[0], r[2] - x, z - r[1], r[3] - z], i = o.indexOf(Math.min(...o))
        if (i === 0) x = r[0] - RADIO; else if (i === 1) x = r[2] + RADIO; else if (i === 2) z = r[1] - RADIO; else z = r[3] + RADIO
      }
    }
    x = Math.min(L[2] - k, Math.max(L[0] + k, x)); z = Math.min(L[3] - k, Math.max(L[1] + k, z))
    if (!mov) break
  }
  return [x, z]
}
/** Desplaza (dx, dz) en subpasos de ≤ PASO_MAX: ni Shift ni una caída de fotogramas permiten atravesar un muro (el menor grosor útil es mayor que el paso). */
export function mover(c: Colisiones, x: number, z: number, dx: number, dz: number): [number, number] {
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / PASO_MAX)), sx = dx / n, sz = dz / n
  for (let i = 0; i < n; i++) [x, z] = resolver(c, x + sx, z + sz)
  return [x, z]
}
export const expulsar = (c: Colisiones, x: number, z: number) => resolver(c, x, z)

const yawHacia = (dx: number, dz: number) => Math.atan2(-dx, -dz) // cámara con rotation.y = yaw mira hacia (-sin yaw, -cos yaw)
export interface Pose { x: number; z: number; yaw: number }
/** Posición inicial: el punto libre (holgura ≥ 0,6 m) más cercano a la recepción o, si no hay, al centro del mayor ambiente de uso general. Nada específico de un proyecto. */
export function inicial(p: Proyecto, piso: number, c: Colisiones): Pose {
  const pl = plantaDe(p, piso), L = c.limites
  const util = pl.ambientes.filter(a => a.uso !== 'ducto'), rec = util.find(a => a.uso === 'recepcion'), gran = [...util].sort((a, b) => b.w * b.d - a.w * a.d)[0]
  const a = rec ?? gran, T: [number, number] = a ? [a.x + a.w / 2, a.z + a.d / 2] : [(L[0] + L[2]) / 2, (L[1] + L[3]) / 2]
  let mejor: Pose | null = null, md = Infinity
  for (let x = L[0] + 0.5; x <= L[2] - 0.5; x += 0.5) for (let z = L[1] + 0.5; z <= L[3] - 0.5; z += 0.5) {
    if (holgura(c, x, z) < 0.6) continue
    const d = Math.hypot(x - T[0], z - T[1]); if (d < md) { md = d; mejor = { x, z, yaw: 0 } }
  }
  if (!mejor) { const [x, z] = expulsar(c, T[0], T[1]); mejor = { x, z, yaw: 0 } }
  const cx = (L[0] + L[2]) / 2, cz = (L[1] + L[3]) / 2, dx = cx - mejor.x, dz = cz - mejor.z
  return { ...mejor, yaw: Math.hypot(dx, dz) > 1 ? yawHacia(dx, dz) : yawHacia(0, 1) }
}
/** Al cambiar de piso: mismas coordenadas si están libres; si no, el punto libre más cercano en anillos crecientes; si tampoco, la posición inicial del piso. */
export function ubicarEnPiso(p: Proyecto, piso: number, c: Colisiones, x: number, z: number, yaw: number): Pose {
  if (holgura(c, x, z) >= 0.45 && x >= c.limites[0] && x <= c.limites[2] && z >= c.limites[1] && z <= c.limites[3]) return { x, z, yaw }
  for (let r = 0.5; r <= 12; r += 0.5) for (let k = 0; k < 24; k++) { const a = (k / 24) * Math.PI * 2, qx = x + Math.cos(a) * r, qz = z + Math.sin(a) * r
    if (qx > c.limites[0] + 0.3 && qx < c.limites[2] - 0.3 && qz > c.limites[1] + 0.3 && qz < c.limites[3] - 0.3 && holgura(c, qx, qz) >= 0.45) return { x: qx, z: qz, yaw } }
  return inicial(p, piso, c)
}
/** Cerrar una puerta con el visitante en el paso o junto a la hoja lo dejaría atrapado: se impide si está a menos de 0,8 m del hueco. */
export function puedeCerrar(q: Puerta, x: number, z: number) { return distRect(x, z, q.gap) > RADIO + 0.55 }

// ---------------------------------------------------------------- apuntar (mira central)
export type Caja = [number, number, number, number, number, number] // x0, y0, z0, x1, y1, z1 (y relativa al piso)
export interface Objetivo { id: string; tipo: 'puerta' | 'equipo' | 'rack'; caja: Caja; alcance: number; rackId?: string; abierta?: boolean }
const ancho = (r: R): Caja => [r[0], 0, r[1], r[2], 2.1, r[3]]
/** Objetivos interactivos del piso con las mismas cajas con que se dibujan y seleccionan en 3D. `uh`: alto de una unidad de rack. */
export function objetivos(p: Proyecto, piso: number, c: Colisiones, uh: number): Objetivo[] {
  const alt = altoInterior(p, piso), out: Objetivo[] = []
  c.puertas.forEach(q => out.push({ id: q.id, tipo: 'puerta', caja: ancho(q.gap), alcance: 2.5, abierta: q.abierta }))
  p.dispositivos.filter(d => d.piso === piso && !d.rackId).forEach(d => {
    const ap = /^ap/i.test(d.modeloId), cam = d.id.includes('CAM')
    out.push({ id: d.id, tipo: 'equipo', alcance: 6, caja: ap ? [d.x - 0.225, alt - 0.35, d.z - 0.225, d.x + 0.225, alt - 0.15, d.z + 0.225] : cam ? [d.x - 0.18, alt - 0.41, d.z - 0.18, d.x + 0.18, alt - 0.01, d.z + 0.18] : [d.x - 0.65, 0.0, d.z - 0.31, d.x + 0.65, 1.18, d.z + 0.79] })
  })
  p.racks.filter(r => r.piso === piso).forEach(r => {
    const h = r.uTotal * uh
    out.push({ id: r.id, tipo: 'rack', alcance: 4, caja: [r.x - 0.31, 0, r.z - 0.325, r.x + 0.31, h + 0.1, r.z + 0.325] })
    p.dispositivos.filter(d => d.rackId === r.id).forEach(d => { const u = d.uPos ?? 1, u2 = d.modeloId ? modelo(d.modeloId).u : 1
      out.push({ id: d.id, tipo: 'equipo', rackId: r.id, alcance: 4, caja: [r.x - 0.25, 0.05 + (u - 1) * uh, r.z, r.x + 0.25, 0.05 + (u - 1 + u2) * uh, r.z + 0.34] }) })
  })
  return out
}
/** Distancia (t) de entrada del rayo a la caja, o null. Método de las losas. */
export function rayoCaja(o: [number, number, number], d: [number, number, number], b: Caja): number | null {
  let t0 = 0, t1 = Infinity
  for (let i = 0; i < 3; i++) {
    const lo = b[i], hi = b[i + 3]
    if (Math.abs(d[i]) < 1e-9) { if (o[i] < lo || o[i] > hi) return null; continue }
    let a = (lo - o[i]) / d[i], z = (hi - o[i]) / d[i]; if (a > z) [a, z] = [z, a]
    t0 = Math.max(t0, a); t1 = Math.min(t1, z); if (t0 > t1) return null
  }
  return t0
}
/** Objetivo bajo la mira. Los muros ocultan lo que hay detrás; una puerta cerrada también; una puerta abierta solo cuenta (y solo oculta) a menos de 2,2 m. */
export function apuntar(obj: Objetivo[], c: Colisiones, o: [number, number, number], d: [number, number, number], alturaMuro: number): Objetivo | null {
  let muro = Infinity
  for (const r of c.paredes) { const t = rayoCaja(o, d, [r[0], 0, r[1], r[2], alturaMuro, r[3]]); if (t !== null && t < muro) muro = t }
  let mejor: Objetivo | null = null, mt = Infinity
  for (const q of obj) {
    const t = rayoCaja(o, d, q.caja); if (t === null || t > q.alcance || t >= muro) continue
    if (q.tipo === 'puerta' && q.abierta && t > 2.2) continue
    if (t < mt) { mt = t; mejor = q }
  }
  return mejor
}
