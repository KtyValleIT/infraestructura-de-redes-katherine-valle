import type { Cable, Proyecto } from './types'
import { cotaPiso } from './alturas'
/** Solo vista: qué parte del recorrido de un cable cae en un piso (por la altura de cada punto y las alturas REALES de los pisos). No altera rutas, longitudes ni presupuesto. */
export function pisoDeAltura(y: number, p?: Proyecto) {
  const q = p ?? ({} as Proyecto); let k = 1
  while (k < 60 && y >= cotaPiso(q, k + 1) - 1e-6) k++
  return k
}
/** Puntos del cable que están en ese piso, o null si el cable no tiene un tramo visible en planta allí (p. ej. solo la bajada vertical). */
export function tramoEnPiso(c: Cable, piso: number, p?: Proyecto): [number, number, number][] | null {
  const pts = c.ruta.filter(q => pisoDeAltura(q[1], p) === piso)
  return pts.length >= 2 && pts.some((q, i) => i > 0 && Math.hypot(q[0] - pts[i - 1][0], q[2] - pts[i - 1][2]) > 0.05) ? pts : null
}
/** Distancia mínima (m) de un punto del plano al tramo. */
export function distanciaTramo(pts: [number, number, number][], x: number, z: number) {
  let m = Infinity
  for (let i = 1; i < pts.length; i++) { const [ax, , az] = pts[i - 1], [bx, , bz] = pts[i], dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz, t = l ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l)) : 0; m = Math.min(m, Math.hypot(x - (ax + t * dx), z - (az + t * dz))) }
  return m
}
