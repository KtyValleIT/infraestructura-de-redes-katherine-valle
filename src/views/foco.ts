import type { Proyecto } from '../engine/types'
import { modelo } from '../engine/catalog'
const H = 3, UH = 0.04445
export type V3 = [number, number, number]
export interface Foco { pos: V3; tgt: V3 }
export const yPiso = (n: number, ex: number) => (n - 1) * (H + ex * 4)
/** Posición mundial del elemento y cámara sugerida según su escala (rack/equipo = cerca; cable/final = piso). */
export function focoPara(p: Proyecto, id: string, ex: number): Foco | null {
  const rack = p.racks.find(r => r.id === id)
  if (rack) { const y = yPiso(rack.piso, ex) + rack.uTotal * UH * 0.5; return { tgt: [rack.x, y, rack.z], pos: [rack.x + 0.6, y + 0.3, rack.z + 2.2] } }
  const d = p.dispositivos.find(x => x.id === id)
  if (d?.rackId) {
    const r = p.racks.find(x => x.id === d.rackId)!, y = yPiso(r.piso, ex) + 0.05 + ((d.uPos ?? 1) - 0.5) * UH
    return { tgt: [r.x, y, r.z + 0.3], pos: [r.x + 0.15, y + 0.08, r.z + 1.1] }
  }
  if (d) { const y = yPiso(d.piso, ex) + 1; return { tgt: [d.x, y, d.z], pos: [d.x + 5, y + 4, d.z + 6] } }
  const c = p.cables.find(x => x.id === id)
  if (c) {
    const o = p.dispositivos.find(x => x.id === c.origen)!, m = c.ruta[Math.floor(c.ruta.length / 2)], y = yPiso(o.piso, ex) + 2
    return { tgt: [m[0], y, m[2]], pos: [m[0] + 7, y + 6, m[2] + 8] }
  }
  return null
}
