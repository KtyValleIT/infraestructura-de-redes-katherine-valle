import { describe, it, expect } from 'vitest'
import { moverRack, etiquetas, textoQR } from './edicion'
import { planBase, programar, rutaCritica } from './plan'
import { demoProyecto } from './demo'
import { largoPermanente } from './calc'
import { validar } from './validate'
describe('mover rack', () => {
  const p = demoProyecto('fallas')
  it('reubicar el rack acerca el cable largo y corrige el incumplimiento', () => {
    const q = moverRack(p, 'RACK-01', 20, 11)
    expect(q.racks[0].x).toBe(20); expect(q.dispositivos.filter(d => d.rackId).every(d => d.x === 20 && d.z === 11)).toBe(true)
    const antes = largoPermanente(p.cables.find(c => c.id === 'CBL-P01-024')!), despues = largoPermanente(q.cables.find(c => c.id === 'CBL-P01-024')!)
    expect(despues).toBeLessThan(antes); expect(validar(q).find(h => h.codigo === 'L-PERM-CBL-P01-024')!.estado).toBe('cumple')
  })
  it('no muta el proyecto original', () => { moverRack(p, 'RACK-01', 10, 10); expect(p.racks[0].x).toBe(2) })
})
describe('etiquetas y QR', () => {
  it('IDs únicos y texto QR con identificador', () => {
    const p = demoProyecto('ok'), e = etiquetas(p); expect(new Set(e.map(x => x.id)).size).toBe(e.length)
    expect(textoQR(p, 'RACK-01')).toContain('RACK-01')
  })
})
describe('plan', () => {
  const ts = planBase(demoProyecto('ok'))
  it('programa respetando dependencias', () => { const r = programar(ts)!; ts.forEach(t => t.deps.forEach(d => expect(r[t.id].ini).toBeGreaterThanOrEqual(r[d].fin))) })
  it('detecta ciclos', () => expect(programar([{ ...ts[0], deps: ['T2'] }, ts[1]])).toBeNull())
  it('ruta crítica termina en el hito final', () => { const r = programar(ts)!; expect(rutaCritica(ts, r).has('H2')).toBe(true) })
})
