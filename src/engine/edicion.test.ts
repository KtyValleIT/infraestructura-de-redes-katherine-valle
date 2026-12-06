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
import { agregarFinal, moverFinal, agregarRack, quitarElemento, eliminable } from './edicion'
describe('edición de planos', () => {
  const p = demoProyecto('ok')
  it('agrega un AP: ID único, IP única, cable al switch y validación sin duplicados', () => {
    const { p: q, id } = agregarFinal(p, 'ap', 1, 5, 5)
    expect(q.dispositivos.length).toBe(p.dispositivos.length + 1); expect(q.cables.some(c => c.id === `CBL-${id}`)).toBe(true)
    const ips = q.dispositivos.map(d => d.ip).filter(Boolean); expect(new Set(ips).size).toBe(ips.length)
    expect(validar(q).filter(h => h.codigo.startsWith('ID-UNIQ') || h.codigo.startsWith('IP-UNIQ')).every(h => h.estado !== 'no_cumple')).toBe(true)
    expect(agregarFinal(q, 'ap', 1, 6, 6).id).not.toBe(id)
  })
  it('mover un equipo final recalcula la ruta del cable', () => {
    const c0 = p.cables.find(c => c.origen === 'P01-PC1')!, q = moverFinal(p, 'P01-PC1', 12, 9)
    expect(largoPermanente(q.cables.find(c => c.id === c0.id)!)).not.toBe(largoPermanente(c0))
  })
  it('quitar equipo borra sus cables; el último rack no se puede quitar; rack nuevo sí', () => {
    const q = quitarElemento(p, 'P01-PC1'); expect(q.dispositivos.some(d => d.id === 'P01-PC1')).toBe(false); expect(q.cables.some(c => c.origen === 'P01-PC1')).toBe(false)
    expect(eliminable(p, 'RACK-01')).toBe(false); expect(quitarElemento(p, 'RACK-01')).toBe(p)
    const { p: r, id } = agregarRack(p, 1, 20, 10); expect(r.racks.length).toBe(2); expect(eliminable(r, id)).toBe(true)
    expect(quitarElemento(r, id).racks.length).toBe(1)
  })
  it('equipos dentro de un rack no son eliminables desde el plano', () => { expect(eliminable(p, 'P01-SW01')).toBe(false) })
})
