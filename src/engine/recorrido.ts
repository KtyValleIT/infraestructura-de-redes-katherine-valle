import type { Cable, Proyecto } from './types'
import { ruta } from './demo'
import { huellaDe } from './planta'

/** Puntos intermedios (x, z) del tramo horizontal de un cable. La ruta se reconstruye siempre ortogonal (X y luego Z a la altura de bandeja del piso de origen),
 *  y es la MISMA que se dibuja y se mide: no existe una línea visual aparte. Solo se recalcula el cable indicado. */
export const MAX_VIAS = 6
export function fijarVias(p: Proyecto, cableId: string, via: [number, number][]): { p: Proyecto; error?: string } {
  const c = p.cables.find(x => x.id === cableId); if (!c) return { p, error: 'El cable no existe.' }
  const a = p.dispositivos.find(d => d.id === c.origen), b = p.dispositivos.find(d => d.id === c.destino)
  if (!a || !b) return { p, error: 'El cable tiene un extremo inexistente: no se puede calcular el recorrido.' }
  if (via.length > MAX_VIAS) return { p, error: `Máximo ${MAX_VIAS} puntos intermedios por cable.` }
  const { w, d } = huellaDe(p), v: [number, number][] = []
  for (const [x, z] of via) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return { p, error: 'Las coordenadas del punto intermedio deben ser números.' }
    if (x < 0 || z < 0 || x > w || z > d) return { p, error: `El punto (${x}, ${z}) queda fuera del lienzo de ${w} × ${d} m.` }
    v.push([Math.round(x * 100) / 100, Math.round(z * 100) / 100])
  }
  const n: Cable = { ...c, via: v.length ? v : undefined, ruta: ruta(a, b, p, v) }
  return { p: { ...p, cables: p.cables.map(x => (x.id === cableId ? n : x)) } }
}
/** Punto intermedio sugerido: desvío de 1,5 m FUERA del rectángulo que forman origen y destino (un punto dentro de ese rectángulo no alargaría el recorrido ortogonal). */
export function sugerirVia(p: Proyecto, c: Cable): [number, number] {
  const a = p.dispositivos.find(d => d.id === c.origen)!, b = p.dispositivos.find(d => d.id === c.destino)!, { w, d } = huellaDe(p)
  const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, k = (v: number, m: number) => Math.round(Math.min(m - 0.5, Math.max(0.5, v)) * 2) / 2
  return Math.abs(b.x - a.x) >= Math.abs(b.z - a.z) ? [k(mx, w), k(mz < d / 2 ? Math.max(a.z, b.z) + 1.5 : Math.min(a.z, b.z) - 1.5, d)] : [k(mx < w / 2 ? Math.max(a.x, b.x) + 1.5 : Math.min(a.x, b.x) - 1.5, w), k(mz, d)]
}
