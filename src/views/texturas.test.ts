import { describe, it, expect } from 'vitest'
import { layoutTablones, layoutLadrillo, ESCALA_M } from './Texturas'
describe('Texturas procedurales (9.3.1)', () => {
  it('tablones: cada fila cubre exactamente el ancho del lienzo (repite sin costura) y es determinista', () => {
    const a = layoutTablones(7), b = layoutTablones(7)
    expect(a).toEqual(b)
    for (let f = 0; f < 13; f++) { const s = a.filter(x => x.fila === f); expect(s.reduce((t, x) => t + (x.x1 - x.x0), 0)).toBe(512); expect(Math.min(...s.map(x => x.x1 - x.x0))).toBeGreaterThan(60) }
    expect(new Set(a.filter(x => x.fila < 3).map(x => x.x0)).size).toBeGreaterThan(3) // juntas escalonadas, no alineadas
  })
  it('ladrillo: filas alternas con desfase de medio ladrillo', () => {
    const l = layoutLadrillo(); expect(l.filter(x => x.fila === 0).every(x => x.desfase === 0)).toBe(true); expect(l.filter(x => x.fila === 1).every(x => x.desfase === -0.5)).toBe(true)
  })
  it('escalas físicas positivas para todas las texturas', () => { Object.values(ESCALA_M).forEach(v => expect(v).toBeGreaterThan(0)) })
})
