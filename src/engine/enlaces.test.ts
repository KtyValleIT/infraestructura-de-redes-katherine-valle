import { describe, it, expect, beforeEach } from 'vitest'
import { useStore } from '../store'
import { demoProyecto } from './demo'
import { generar } from './generar'
import { parseReq } from './requerimientos'
import { validar } from './validate'
import { simular, SIN_FALLAS, puntosUnicosFallo, redundanciaFisica } from './simulacion'
import { enlacesInfra, conEnlacesInfra, caminosIndependientes } from './enlaces'
import { problemasPuertos } from './puertos'
import { serializar, deserializar } from './persist'

const S = () => useStore.getState(), hall = (c: string) => validar(S().p).find(h => h.codigo === c)
beforeEach(() => { useStore.setState({ p: demoProyecto('ok'), past: [], future: [], fallas: SIN_FALLAS, sel: null }) })

describe('enlaces de infraestructura explícitos', () => {
  it('la demo tiene uplinks reales con puertos únicos y sin problemas', () => {
    const u = enlacesInfra(S().p).map(c => c.id).sort(); expect(u).toEqual(['UPL-P01-SW01-P01-RT01', 'UPL-P02-SW01-P01-SW01'])
    const pr = problemasPuertos(S().p); expect(pr.duplicados).toEqual([]); expect(pr.invalidos).toEqual({})
    expect(enlacesInfra(S().p).every(c => c.pOrigen && c.pDestino)).toBe(true); expect(validar(S().p).some(h => h.codigo.startsWith('ENL-'))).toBe(false)
  })
  it('desconectar el uplink de un switch deja sus equipos sin salida (no sin enlace local) y lo reporta', () => {
    S().quitarCable('UPL-P02-SW01-P01-SW01'); const s = simular(S().p, SIN_FALLAS), pc = 'P02-PC1'
    expect(s.estado[pc]).toBe('sin_salida'); expect(s.causa[pc]).toMatch(/uplinks/); expect(s.estado['P01-PC1']).toBe('ok')
    expect(hall('ENL-P02-SW01')?.tipo).toBe('conectividad'); expect(hall('ENL-P02-SW01')?.estado).toBe('no_cumple')
    S().undo(); expect(simular(S().p, SIN_FALLAS).afectados).toEqual([]); expect(hall('ENL-P02-SW01')).toBeUndefined()
  })
  it('cortar (simular) el uplink al router deja a todos sin salida; apagar el núcleo afecta a los switches aguas abajo', () => {
    expect(simular(S().p, { ...SIN_FALLAS, cut: ['UPL-P01-SW01-P01-RT01'] }).afectados.length).toBe(S().p.dispositivos.filter(d => !d.rackId).length)
    const s = simular(S().p, { ...SIN_FALLAS, off: ['P01-SW01'] }); expect(s.estado['P02-PC1']).toBe('sin_salida'); expect(s.estado['P01-PC1']).toBe('sin_enlace')
    expect(puntosUnicosFallo(S().p).some(x => x.id === 'UPL-P02-SW01-P01-SW01')).toBe(true); expect(redundanciaFisica(S().p)).toEqual([])
  })
  it('fibra en el uplink usa puertos SFP, sin límites de cobre; sin SFP compatible se reporta', () => {
    S().editarCable('UPL-P02-SW01-P01-SW01', { medio: 'smf' }); const c = S().p.cables.find(x => x.id === 'UPL-P02-SW01-P01-SW01')!
    expect(c.pOrigen).toBeGreaterThan(0); expect(c.pDestino).toBeGreaterThan(0); expect(hall('SFP-P01-SW01')?.estado).toBe('cumple'); expect(hall('L-PERM-' + c.id)).toBeUndefined()
    S().editarCable(c.id, { medio: 'cat6' }); S().cambiarModelo('P01-SW01', 'sw-poe-150'); S().editarCable(c.id, { medio: 'smf' })
    expect(hall('PORT-REF-' + c.id)?.estado).toBe('no_cumple'); expect(simular(S().p, SIN_FALLAS).estado['P02-PC1']).toBe('sin_salida')
  })
  it('proyecto antiguo se migra una vez; un uplink eliminado a propósito no reaparece', () => {
    const viejo = { ...demoProyecto('ok'), infraV: undefined, cables: demoProyecto('ok').cables.filter(c => !c.id.startsWith('UPL-')) }
    const m = conEnlacesInfra(viejo); expect(enlacesInfra(m).length).toBe(2); expect(m.infraV).toBe(1)
    const sin = { ...m, cables: m.cables.filter(c => c.id !== 'UPL-P02-SW01-P01-SW01') }
    expect(enlacesInfra(deserializar(serializar(sin, 'ok'))!.p).length).toBe(1)
  })
  it('generador: firewall y redundancia crean la cadena router-firewall-núcleo y caminos independientes sin firewall', () => {
    const a = generar(parseReq('60 usuarios, 2 pisos, firewall, redundancia de enlace'), 'equilibrado'), ids = enlacesInfra(a).map(c => c.id)
    expect(ids).toContain('UPL-P01-SW01-P01-FW01'); expect(ids).toContain('UPL-P01-FW01-P01-RT01'); expect(ids).toContain('UPL-P01-FW01-P01-RT02')
    expect(validar(a).some(h => h.codigo.startsWith('ENL-'))).toBe(false); expect(simular(a, SIN_FALLAS).afectados).toEqual([]); expect(caminosIndependientes(a, 'P01-SW01')).toBe(1)
    const b = generar(parseReq('60 usuarios, 2 pisos, redundancia de enlace'), 'equilibrado'); expect(caminosIndependientes(b, 'P01-SW01')).toBe(2); expect(redundanciaFisica(b).map(x => x.id)).toContain('P01-SW01')
    expect(simular(b, { ...SIN_FALLAS, off: ['P01-RT01'] }).afectados).toEqual([])
  })
})
