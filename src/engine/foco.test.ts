import { describe, it, expect } from 'vitest'
import { focoPara, yPiso } from '../views/foco'
import { demoProyecto } from './demo'
const p = demoProyecto('fallas')
describe('cámara de foco', () => {
  it('rack: apunta al centro del rack y la cámara queda frente a él', () => {
    const f = focoPara(p, 'RACK-01', 0)!; expect(f.tgt[0]).toBe(2); expect(f.pos[2]).toBeGreaterThan(f.tgt[2])
  })
  it('equipo en rack: más cerca que el rack completo', () => {
    const d = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
    const r = focoPara(p, 'RACK-01', 0)!, s = focoPara(p, 'P02-SW01', 0)!
    expect(d(s.pos, s.tgt)).toBeLessThan(d(r.pos, r.tgt))
  })
  it('cable del piso 2 respeta la altura y la vista explosionada', () => {
    const a = focoPara(p, 'CBL-P01-024', 0)!, b = focoPara(p, 'CBL-P01-024', 1)!
    expect(b.tgt[1] - a.tgt[1]).toBeCloseTo(yPiso(p, 2, 1) - yPiso(p, 2, 0), 5)
  })
  it('id inexistente → null (no inventa posición)', () => expect(focoPara(p, 'NO-EXISTE', 0)).toBeNull())
})
