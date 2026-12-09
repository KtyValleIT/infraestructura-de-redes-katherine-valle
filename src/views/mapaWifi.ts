import type { MapaWifi, Nivel, Params } from '../engine/wifi'
import { nivelDe } from '../engine/wifi'
/** Colores por nivel (convención gráfica del programa, no una norma). RGBA 0-255. */
export const COLOR_NIVEL: Record<Nivel, [number, number, number, number]> = { fuerte: [22, 163, 74, 150], aceptable: [132, 204, 22, 135], debil: [250, 204, 21, 130], sin: [220, 38, 38, 55] }
export const cssNivel = (n: Nivel) => { const c = COLOR_NIVEL[n]; return `rgb(${c[0]},${c[1]},${c[2]})` }
/** Imagen del mapa de intensidad (1 px por celda); se escala suavizada en 2D y se usa como textura del piso en 3D. */
export function mapaCanvas(m: MapaWifi, u: Params['umbrales'], op = 1): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = m.nx; c.height = m.nz; const g = c.getContext('2d')!, im = g.createImageData(m.nx, m.nz)
  for (let k = 0; k < m.rssi.length; k++) { const col = COLOR_NIVEL[nivelDe(m.rssi[k], u)]; im.data.set([col[0], col[1], col[2], Math.min(255, col[3] * Math.min(1.4, op))], k * 4) }
  g.putImageData(im, 0, 0); return c
}
