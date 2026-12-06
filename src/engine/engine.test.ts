import { describe, it, expect } from 'vitest'
import { largoPermanente, largoCanal, metricasRack, presupuesto, BTU_POR_W } from './calc'
import { validar } from './validate'
import { demoProyecto, ruta } from './demo'
import type { Cable, Proyecto } from './types'

const cable = (perm: number, patch = 0): Cable => ({ id: 'T', medio: 'cat6', origen: 'a', destino: 'b', ruta: [[0, 0, 0], [perm, 0, 0]], reservaM: 0, patchM: patch })
const vacio = (cs: Cable[]): Proyecto => ({ ...demoProyecto('ok'), cables: cs, dispositivos: [], racks: [], upsId: undefined })
const estado = (p: Proyecto, cod: string) => validar(p).find(h => h.codigo === cod)!.estado

describe('límites de cobre', () => {
  it.each([[89, 'cumple'], [90, 'cumple'], [91, 'no_cumple']])('permanente %i m → %s', (m, e) => expect(estado(vacio([cable(m)]), 'L-PERM-T')).toBe(e))
  it.each([[100, 'cumple'], [101, 'no_cumple']])('canal %i m → %s', (m, e) => expect(estado(vacio([cable(m - 0)]), 'L-CANAL-T')).toBe(e))
  it('evalúa permanente y canal por separado', () => {
    const p = vacio([cable(88, 15)]) // permanente 88 ok, canal 103 no
    expect(estado(p, 'L-PERM-T')).toBe('cumple'); expect(estado(p, 'L-CANAL-T')).toBe('no_cumple')
  })
  it('incluye tramos verticales y reserva', () => {
    const c: Cable = { ...cable(0), ruta: [[0, 0, 0], [3, 0, 0], [3, 4, 0]], reservaM: 2, patchM: 5 }
    expect(largoPermanente(c)).toBe(9); expect(largoCanal(c)).toBe(14)
  })
})
describe('demo', () => {
  it('escenario ok sin incumplimientos críticos', () => expect(validar(demoProyecto('ok')).filter(h => h.critico && h.estado === 'no_cumple')).toEqual([]))
  it('escenario fallas: 96/104 m', () => {
    const c = demoProyecto('fallas').cables.find(c => c.id === 'CBL-P01-024')!
    expect(largoPermanente(c)).toBeCloseTo(96, 5); expect(largoCanal(c)).toBeCloseTo(104, 5)
    expect(estado(demoProyecto('fallas'), 'L-PERM-CBL-P01-024')).toBe('no_cumple')
  })
  it('PoE y UPS y ID duplicado detectados en fallas', () => {
    const p = demoProyecto('fallas')
    expect(estado(p, 'ID-UNIQ')).toBe('no_cumple'); expect(estado(p, 'IP-UNIQ')).toBe('no_cumple')
  })
  it('fallas: PoE, UPS y rack incumplen', () => {
    const p = demoProyecto('fallas')
    expect(estado(p, 'POE-P01-SW01')).toBe('no_cumple'); expect(estado(p, 'UPS-CAP')).toBe('no_cumple'); expect(estado(p, 'R-U-RACK-01')).toBe('no_cumple')
  })
  it('optimizar recorrido corrige 96 m', () => {
    const p = demoProyecto('fallas'); const c = p.cables.find(c => c.id === 'CBL-P01-024')!
    const a = p.dispositivos.find(d => d.id === c.origen)!, b = p.dispositivos.find(d => d.id === c.destino)!
    expect(largoPermanente({ ...c, ruta: ruta(a, b) })).toBeLessThanOrEqual(90)
  })
  it('subred insuficiente se detecta (/28 con 14 hosts)', () => {
    const p = demoProyecto('ok'); p.dispositivos.filter(d => d.vlan === 10).forEach(d => (d.prefijo = 28))
    expect(estado(p, 'NET-VLAN10')).toBe('no_cumple')
  })
  it('no duplica PoE en consumo y térmica', () => {
    const p = demoProyecto('ok'); const m = metricasRack(p, p.racks[0])
    expect(m.consumoW).toBe(m.propioW + m.poeW); expect(m.btuh).toBeCloseTo(m.propioW * BTU_POR_W)
  })
  it('presupuesto con IVA 19 %', () => { const b = presupuesto(demoProyecto('ok')); expect(b.total).toBe(b.neto + Math.round(b.neto * 0.19)) })
})
