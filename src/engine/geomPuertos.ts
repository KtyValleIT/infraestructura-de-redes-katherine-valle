/** Geometría del frente de un equipo de rack (única fuente: puertos, LEDs, resaltado, patch cords y mediciones). Unidades: metros. */
export const UH_RACK = 0.04445
export interface Disp { x0: number; dx: number }
export const dispPuertos = (cat: string, total: number, sfp = 0): Disp => cat === 'router' || cat === 'firewall' ? { x0: -0.25, dx: 0.05 } : { x0: -0.25, dx: (cat === 'switch' && sfp ? 0.4 : 0.5) / Math.max(1, Math.ceil(total / 2)) }
export const posPuerto = (d: Disp, i: number, hh: number): [number, number] => [d.x0 + Math.floor(i / 2) * d.dx, i % 2 ? -hh * 0.18 : hh * 0.12]
/** Posición local al rack (x lateral, y desde la base, z frente) del puerto n (1..N) de un equipo con U, puertos y SFP dados. */
export function puertoLocal(m: { categoria: string; puertos: number; sfp?: number; u: number }, uPos: number, n: number): [number, number, number] {
  const hh = m.u * UH_RACK - 0.004, [x, y] = posPuerto(dispPuertos(m.categoria, m.puertos, m.sfp ?? 0), n - 1, hh)
  return [x, 0.05 + (uPos - 1) * UH_RACK + hh / 2 + y, 0.1 + 0.232]
}
