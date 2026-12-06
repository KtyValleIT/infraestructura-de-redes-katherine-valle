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
