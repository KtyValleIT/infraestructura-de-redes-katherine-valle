import { describe, it, expect } from 'vitest'
import { parseReq } from './requerimientos'
import { generar, noDimensionados } from './generar'
import { validar } from './validate'
import { presupuesto, autonomiaUPS, cargaUPS } from './calc'
import { modelo } from './catalog'

const T = '40 usuarios, 40 computadores, 2 pisos, 2 servidores, 12 habitaciones, 120 puntos de red, 6 VLAN, autonomía UPS de 60 minutos, firewall, redundancia de enlace, planta de 40 x 20 m, crecimiento 30%.'
const base = parseReq('40 usuarios, 40 computadores, 2 pisos, crecimiento 30%')
const rq = parseReq(T)
const cat = (p: ReturnType<typeof generar>, c: string) => p.dispositivos.filter(d => d.modeloId && modelo(d.modeloId).categoria === c)

describe('requerimientos -> generador', () => {
  const p = generar(rq, 'equilibrado', T), b = generar(base, 'equilibrado')
  it('dimensiones definen la huella y la posición de los equipos', () => {
    expect(p.huella).toEqual({ w: 40, d: 20 }); expect(b.huella).toBeUndefined()
    expect(Math.max(...p.dispositivos.filter(d => d.piso === 1 && !d.rackId).map(d => d.x))).toBeLessThanOrEqual(40)
  })
  it('servidores, habitaciones y puntos de red entran al rack, puertos y presupuesto', () => {
    expect(cat(p, 'servidor')).toHaveLength(2); expect(p.dispositivos.filter(d => d.id.includes('HAB'))).toHaveLength(12)
    expect(p.cables.length).toBeGreaterThanOrEqual(120)
    expect(presupuesto(p).total).toBeGreaterThan(presupuesto(b).total)
    expect(cargaUPS(p).w).toBeGreaterThan(cargaUPS(b).w + 600)
  })
  it('VLAN solicitadas amplían la segmentación por piso', () => {
    expect(new Set(p.dispositivos.filter(d => d.vlan).map(d => d.vlan)).size).toBeGreaterThan(new Set(b.dispositivos.filter(d => d.vlan).map(d => d.vlan)).size)
  })
  it('autonomía solicitada fija UPS y módulos de baterías', () => {
    expect(autonomiaUPS(p)).toBeGreaterThanOrEqual(60); expect(autonomiaUPS(b)).toBeLessThan(autonomiaUPS(p))
    expect(validar(p).find(h => h.codigo === 'UPS-AUT')?.estado).toBe('cumple')
  })
  it('firewall y redundancia agregan equipos y validaciones', () => {
    expect(cat(p, 'firewall')).toHaveLength(1); expect(cat(p, 'router')).toHaveLength(2); expect(cat(b, 'router')).toHaveLength(1)
    const hs = validar(p); expect(hs.find(h => h.codigo === 'REQ-FW')?.estado).toBe('cumple'); expect(hs.find(h => h.codigo === 'REQ-RED')?.estado).toBe('cumple')
    expect(hs.find(h => h.codigo === 'R-U-RACK-01')?.estado).toBe('cumple')
  })
  it('planta enorme provoca incumplimiento de enlace permanente', () => {
    const g = generar(parseReq('30 usuarios, 30 computadores, planta de 150 x 100 m'), 'equilibrado')
    expect(validar(g).some(h => h.codigo.startsWith('L-PERM') && h.estado === 'no_cumple')).toBe(true)
  })
  it('conserva advertencia de lo no dimensionable', () => {
    const r = parseReq('40 usuarios, VPN, IDS, altura 3 m, firewall, redundancia, TIA 568'), n = noDimensionados(r).join(' ')
    expect(n).toMatch(/VPN/); expect(n).toMatch(/IDS/); expect(n).not.toMatch(/Firewall;|Firewall\./); expect(n).toMatch(/Altura/); expect(n).toMatch(/568/)
  })
})
