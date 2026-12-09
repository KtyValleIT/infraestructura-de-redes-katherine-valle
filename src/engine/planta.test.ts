import { describe, it, expect } from 'vitest'
import { demoProyecto } from './demo'
import { huellaDe, plantaDe, plantaTipo, agregarMuro, agregarAbertura, agregarAmbiente, quitarPlanta, renombrarAmbiente, areaAmbiente, murosCruzados, muroCerca, esPlanta } from './planta'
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
    const pl = plantaTipo(1); expect(areaAmbiente(pl, pl.ambientes[0])).toBeCloseTo(25 * 14 - 4.5 * 4.5 - 4.5 * 2.6 - 10 * 2.6, 5)
  })
  it('cuenta muros cruzados sin cambiar el largo del cable', () => {
    const c = p.cables.find(x => x.origen === 'P01-PC5')!; expect(murosCruzados(p, c)).toBeGreaterThan(0)
    const q = quitarPlanta(quitarPlanta(p, 'P1-M5'), 'P1-M6'); expect(murosCruzados(q, c)).toBe(0); expect(q.cables).toEqual(p.cables)
  })
  it('editar planta no rompe el borrado de equipos', () => { const { p: q } = agregarMuro(p, 1, 10, 6, 16, 6); expect(quitarElemento(q, 'P01-PC1').dispositivos.length).toBe(p.dispositivos.length - 1) })
})
import { redimensionar, ajustarAlContenido, proyectoBlanco } from './lienzo'
import { largoPermanente } from './calc'
import { agregarFinal } from './edicion'
import { validar, resumen } from './validate'
describe('lienzo', () => {
  const p = demoProyecto('ok')
  it('sin huella usa 25 × 14; rechaza lienzos que no contienen el contenido', () => {
    expect(huellaDe(p)).toEqual({ w: 25, d: 14 }); const r = redimensionar(p, 10, 6); expect(r.error).toMatch(/no cabe/); expect(r.p).toBe(p)
    expect(redimensionar(p, 2, 8).error).toMatch(/mínimo/)
  })
  it('ampliar (tipo editor de imágenes): el contenido conserva tamaño y queda centrado; cables intactos', () => {
    const { p: q, error } = redimensionar(p, 30, 20); expect(error).toBeUndefined(); expect(huellaDe(q)).toEqual({ w: 30, d: 20 })
    const pl = plantaDe(q, 1), ext = pl.muros.filter(m => m.tipo === 'exterior'); expect(Math.max(...ext.map(m => m.x2)) - Math.min(...ext.map(m => m.x1))).toBe(25)
    expect(Math.min(...ext.map(m => m.x1))).toBe(2.5); expect(Math.min(...ext.map(m => m.z1))).toBe(3)
    expect(q.dispositivos[0].x).toBe(p.dispositivos[0].x + 2.5); expect(pl.ambientes[0].w).toBe(25)
    expect(largoPermanente(q.cables[0])).toBeCloseTo(largoPermanente(p.cables[0]), 9)
    const e = redimensionar(p, 30, 20, 'esquina').p; expect(e.dispositivos[0].x).toBe(p.dispositivos[0].x)
  })
  it('ampliar y volver a reducir deja el proyecto como estaba', () => {
    const q = redimensionar(redimensionar(p, 30, 20).p, 25, 14).p; expect(q.dispositivos).toEqual(p.dispositivos); expect(plantaDe(q, 1).muros).toEqual(plantaDe(p, 1).muros)
  })
  it('proyecto en blanco de 17,5 m²: rack de arranque, solo el uplink router-switch, valida y acepta equipos', () => {
    const b = proyectoBlanco(5, 3.5); expect(huellaDe(b)).toEqual({ w: 5, d: 3.5 }); expect(plantaDe(b, 1).muros.length).toBe(4)
    expect(() => resumen(validar(b))).not.toThrow(); expect(b.cables.map(c => c.id)).toEqual(['UPL-P01-SW01-P01-RT01'])
    const { p: c, id } = agregarFinal(b, 'pc', 1, 3, 3); expect(c.cables.some(k => k.id === `CBL-${id}`)).toBe(true)
    expect(agregarFinal(b, 'pc', 1, 40, 40).p.dispositivos.at(-1)!.x).toBe(4.5)
  })
  it('lienzo ampliado deja espacio fuera del edificio y ajustar al contenido lo recorta', () => {
    const g = redimensionar(proyectoBlanco(5, 3.5), 12, 9).p; expect(plantaDe(g, 1).muros[0].x1).toBe(3.5)
    const { p: h } = agregarFinal(g, 'pc', 1, 11, 8); expect(huellaDe(h)).toEqual({ w: 12, d: 9 })
    const a = ajustarAlContenido(g).p; expect(huellaDe(a)).toEqual({ w: 5, d: 3.5 }); expect(plantaDe(a, 1).muros[0].x1).toBe(0)
  })
})
