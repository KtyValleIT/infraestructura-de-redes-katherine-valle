import { describe, it, expect } from 'vitest'
import { demoProyecto } from './demo'
import { plantaDe, plantaTipo, agregarMuro, agregarAbertura, agregarAmbiente, quitarPlanta, renombrarAmbiente, areaAmbiente, murosCruzados, muroCerca, esPlanta } from './planta'
import { quitarElemento } from './edicion'
describe('planta', () => {
  const p = demoProyecto('ok')
  it('sin edición usa la planta tipo; no muta el proyecto', () => {
    expect(p.plantas).toBeUndefined(); expect(plantaDe(p, 1).muros.length).toBe(9); expect(plantaDe(p, 2).muros.length).toBe(4)
    const { p: q } = agregarMuro(p, 1, 10, 6, 14, 6.2); expect(p.plantas).toBeUndefined(); expect(q.plantas!.length).toBe(2)
  })
  it('muro: se fuerza a horizontal/vertical, se ajusta a 0,5 m y se rechaza si es muy corto', () => {
    const { p: q, id } = agregarMuro(p, 1, 10.2, 6.1, 14.4, 6.9); const m = plantaDe(q, 1).muros.find(x => x.id === id)!
    expect([m.x1, m.z1, m.x2, m.z2]).toEqual([10, 6, 14.5, 6])
    expect(agregarMuro(p, 1, 3, 3, 3.2, 3.1).id).toBe('')
  })
  it('puerta/ventana: se ubica en el muro cercano, no se solapa, no cae al vacío', () => {
    const { p: q, id } = agregarMuro(p, 1, 10, 6, 16, 6)
    const r = agregarAbertura(q, 1, 12, 6.1, 'puerta'); expect(r.id).not.toBe(''); const a = plantaDe(r.p, 1).aberturas.find(x => x.id === r.id)!; expect(a.muroId).toBe(id); expect(a.pos).toBe(1.5)
    expect(agregarAbertura(r.p, 1, 12.2, 6, 'ventana').id).toBe('')
    expect(agregarAbertura(q, 1, 20, 10, 'puerta').id).toBe('')
    expect(muroCerca(plantaDe(q, 1), 12, 6.3)?.muro.id).toBe(id)
  })
  it('quitar muro borra sus aberturas; quitar ambiente; renombrar', () => {
    const base = plantaDe(p, 1), muro = base.muros.find(m => m.id === 'P1-M9')!
    const q = quitarPlanta(p, muro.id); expect(plantaDe(q, 1).muros.some(m => m.id === muro.id)).toBe(false); expect(plantaDe(q, 1).aberturas.some(a => a.muroId === muro.id)).toBe(false)
    const { p: r, id } = agregarAmbiente(p, 1, 10, 8, 14, 11); expect(plantaDe(r, 1).ambientes.find(a => a.id === id)!.w).toBe(4)
    expect(plantaDe(renombrarAmbiente(r, id, 'Bodega'), 1).ambientes.find(a => a.id === id)!.nombre).toBe('Bodega')
    expect(plantaDe(quitarPlanta(r, id), 1).ambientes.some(a => a.id === id)).toBe(false); expect(esPlanta(p, 'P1-M9')).toBe(true); expect(esPlanta(p, 'zzz')).toBe(false)
  })
  it('área del área de trabajo descuenta las salas', () => {
    const pl = plantaTipo(1); expect(areaAmbiente(pl, pl.ambientes[0])).toBeCloseTo(24 * 14 - 4.5 * 4.5 - 4.5 * 2.6 - 9 * 2.6, 5)
  })
  it('cuenta muros cruzados sin cambiar el largo del cable', () => {
    const c = p.cables.find(x => x.origen === 'P01-PC5')!; expect(murosCruzados(p, c)).toBeGreaterThan(0)
    const q = quitarPlanta(quitarPlanta(p, 'P1-M5'), 'P1-M6'); expect(murosCruzados(q, c)).toBe(0); expect(q.cables).toEqual(p.cables)
  })
  it('editar planta no rompe el borrado de equipos', () => { const { p: q } = agregarMuro(p, 1, 10, 6, 16, 6); expect(quitarElemento(q, 'P01-PC1').dispositivos.length).toBe(p.dispositivos.length - 1) })
})
