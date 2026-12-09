import { describe, it, expect } from 'vitest'
import { simular, impacto, puntosUnicosFallo, ledsSwitch, trazarConexion, SIN_FALLAS } from './simulacion'
import { generar } from './generar'
import { parseReq } from './requerimientos'
const TXT = 'dos pisos, 60 trabajadores, 45 computadores, ocho cámaras, seis access points, invitados, telefonía IP, respaldo, crecimiento del 30 %'
const eq = generar(parseReq(TXT), 'equilibrado'), em = generar(parseReq(TXT), 'empresarial')
const swP1 = eq.dispositivos.find(d => d.id === 'P01-SW01')!.id
describe('simulación', () => {
  it('sin fallas todo opera', () => expect(simular(eq, SIN_FALLAS).afectados).toEqual([]))
  it('apagar un switch de acceso deja sin enlace a sus equipos y a nadie más (el núcleo se prueba en la Etapa 3)', () => {
    const hoja = eq.dispositivos.find(d => /-SW\d+$/.test(d.id) && d.id !== swP1)?.id ?? swP1
    const s = simular(eq, { ...SIN_FALLAS, off: [hoja] }); const esperados = eq.cables.filter(c => c.destino === hoja && !c.origen.includes('SW')).map(c => c.origen).sort()
    expect(s.afectados.sort()).toEqual(esperados); expect(s.afectados.length).toBeGreaterThan(0)
  })
  it('desconectar un cable afecta solo a su origen', () => {
    const c = eq.cables[0]; expect(simular(eq, { ...SIN_FALLAS, cut: [c.id] }).afectados).toEqual([c.origen])
  })
  it('router único: caerlo deja a todos sin salida; con 2 routers no hay efecto', () => {
    const fin = eq.dispositivos.filter(d => !d.rackId).length
    expect(simular(eq, { ...SIN_FALLAS, off: ['P01-RT01'] }).afectados).toHaveLength(fin)
    expect(simular(em, { ...SIN_FALLAS, off: ['P01-RT01'] }).afectados).toEqual([])
  })
  it('SPOF: perfil equilibrado marca router; empresarial no', () => {
    expect(puntosUnicosFallo(eq).some(x => x.id === 'P01-RT01')).toBe(true)
    expect(puntosUnicosFallo(em).some(x => x.id.includes('RT'))).toBe(false)
  })
  it('apagón con UPS: PoE sigue, PCs (AC) caen; sin UPS cae todo', () => {
    const s = simular(eq, { ...SIN_FALLAS, apagon: true })
    expect(s.estado['P01-CAM1']).toBe('ok'); expect(s.estado['P01-PC1']).toBe('apagado')
    const sin = { ...eq, upsId: undefined }; expect(simular(sin, { ...SIN_FALLAS, apagon: true }).estado['P01-CAM1']).toBe('sin_enlace')
  })
  it('apagar la UPS durante un apagón tumba el rack', () => {
    expect(simular(eq, { ...SIN_FALLAS, apagon: true, off: ['UPS-01'] }).estado['P01-CAM1']).toBe('sin_enlace')
  })
  it('LED: switch apagado → todos off; cable cortado → ese puerto off', () => {
    expect(ledsSwitch(eq, simular(eq, { ...SIN_FALLAS, off: [swP1] }), { ...SIN_FALLAS, off: [swP1] }, swP1).every(x => x === 'off')).toBe(true)
    const c = eq.cables.find(c => c.destino === swP1)!, f = { ...SIN_FALLAS, cut: [c.id] }
    expect(ledsSwitch(eq, simular(eq, f), f, swP1)[0]).toBe('off')
    expect(ledsSwitch(eq, simular(eq, SIN_FALLAS), SIN_FALLAS, swP1)[0]).not.toBe('off')
  })
  it('impacto cuenta usuarios y servicios', () => {
    const i = impacto(eq, simular(eq, { ...SIN_FALLAS, off: [swP1] })); expect(i.dispositivos).toBeGreaterThan(0); expect(Object.keys(i.porServicio).length).toBeGreaterThan(0)
  })
  it('traza una conexión hasta el router', () => { const t = trazarConexion(eq, 'P01-PC1')!; expect(t.pasos.at(-1)).toBe('P01-RT01'); expect(t.permanente).toBeGreaterThan(0) })
})
