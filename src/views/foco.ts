import type { Proyecto } from '../engine/types'
import { modelo } from '../engine/catalog'
import { cotaPiso, altoInterior } from '../engine/alturas'
const UH = 0.04445
export type V3 = [number, number, number]
export interface Foco { pos: V3; tgt: V3; caja?: [number, number]; dir?: V3 } // caja: semiancho y semialto reales del objeto (m); dir: dirección objetivo→cámara. La cámara calcula la distancia con el FOV y el área visible.
/** Distancia a la que un objeto de semiextensiones `caja` queda completo y centrado con margen, dado el FOV vertical (°), la relación de aspecto y la fracción vertical visible del lienzo (la barra de herramientas tapa parte). */
export function distanciaEncuadre(caja: [number, number], fovDeg: number, aspect: number, frac: number, margen = 1.35, minima = 0.45) {
  const tv = Math.tan((fovDeg * Math.PI) / 360), th = tv * aspect
  return Math.max(minima, margen * Math.max(caja[1] / (tv * Math.max(0.25, frac)), caja[0] / th))
}
const encuadre = (tgt: V3, caja: [number, number], dir: V3): Foco => { const n = Math.hypot(...dir), d = distanciaEncuadre(caja, 40, 1.6, 0.7); return { tgt, caja, dir, pos: [tgt[0] + dir[0] / n * d, tgt[1] + dir[1] / n * d, tgt[2] + dir[2] / n * d] } }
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
  if (rack) { const h = rack.uTotal * UH, y = yPiso(p, rack.piso, ex) + 0.05 + h / 2; return encuadre([rack.x, y, rack.z + 0.3], [0.42, h / 2 + 0.05], [0.12, 0.06, 1]) }
  const d = p.dispositivos.find(x => x.id === id)
  if (d?.rackId) {
    const r = p.racks.find(x => x.id === d.rackId)!, u = d.modeloId ? modelo(d.modeloId).u : 1, h = u * UH, y = yPiso(p, r.piso, ex) + 0.05 + ((d.uPos ?? 1) - 1) * UH + h / 2
    return encuadre([r.x, y, r.z + 0.325], [0.33, Math.max(h / 2, 0.03)], [0.16, 0.09, 1])
  }
  if (d && (d.id.includes('CAM') || (d.modeloId && modelo(d.modeloId).categoria === 'ap'))) { // AP y cámaras van en el cielo: primer plano desde abajo y de lado, centrado en el objeto
    const y = yPiso(p, d.piso, ex) + altoInterior(p, d.piso) + (d.id.includes('CAM') ? -0.118 : -0.222)
    return encuadre([d.x, y, d.z], [0.22, 0.16], [0.6, -0.5, 0.8]) }
  if (d) { const y = yPiso(p, d.piso, ex) + 0.55; return encuadre([d.x, y, d.z], [0.6, 0.55], [0.55, 0.5, 0.9]) }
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
