import { describe, it, expect, beforeEach } from 'vitest'
import { useStore, CONEXION0 } from '../store'
import { demoProyecto } from './demo'
import { SIN_FALLAS } from './simulacion'
import { conViaNueva } from './recorrido'
import { presupuesto } from './calc'

const S = () => useStore.getState()
beforeEach(() => useStore.setState({ p: demoProyecto('ok'), past: [], future: [], fallas: SIN_FALLAS, sel: null, piso: 1, herramienta: null, conexion: CONEXION0, rutaEd: false, rutaDrag: false }))
const cab = () => S().p.cables.find(c => !S().p.dispositivos.find(d => d.id === c.origen)?.rackId || true)!
const ortogonal = (r: [number, number, number][]) => r.every((q, i) => !i || [q[0] !== r[i - 1][0], q[1] !== r[i - 1][1], q[2] !== r[i - 1][2]].filter(Boolean).length <= 1)

describe('8 · edición gráfica del recorrido', () => {
  it('un arrastre confirmado = una sola entrada de historial; deshacer y rehacer lo restauran', () => {
    const c = cab(), n0 = S().past.length, l0 = S().p.cables.find(x => x.id === c.id)!.ruta.length
    expect(S().fijarVias(c.id, [[2, 2]])).toBeNull(); expect(S().past.length).toBe(n0 + 1)
    const c1 = S().p.cables.find(x => x.id === c.id)!; expect(c1.via).toEqual([[2, 2]]); expect(ortogonal(c1.ruta)).toBe(true); expect(c1.ruta.length).toBeGreaterThan(l0)
    const t1 = presupuesto(S().p).total
    S().fijarVias(c.id, [[3, 2]]); expect(S().past.length).toBe(n0 + 2)
    S().undo(); expect(S().p.cables.find(x => x.id === c.id)!.via).toEqual([[2, 2]])
    S().undo(); expect(S().p.cables.find(x => x.id === c.id)!.via ?? []).toEqual([])
    S().redo(); S().redo(); expect(S().p.cables.find(x => x.id === c.id)!.via).toEqual([[3, 2]]); expect(presupuesto(S().p).total).not.toBe(0); expect(t1).toBeGreaterThan(0)
  })
  it('punto fuera de la huella: error y sin historial', () => {
    const c = cab(), n0 = S().past.length
    expect(S().fijarVias(c.id, [[999, 2]])).toBeTruthy(); expect(S().past.length).toBe(n0)
  })
  it('conViaNueva inserta el punto en el orden del recorrido y eliminar lo quita', () => {
    const c = cab(); S().fijarVias(c.id, [[2, 2], [10, 2]])
    const c1 = S().p.cables.find(x => x.id === c.id)!, v = conViaNueva(S().p, c1, 6, 2)
    expect(v.length).toBe(3); expect(v[1]).toEqual([6, 2]); expect(v[0]).toEqual([2, 2]); expect(v[2]).toEqual([10, 2])
    expect(S().fijarVias(c.id, v.filter((_, k) => k !== 1))).toBeNull(); expect(S().p.cables.find(x => x.id === c.id)!.via).toEqual([[2, 2], [10, 2]])
  })
  it('el modo de edición se apaga al elegir otra herramienta', () => {
    S().setRutaEd(true); expect(S().rutaEd).toBe(true); S().setHerramienta('cable'); expect(S().rutaEd).toBe(false)
  })
})
