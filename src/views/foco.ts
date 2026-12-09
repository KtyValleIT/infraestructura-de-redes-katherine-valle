import type { Proyecto } from '../engine/types'
import { modelo } from '../engine/catalog'
import { cotaPiso, altoInterior } from '../engine/alturas'
const UH = 0.04445
export type V3 = [number, number, number]
export interface Foco { pos: V3; tgt: V3 }
export const yPiso = (p: Proyecto, n: number, ex: number) => cotaPiso(p, n) + (n - 1) * ex * 4 // cota real del piso + separación de la vista explosionada
/** Posición mundial del elemento y cámara sugerida según su escala (rack/equipo = cerca; cable/final = piso). */
/** Posición local del puerto n (1..N) en la cara frontal del equipo de rack. Debe coincidir con el dibujo de Equipo en Scene3D. */
export function posPuertoLocal(puertos: number, u: number, n: number) {
  const hh = u * UH - 0.004, i = n - 1, row = i % 2, col = Math.floor(i / 2)
  return { x: -0.25 + col * (0.5 / Math.max(1, puertos / 2)), y: row ? -hh * 0.18 : hh * 0.12, hh }
}
export const idPuerto = (id: string) => { const m = id.match(/^(.*)-p(\d+)$/); return m ? { dev: m[1], n: +m[2] } : null }
export function focoPara(p: Proyecto, id: string, ex: number, dist = 1.1): Foco | null {
  const pt = idPuerto(id)
  if (pt) {
    const d = p.dispositivos.find(x => x.id === pt.dev), r = d?.rackId ? p.racks.find(x => x.id === d.rackId) : undefined
    if (d && r && d.modeloId) { const m = modelo(d.modeloId), q = posPuertoLocal(m.puertos, m.u, pt.n), hh = q.hh
      const y = yPiso(p, r.piso, ex) + 0.05 + ((d.uPos ?? 1) - 1) * UH + hh / 2 + q.y, x = r.x + q.x, z = r.z + 0.326
      return { tgt: [x, y, z], pos: [x + 0.02, y + 0.02, z + Math.min(dist, 0.55)] } }
  }
  const rack = p.racks.find(r => r.id === id)
  if (rack) { const y = yPiso(p, rack.piso, ex) + Math.min(rack.uTotal * UH * 0.5, 0.9); return { tgt: [rack.x, y, rack.z], pos: [rack.x + 0.3, y + 0.15, rack.z + 2.4] } }
  const d = p.dispositivos.find(x => x.id === id)
  if (d?.rackId) {
    const r = p.racks.find(x => x.id === d.rackId)!, y = yPiso(p, r.piso, ex) + 0.05 + ((d.uPos ?? 1) - 0.5) * UH
    return { tgt: [r.x, y, r.z + 0.325], pos: [r.x + dist * 0.12, y + dist * 0.07, r.z + 0.325 + dist] }
  }
  if (d && (d.id.includes('CAM') || (d.modeloId && modelo(d.modeloId).categoria === 'ap'))) { // AP y cámaras van en el cielo: primer plano desde abajo y de lado, centrado en el objeto
    const y = yPiso(p, d.piso, ex) + altoInterior(p, d.piso) + (d.id.includes('CAM') ? -0.1 : 0.15) * 1.3
    return { tgt: [d.x, y, d.z], pos: [d.x + 0.9, y - 0.75, d.z + 1.15] } }
  if (d) { const y = yPiso(p, d.piso, ex) + 1; return { tgt: [d.x, y, d.z], pos: [d.x + 5, y + 4, d.z + 6] } }
  const c = p.cables.find(x => x.id === id)
  if (c) {
    const o = p.dispositivos.find(x => x.id === c.origen)!, m = c.ruta[Math.floor(c.ruta.length / 2)], y = yPiso(p, o.piso, ex) + 2
    return { tgt: [m[0], y, m[2]], pos: [m[0] + 7, y + 6, m[2] + 8] }
  }
  return null
}
/** ¿Se está inspeccionando un rack, un equipo de rack o un puerto? (nivel de zoom Rack/Puerto o selección de ese tipo). Solo para ocultar visuales de cobertura WiFi sin tocar la capa ni los cálculos. */
export function inspeccionaRack(p: Proyecto, sel: string | null, nivel: number): boolean {
  if (nivel >= 4) return true
  if (!sel) return false
  if (/-p\d+$/.test(sel)) return true
  return p.racks.some(r => r.id === sel) || !!p.dispositivos.find(d => d.id === sel)?.rackId
}
