import { describe, it, expect, beforeEach } from 'vitest'
import { useStore } from '../store'
import { demoProyecto } from './demo'
import { validar } from './validate'
import { conPuertos, recorridoFisico, problemasPuertos } from './puertos'
import { simular, SIN_FALLAS } from './simulacion'
import { deserializar, serializar } from './persist'

const S = () => useStore.getState(), hall = (c: string) => validar(S().p).find(h => h.codigo === c)
beforeEach(() => { useStore.setState({ p: demoProyecto('ok'), past: [], future: [], fallas: SIN_FALLAS, sel: null }) })

describe('trazabilidad física y puertos', () => {
  it('cada enlace tiene puerto único de switch y de patch panel; la demo no tiene problemas', () => {
    const pr = problemasPuertos(S().p); expect(pr.duplicados).toEqual([]); expect(pr.invalidos).toEqual({}); expect(pr.sinPP).toEqual({})
    const c = S().p.cables.find(x => x.origen === 'P01-PC1')!; expect(c.pDestino).toBeGreaterThan(0); expect(c.ppId).toBe('P01-PP01')
    expect(recorridoFisico(S().p, c.id).map(t => t.tipo)).toEqual(['Dispositivo final', 'Toma de red', 'Enlace permanente', 'Patch panel', 'Patch cord', 'Switch'])
  })
  it('proyecto guardado sin puertos se completa al cargar sin alterar lo asignado', () => {
    const p = demoProyecto('ok'), viejo = { ...p, cables: p.cables.map(({ pOrigen, pDestino, ppId, ppPuerto, ...c }, i) => (i === 0 ? { ...c, pDestino: 7 } : c)) }
    const g = deserializar(serializar(viejo, 'ok'))!; expect(g.p.cables[0].pDestino).toBe(7); expect(g.p.cables.filter(c => c.origen.includes('-P')).every(c => c.pDestino && c.ppPuerto)).toBe(true)
    expect(new Set(g.p.cables.filter(c => c.destino === 'P01-SW01').map(c => c.pDestino)).size).toBe(g.p.cables.filter(c => c.destino === 'P01-SW01').length)
  })
  it('puerto inexistente o duplicado se advierte y la simulación lo trata como sin enlace', () => {
    const [a, b] = S().p.cables.filter(c => c.destino === 'P01-SW01')
    useStore.setState({ p: { ...S().p, cables: S().p.cables.map(c => (c.id === a.id ? { ...c, pDestino: 99 } : c.id === b.id ? { ...c, pDestino: 5, ppPuerto: S().p.cables[2].ppPuerto } : c)) } })
    expect(hall('PORT-REF-' + a.id)?.estado).toBe('no_cumple'); expect(simular(S().p, SIN_FALLAS).estado[a.origen]).toBe('sin_enlace')
    S().asignarPuerto(b.id, 99); expect(S().p.cables.find(c => c.id === b.id)!.pDestino).toBe(5) // rechazado
  })
  it('sin patch panel con capacidad el enlace se marca; la capacidad es reactiva', () => {
    S().setEditar(true); for (let i = 0; i < 3; i++) { S().setHerramienta('pc'); S().colocar(2, 4 + i, 4) }
    useStore.setState({ p: { ...S().p, dispositivos: S().p.dispositivos.filter(d => d.id !== 'P02-PP01') } }); expect(hall('PP-FALTA-RACK-01')?.estado).toBe('no_cumple'); expect(hall('PP-P01-PP01')?.estado).toBe('cumple')
  })
  it('la fibra no pasa por patch panel ni se rige por los límites de cobre; consume SFP', () => {
    const c = S().p.cables.find(x => x.origen === 'P01-PC1')!
    S().editarCable(c.id, { medio: 'smf' }); const n = S().p.cables.find(x => x.id === c.id)!
    expect(n.ppId).toBeUndefined(); expect(hall('L-PERM-' + c.id)).toBeUndefined(); expect(hall('SFP-P01-SW01')?.estado).toBe('cumple')
    expect(recorridoFisico(S().p, c.id).map(t => t.tipo)).toEqual(['Origen', 'Fibra óptica', 'Destino']); expect(hall('PP-FALTA-RACK-01')).toBeUndefined()
  })
  it('conPuertos es idempotente y agregar un PC le asigna el siguiente puerto libre', () => {
    expect(conPuertos(S().p)).toBe(S().p); S().setEditar(true); S().setHerramienta('pc'); S().colocar(1, 4, 4)
    const c = S().p.cables.find(x => x.origen === S().sel)!; expect(c.pDestino).toBeGreaterThan(0); expect(problemasPuertos(S().p).duplicados).toEqual([])
  })
})
