import { describe, it, expect } from 'vitest'
import { serializar, deserializar } from './persist'
import { demoProyecto } from './demo'
describe('persistencia', () => {
  it('ida y vuelta conserva el proyecto', () => {
    const p = demoProyecto('fallas'); const g = deserializar(serializar(p, 'fallas'))!
    expect(g.p).toEqual(p); expect(g.esc).toBe('fallas')
  })
  it('rechaza JSON inválido o ajeno', () => {
    expect(deserializar('no json')).toBeNull(); expect(deserializar('{"version":2}')).toBeNull(); expect(deserializar('{"version":1,"p":{}}')).toBeNull()
  })
})
import { cargarLocal, guardarLocal } from './persist'
import { redimensionar } from './lienzo'
describe('guardado con lienzo', () => {
  const mem: Record<string, string> = {}
  ;(globalThis as any).localStorage = { getItem: (k: string) => mem[k] ?? null, setItem: (k: string, v: string) => { mem[k] = v }, removeItem: (k: string) => { delete mem[k] } }
  it('un guardado viejo con lienzo editado se aparta a un respaldo y no se pierde', () => {
    const viejo = JSON.stringify({ version: 1, esc: 'ok', guardadoEn: 'x', p: { ...demoProyecto('ok'), huella: { w: 50, d: 12.5 } } })
    mem['nexora.proyecto.v1'] = viejo
    expect(cargarLocal()).toBeNull(); expect(mem['nexora.proyecto.v1']).toBeUndefined(); expect(mem['nexora.proyecto.v1.respaldo']).toBe(viejo)
  })
  it('un guardado actual con lienzo se conserva; sin lienzo editado también', () => {
    guardarLocal(redimensionar(demoProyecto('ok'), 30, 20).p, 'ok'); expect(cargarLocal()?.p.huella).toEqual({ w: 30, d: 20 })
    guardarLocal(demoProyecto('ok'), 'ok'); expect(cargarLocal()?.p.huella).toBeUndefined()
  })
})
