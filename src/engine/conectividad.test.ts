import { describe, it, expect, beforeEach } from 'vitest'
import { useStore } from '../store'
import { demoProyecto } from './demo'
import { ping, perdidas } from './conectividad'
import { simular, SIN_FALLAS } from './simulacion'

const S = () => useStore.getState(), pg = (a: string, b: string) => ping(S().p, S().fallas, a, b)!
beforeEach(() => { useStore.setState({ p: demoProyecto('ok'), past: [], future: [], fallas: SIN_FALLAS, sel: null }) })

describe('ping ICMP simulado', () => {
  it('1-2. PCs de la misma VLAN y subred: entregado, con ida y vuelta, por enlaces explícitos y puertos', () => {
    const r = pg('P01-PC1', 'P02-PC1'); expect(r).toMatchObject({ resultado: 'entregado', alcance: 'local', recorridos: 3, validado: false })
    expect(r.nodos).toEqual(['P01-PC1', 'P01-SW01', 'P02-SW01', 'P02-PC1']); expect(r.saltos.every(s => s.medio !== 'power' && s.pA !== undefined || s.pDe !== undefined)).toBe(true)
  })
  it('3. cable desconectado: descartado, interrupción en ese cable', () => {
    S().toggleCut('CBL-P02-PC1'); const r = pg('P01-PC1', 'P02-PC1'); expect(r.resultado).toBe('descartado'); expect(r.interrupcion).toMatchObject({ tipo: 'cable', cableId: 'CBL-P02-PC1' })
  })
  it('4. switch apagado: descartado, interrupción en el switch', () => {
    S().toggleOff('P02-SW01'); const r = pg('P01-PC1', 'P02-PC1'); expect(r.resultado).toBe('descartado'); expect(r.interrupcion).toMatchObject({ tipo: 'equipo', en: 'P02-SW01' })
  })
  it('5. router apagado: la comunicación local sigue entregándose', () => {
    S().toggleOff('P01-RT01'); expect(pg('P01-PC1', 'P02-PC1').resultado).toBe('entregado')
  })
  it('6-7. IP inválida: descartado; IP duplicada: no comprobable', () => {
    S().editarDireccion('P02-PC1', { ip: '192.168.10.999' }); expect(pg('P01-PC1', 'P02-PC1').motivo).toMatch(/inválida/)
    S().editarDireccion('P02-PC1', { ip: '192.168.10.10' }); S().editarDireccion('P01-PC1', { ip: '192.168.10.10' }); expect(pg('P01-PC1', 'P02-PC1')).toMatchObject({ resultado: 'no_comprobable' })
  })
  it('8. entre VLAN sin enrutamiento modelado: no comprobable aunque haya router alcanzable', () => {
    const r = pg('P01-PC1', 'P01-CAM1'); expect(r).toMatchObject({ resultado: 'no_comprobable', alcance: 'otra_red' }); expect(r.nodos.at(-1)).toBe('P01-RT01')
  })
  it('9. gateway incompatible (personalizado fuera de la subred): descartado', () => {
    S().editarDireccion('P01-PC1', { gateway: '10.9.9.9' }); const r = pg('P01-PC1', 'P01-CAM1'); expect(r.resultado).toBe('descartado'); expect(r.motivo).toMatch(/Gateway incompatible/)
  })
  it('10-11. caída de un uplink: PCs de otro piso afectados y ping descartado; al restablecer se recupera', () => {
    const c = 'UPL-P02-SW01-P01-SW01'; S().toggleCut(c); const r = pg('P01-PC1', 'P02-PC1')
    expect(r).toMatchObject({ resultado: 'descartado' }); expect(r.interrupcion?.cableId).toBe(c)
    expect(simular(S().p, S().fallas).afectados.length).toBeGreaterThan(0); expect(perdidas(simular(S().p, S().fallas)).salida).toBeGreaterThan(0)
    expect(pg('P02-PC1', 'P02-PC2').resultado).toBe('entregado') // local en el mismo switch sigue operando
    S().toggleCut(c); expect(pg('P01-PC1', 'P02-PC1').resultado).toBe('entregado')
  })
})

describe('ajustes etapa 5.1', () => {
  it('VLAN distinta: descripción correcta y punto de interrupción coherente con el recorrido realizado', () => {
    S().editarDireccion('P01-PC1', { vlan: 30 }); const r = pg('P01-PC1', 'P01-PC2')
    expect(r.clase).toMatch(/VLAN distinta/); expect(r.resultado).toBe('descartado'); expect(r.interrupcion?.en).toBe('P01-SW01'); expect(r.nodos[r.recorridos]).toBe(r.interrupcion?.en)
    expect(r.recorridos).toBeLessThan(r.saltos.length) // el último enlace es previsto, no realizado
  })
  it('cable cortado: solo se cuentan como realizados los enlaces previos al corte', () => {
    S().toggleCut('UPL-P02-SW01-P01-SW01'); const r = pg('P02-PC1', 'P01-PC1')
    expect(r.saltos[r.recorridos].cableId).toBe(r.interrupcion?.cableId); expect(r.recorridos).toBe(1); expect(r.saltos.length).toBe(3)
  })
  it('IP inválida del destino: el punto de interrupción es el destino y aparece en el recorrido', () => {
    S().editarDireccion('P01-PC2', { ip: '1.2.3' }); const r = pg('P01-PC1', 'P01-PC2')
    expect(r.interrupcion?.en).toBe('P01-PC2'); expect(r.nodos).toContain('P01-PC2'); expect(r.recorridos).toBe(r.saltos.length)
  })
})
