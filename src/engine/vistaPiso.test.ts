import { describe, it, expect, beforeEach } from 'vitest'
import { useStore } from '../store'
import { demoProyecto } from './demo'
import { tramoEnPiso } from './vistaPiso'
import { SIN_FALLAS } from './simulacion'

beforeEach(() => { useStore.setState({ p: demoProyecto('ok'), past: [], future: [], fallas: SIN_FALLAS, sel: null, piso: 1 }) })
describe('vista por piso', () => {
  it('cada cable solo es visible en el piso donde tiene tramo en planta (la bajada vertical al rack no cuenta)', () => {
    const c = (id: string) => useStore.getState().p.cables.find(x => x.id === id)!
    expect(tramoEnPiso(c('CBL-P01-CAM1'), 1)).not.toBeNull(); expect(tramoEnPiso(c('CBL-P01-CAM1'), 2)).toBeNull()
    expect(tramoEnPiso(c('CBL-P02-PC1'), 2)).not.toBeNull(); expect(tramoEnPiso(c('CBL-P02-PC1'), 1)).toBeNull()
  })
  it('al cambiar de piso se descarta la selección que no pertenece a ese piso; las demás se conservan', () => {
    useStore.getState().select('CBL-P01-CAM1'); useStore.getState().setPiso(2); expect(useStore.getState().sel).toBeNull()
    useStore.getState().select('CBL-P02-PC1'); useStore.getState().setPiso(2); expect(useStore.getState().sel).toBe('CBL-P02-PC1')
  })
})
