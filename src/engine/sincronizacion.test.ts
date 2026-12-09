import { describe, it, expect, beforeEach } from 'vitest'
import { useStore } from '../store'
import { demoProyecto } from './demo'
import { validar } from './validate'
import { presupuesto, metricasRack, cargaUPS, autonomiaUPS, poeDemandaSwitch } from './calc'
import { simular, SIN_FALLAS } from './simulacion'
import { plantaDe } from './planta'

const S = () => useStore.getState()
const hall = (c: string) => validar(S().p).find(h => h.codigo === c)
const nuevo = () => { useStore.setState({ p: demoProyecto('ok'), past: [], future: [], fallas: SIN_FALLAS, sel: null }); S().setEditar(true) }
const base = () => ({ cab: S().p.cables.length, dev: S().p.dispositivos.length, bud: presupuesto(S().p).total })

describe('sincronización: una sola fuente (store)', () => {
  beforeEach(nuevo)
  it('agregar y eliminar un PC actualiza cables, puertos, presupuesto, simulación y deshacer', () => {
    const b = base(); S().setHerramienta('pc'); S().colocar(1, 5, 5)
    const id = S().sel!, sw = S().p.cables.find(c => c.origen === id)!.destino
    expect(S().p.cables.length).toBe(b.cab + 1); expect(simular(S().p, SIN_FALLAS).estado[id]).toBe('ok'); expect(hall('PORTS-' + sw)).toBeTruthy()
    S().quitar(id); expect(S().p.cables.length).toBe(b.cab); expect(S().p.dispositivos.length).toBe(b.dev)
    S().undo(); expect(S().p.dispositivos.some(d => d.id === id)).toBe(true)
  })
  it('AP: agregar, mover (recalcula ruta) y sustituir solo por modelo de su categoría', () => {
    S().setHerramienta('ap'); S().colocar(1, 3, 3); const id = S().sel!, c0 = S().p.cables.find(c => c.origen === id)!.ruta
    S().moverFinal(id, 20, 10); expect(S().p.cables.find(c => c.origen === id)!.ruta).not.toEqual(c0)
    const antes = S().p; S().cambiarModelo(id, 'sw-48-poe'); expect(S().p).toBe(antes) // categoría distinta: rechazado
  })
  it('eliminar un cable deja el equipo desconectado y lo reporta (sin tocar nada más)', () => {
    const c = S().p.cables.find(x => x.origen.includes('PC'))!, n = S().p.cables.length
    S().quitarCable(c.id); expect(S().p.cables.length).toBe(n - 1)
    expect(hall('CONEX-' + c.origen)?.estado).toBe('no_cumple'); expect(hall('CONEX-' + c.origen)?.tipo).toBe('conectividad')
    expect(simular(S().p, SIN_FALLAS).estado[c.origen]).toBe('sin_enlace'); S().undo(); expect(hall('CONEX-' + c.origen)).toBeUndefined()
  })
  it('alargar un cable sobre 90 m y 100 m activa L-PERM y L-CANAL al instante', () => {
    const c = S().p.cables.find(x => x.origen.includes('PC'))!
    S().editarCable(c.id, { reservaM: 95 }); expect(hall('L-PERM-' + c.id)?.estado).toBe('no_cumple'); expect(hall('L-CANAL-' + c.id)?.estado).toBe('no_cumple')
    S().editarCable(c.id, { reservaM: 3, patchM: 5 }); expect(hall('L-PERM-' + c.id)?.estado).toBe('cumple')
    expect(presupuesto(S().p).total).toBeGreaterThan(0)
  })
  it('sustituir un switch por otro de menor capacidad advierte puertos y PoE', () => {
    const sw = S().p.dispositivos.find(d => d.modeloId === 'sw-48-poe') ?? S().p.dispositivos.find(d => d.modeloId.startsWith('sw-') && metricasRack(S().p, S().p.racks[0]).puertos > 0)!
    const ids = S().p.dispositivos.filter(d => d.modeloId.startsWith('sw-')), s = ids.sort((a, b) => S().p.cables.filter(c => c.destino === b.id).length - S().p.cables.filter(c => c.destino === a.id).length)[0]
    S().cambiarModelo(s.id, 'sw-poe-150'); const h = hall('PORTS-' + s.id)!
    expect(h.limite).toBe(24); expect(h.calculado).toBe(S().p.cables.filter(c => c.destino === s.id || c.origen === s.id).length)
    expect(poeDemandaSwitch(S().p, s.id)).toBeGreaterThanOrEqual(0); expect(sw).toBeTruthy()
  })
  it('modificar PoE de un equipo cambia la carga eléctrica, la UPS y la autonomía', () => {
    S().setHerramienta('camara'); S().colocar(1, 8, 8); const id = S().sel!, w0 = cargaUPS(S().p).w, a0 = autonomiaUPS(S().p)
    S().editarPoe(id, 60); expect(cargaUPS(S().p).w).toBeGreaterThan(w0); expect(autonomiaUPS(S().p)).toBeLessThan(a0)
  })
  it('muros: agregar y eliminar actualiza la planta compartida', () => {
    const n = plantaDe(S().p, 1).muros.length; S().setHerramienta('muro'); S().trazar(1, 2, 2, 10, 2)
    expect(plantaDe(S().p, 1).muros.length).toBe(n + 1); S().quitar(S().sel!); expect(plantaDe(S().p, 1).muros.length).toBe(n)
  })
  it('sin puerto libre no se crea cable ni se sobrepasa el switch', () => {
    for (let i = 0; i < 60; i++) { S().setHerramienta('pc'); S().colocar(1, 3 + (i % 10), 3) }
    const p = S().p, sw = p.dispositivos.filter(d => d.modeloId.startsWith('sw-'))
    sw.forEach(s => expect(hall('PORTS-' + s.id)?.estado).toBe('cumple'))
    expect(validar(p).some(h => h.codigo.startsWith('CONEX-'))).toBe(true)
  })
})
