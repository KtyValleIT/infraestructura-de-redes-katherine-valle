/** Envolvente 3D de cobertura de un AP, derivada del modelo de propagación existente (`rssi`): solo lee, no cambia ningún cálculo.
 *  Para cada dirección horizontal se avanza desde el AP hasta que la señal estimada (receptor a 1 m, con atenuación de muros, puertas y ventanas) cae bajo el umbral.
 *  El alcance HORIZONTAL es el del modelo; la altura de la cúpula es solo una forma referencial (no es una isosuperficie física). */
import type { Dispositivo, Proyecto } from './types'
import { huellaDe } from './planta'
import { rssi, type Banda, type Params } from './wifi'

export const RAYOS = 72, PASO = 0.25, MAX_R = 40
export interface VolumenAP { id: string; banda: Banda; aceptable: number[]; fuerte: number[] }
const cache = new WeakMap<Proyecto, Map<string, VolumenAP>>()
/** El volumen se recorta a la huella del edificio, igual que el mapa del piso (la cobertura exterior no se estima). */
const alcance = (p: Proyecto, ap: Dispositivo, prm: Params, b: Banda, umbral: number): number[] => Array.from({ length: RAYOS }, (_, k) => {
  const t = (2 * Math.PI * k) / RAYOS, cx = Math.cos(t), cz = Math.sin(t); let r = 0; const { w, d: D } = huellaDe(p)
  for (let d = PASO; d <= MAX_R; d += PASO) { const x = ap.x + cx * d, z = ap.z + cz * d; if (x < 0 || z < 0 || x > w || z > D) break; if (rssi(p, ap, x, z, prm, b).dbm < umbral) break; r = d }
  return r })
export function volumenAP(p: Proyecto, ap: Dispositivo, prm: Params, b: Banda): VolumenAP {
  let m = cache.get(p); if (!m) cache.set(p, (m = new Map()))
  const key = `${ap.id}|${b}|${ap.x}|${ap.z}|${prm.umbrales.fuerte}|${prm.umbrales.aceptable}`, hit = m.get(key); if (hit) return hit
  const v = { id: ap.id, banda: b, aceptable: alcance(p, ap, prm, b, prm.umbrales.aceptable), fuerte: alcance(p, ap, prm, b, prm.umbrales.fuerte) }; m.set(key, v); return v
}
export const alcanceMedio = (r: number[]) => r.reduce((s, x) => s + x, 0) / r.length
