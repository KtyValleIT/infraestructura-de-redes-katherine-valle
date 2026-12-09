import { describe, it, expect } from 'vitest'
import { demoProyecto } from './demo'
import { conEnlacesInfra } from './enlaces'
import { presupuesto, metricasRack } from './calc'
import { capacidadRack, validarColocacion, moverEnRack, instalarModelo, instalarExistente, retirarDeRack, bloquesLibres, ubicacionValida, ocupacionU } from './rack'
import { modelo } from './catalog'
import { useStore } from '../store'

const base = () => conEnlacesInfra(demoProyecto('ok'))
const total = (p: ReturnType<typeof base>) => presupuesto(p).total
const lin = (p: ReturnType<typeof base>, id: string) => { const m = modelo(id); return presupuesto(p).lineas.find(l => l.desc === `${m.fabricante} ${m.modelo}`) }

describe('Rack interactivo (9.2.1)', () => {
  it('capacidad: U ocupadas + libres = total y el mayor bloque coincide con los bloques libres', () => {
    const p = base(), r = p.racks[0], c = capacidadRack(p, r)
    expect(c.uOcupadas + c.uLibres).toBe(r.uTotal)
    expect(c.mayorBloque).toBe(Math.max(...bloquesLibres(p, r).map(b => b.u)))
    expect(c.ocupacion).toBeCloseTo(c.uOcupadas / r.uTotal)
  })
  it('bloquea superposición, desborde y respeta posiciones libres', () => {
    const p = base(), r = p.racks[0], sw = p.dispositivos.find(d => d.id === 'P01-SW01')!
    expect(validarColocacion(p, r, sw.modeloId, sw.uPos!, sw.id).ok).toBe(true) // su propio lugar
    const otro = p.dispositivos.find(d => d.rackId && d.id !== sw.id && d.uPos)!
    expect(validarColocacion(p, r, sw.modeloId, otro.uPos!, sw.id).ok).toBe(false)
    expect(validarColocacion(p, r, sw.modeloId, r.uTotal + 1, sw.id).motivos[0]).toMatch(/Excede|U entera/)
    expect(validarColocacion(p, r, sw.modeloId, 0, sw.id).ok).toBe(false)
  })
  it('mover un equipo: mismo dispositivo, conserva IDs, cables, VLAN/IP y total del presupuesto; recalcula solo el uplink afectado', () => {
    const p = base(), r = p.racks[0], sw = p.dispositivos.find(d => d.id === 'P01-SW01')!
    const libre = bloquesLibres(p, r, sw.id).find(b => b.u >= modelo(sw.modeloId).u)!, destino = libre.desde
    const q = moverEnRack(p, sw.id, destino)
    expect(q).not.toBe(p)
    expect(q.dispositivos).toHaveLength(p.dispositivos.length)
    const s2 = q.dispositivos.find(d => d.id === sw.id)!
    expect(s2.uPos).toBe(destino); expect(s2.ip).toBe(sw.ip); expect(s2.vlan).toBe(sw.vlan); expect(s2.modeloId).toBe(sw.modeloId)
    expect(q.cables.map(c => c.id)).toEqual(p.cables.map(c => c.id))
    expect(total(q)).toBe(total(p))
    const indep = p.cables.find(c => c.origen !== sw.id && c.destino !== sw.id)!
    expect(q.cables.find(c => c.id === indep.id)!.ruta).toEqual(indep.ruta) // cable independiente: intacto
    const upl = p.cables.find(c => c.id.startsWith('UPL-') && (c.origen === sw.id || c.destino === sw.id))
    if (upl) expect(q.cables.find(c => c.id === upl.id)!.ruta).not.toEqual(upl.ruta) // el uplink sí cambia de altura
  })
  it('mover a una posición ocupada o inválida no modifica el proyecto', () => {
    const p = base(), sw = p.dispositivos.find(d => d.id === 'P01-SW01')!, otro = p.dispositivos.find(d => d.rackId && d.id !== sw.id)!
    expect(moverEnRack(p, sw.id, otro.uPos!)).toBe(p)
    expect(moverEnRack(p, sw.id, 999)).toBe(p)
  })
  it('instalar un modelo del catálogo: agrega un dispositivo al estado, suma su precio y NO crea cables', () => {
    const p = base(), r = p.racks[0], u = ubicacionValida(p, r, 'pp-24', 1)!
    const res = instalarModelo(p, r.id, 'pp-24', u)!
    expect(res.p.dispositivos).toHaveLength(p.dispositivos.length + 1)
    expect(res.p.cables).toHaveLength(p.cables.length)
    expect((lin(res.p, 'pp-24')?.cant ?? 0) - (lin(p, 'pp-24')?.cant ?? 0)).toBe(1) // inventario y presupuesto reflejan el equipo
    expect(lin(res.p, 'pp-24')!.unit).toBe(modelo('pp-24').precioCLPNeto)
    expect(total(res.p)).toBeGreaterThan(total(p))
    expect(metricasRack(res.p, r).uOcupadas).toBe(metricasRack(p, r).uOcupadas + modelo('pp-24').u)
    expect(new Set(res.p.dispositivos.map(d => d.id)).size).toBe(res.p.dispositivos.length)
  })
  it('instalar donde no cabe se bloquea y explica', () => {
    const p = base(), r = p.racks[0], ocupado = p.dispositivos.find(d => d.rackId)!.uPos!
    expect(instalarModelo(p, r.id, 'pp-24', ocupado)).toBeNull()
    expect(validarColocacion(p, r, 'pp-24', ocupado).motivos.join()).toMatch(/Ocupado/)
    expect(ocupacionU(p, r).has(ocupado)).toBe(true)
  })
  it('retirar y volver a instalar el mismo equipo no lo duplica ni cambia el total', () => {
    const p = base(), r = p.racks[0], res = instalarModelo(p, r.id, 'pp-24', ubicacionValida(p, r, 'pp-24', 1)!)!
    const ret = retirarDeRack(res.p, res.id)
    expect(ret.dispositivos.find(d => d.id === res.id)!.rackId).toBeUndefined()
    const otra = instalarExistente(ret, res.id, r.id, ubicacionValida(ret, r, 'pp-24', 1)!)
    expect(otra.dispositivos).toHaveLength(res.p.dispositivos.length)
    expect(total(otra)).toBe(total(res.p))
  })
  it('un equipo con cables no se puede retirar del rack', () => {
    const p = base(), sw = p.dispositivos.find(d => d.id === 'P01-SW01')!
    expect(retirarDeRack(p, sw.id)).toBe(p)
  })
  it('store: mover es UNA entrada de deshacer y se revierte', () => {
    useStore.setState({ p: base(), past: [], future: [] })
    const s = useStore.getState(), sw = s.p.dispositivos.find(d => d.id === 'P01-SW01')!, r = s.p.racks[0]
    const u = bloquesLibres(s.p, r, sw.id).find(b => b.u >= modelo(sw.modeloId).u)!.desde
    expect(s.moverU(sw.id, u)).toBe(true)
    expect(useStore.getState().past).toHaveLength(1)
    useStore.getState().undo()
    expect(useStore.getState().p.dispositivos.find(d => d.id === sw.id)!.uPos).toBe(sw.uPos)
  })
})
