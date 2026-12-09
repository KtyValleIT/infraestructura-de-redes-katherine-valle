import { describe, it, expect, beforeEach } from 'vitest'
import { useStore } from '../store'
import { demoProyecto } from './demo'
import { generar } from './generar'
import { parseReq } from './requerimientos'
import { validar } from './validate'
import { vlans } from './calc'
import { ipANum, problemasIP, redesDe, relacionIP, dimensionar, hostsUsables, editarRed, editarDireccion } from './direccionamiento'
import { agregarFinal } from './edicion'
import { SIN_FALLAS } from './simulacion'

const S = () => useStore.getState(), hall = (c: string) => validar(S().p).find(h => h.codigo === c)
beforeEach(() => { useStore.setState({ p: demoProyecto('ok'), past: [], future: [], fallas: SIN_FALLAS, sel: null }) })

describe('direccionamiento IPv4', () => {
  it('valida el formato: octetos > 255, ceros a la izquierda y direcciones incompletas son inválidos', () => {
    expect(ipANum('192.168.1.10')).not.toBeNull(); for (const m of ['192.168.1.300', '010.1.1.1', '1.2.3', '1.2.3.4.5', 'a.b.c.d', '']) expect(ipANum(m)).toBeNull()
  })
  it('generador: 300 PCs dan subredes /23 sin octetos inválidos, IP únicas, sin superposición y con gateway reservado', () => {
    const p = generar(parseReq('300 usuarios, 300 computadores, 6 cámaras IP, 2 servidores'), 'equilibrado'), ips = p.dispositivos.filter(d => d.vlan !== undefined).map(d => d.ip!)
    expect(ips.every(i => ipANum(i) !== null)).toBe(true); expect(new Set(ips).size).toBe(ips.length)
    const pc = redesDe(p).find(r => r.vlan === 10)!; expect(pc.prefijo).toBeLessThan(24); expect(hostsUsables(pc.prefijo) - 1).toBeGreaterThanOrEqual(Math.ceil(300 * 1.3))
    expect(redesDe(p).find(r => r.vlan === 30)!.prefijo).toBe(dimensionar(6, 0.3)); expect(ips.some(i => i === pc.gateway)).toBe(false)
    expect(problemasIP(p)).toEqual([]); expect(vlans(p).every(v => v.ok)).toBe(true)
  })
  it('editar IP: duplicada, fuera de subred, inválida o reservada se advierte sin corregirse', () => {
    S().editarDireccion('P01-PC2', { ip: '192.168.10.10' }); expect(S().p.dispositivos.find(d => d.id === 'P01-PC2')!.ip).toBe('192.168.10.10'); expect(hall('IP-UNIQ')?.estado).toBe('no_cumple')
    S().editarDireccion('P01-PC2', { ip: '192.168.77.5' }); expect(hall('IP-SUBRED-P01-PC2')?.estado).toBe('no_cumple')
    S().editarDireccion('P01-PC2', { ip: '192.168.10.999' }); expect(hall('IP-FMT-P01-PC2')?.estado).toBe('no_cumple')
    S().editarDireccion('P01-PC2', { ip: '192.168.10.1' }); expect(hall('IP-SUBRED-P01-PC2')?.explicacion).toMatch(/gateway/)
    S().editarDireccion('P01-PC2', { ip: '192.168.10.255' }); expect(hall('IP-SUBRED-P01-PC2')?.explicacion).toMatch(/broadcast/)
    S().undo(); S().undo(); S().undo(); S().undo(); S().undo(); expect(hall('IP-SUBRED-P01-PC2')).toBeUndefined()
  })
  it('gateway y máscara del equipo incorrectos se advierten; cambiar de VLAN no cambia la IP', () => {
    S().editarDireccion('P01-PC3', { gateway: '10.9.9.9' }); expect(hall('GW-P01-PC3')?.estado).toBe('no_cumple')
    S().editarDireccion('P01-PC3', { gateway: '192.168.10.2' }); expect(hall('GW-P01-PC3')?.estado).toBe('advertencia')
    S().editarDireccion('P01-PC3', { prefijo: 28 }); expect(hall('IP-MASCARA-P01-PC3')?.estado).toBe('no_cumple')
    S().editarDireccion('P01-PC3', { prefijo: 33 }); expect(S().p.dispositivos.find(d => d.id === 'P01-PC3')!.prefijo).toBe(28) // fuera de 1-32: se ignora
    S().editarDireccion('P01-PC4', { vlan: 30 }); expect(S().p.dispositivos.find(d => d.id === 'P01-PC4')!.ip).toBe('192.168.10.13'); expect(hall('IP-SUBRED-P01-PC4')?.estado).toBe('no_cumple')
  })
  it('subred insuficiente o superpuesta: capacidad y NET-SOLAPE se reportan; la IP agregada no excede la subred', () => {
    S().editarRed(10, { prefijo: 28 }); expect(hall('NET-VLAN10')?.estado).toBe('no_cumple'); expect(hall('IP-SUBRED-P02-PC1')).toBeTruthy()
    const q = editarRed(S().p, 20, { prefijo: 16 }), q2 = { ...q, redes: q.redes!.map(r => (r.vlan === 30 ? { ...r, red: '192.168.0.0', prefijo: 16 } : r)) }
    expect(problemasIP(q2).some(x => x.codigo.startsWith('NET-SOLAPE'))).toBe(true)
    let p = editarRed(demoProyecto('ok'), 30, { prefijo: 29 }); for (let i = 0; i < 6; i++) p = agregarFinal(p, 'camara', 1, 3 + i, 12).p
    expect(p.dispositivos.filter(d => d.id.includes('CAM') && !d.ip).length).toBeGreaterThan(0); expect(p.dispositivos.every(d => !d.ip || ipANum(d.ip) !== null)).toBe(true)
    expect(validar(p).some(h => h.codigo.startsWith('IP-SIN-'))).toBe(true)
  })
  it('datos para la simulación futura: misma VLAN vs entre VLAN con gateway; proyecto antiguo sin redes se deriva', () => {
    expect(S().p.redes).toBeUndefined(); expect(redesDe(S().p).find(r => r.vlan === 10)).toMatchObject({ red: '192.168.10.0', prefijo: 24, gateway: '192.168.10.1' })
    expect(relacionIP(S().p, 'P01-PC1', 'P02-PC1')).toMatchObject({ tipo: 'intra_vlan', mismaSubred: true, requiereGateway: false })
    expect(relacionIP(S().p, 'P01-PC1', 'P01-CAM1')).toMatchObject({ tipo: 'inter_vlan', mismaSubred: false, requiereGateway: true, gatewayA: '192.168.10.1', gatewayB: '192.168.30.1' })
    expect(editarDireccion(S().p, 'P01-SW01', { ip: '1.1.1.1' })).toBe(S().p)
  })
})

describe('ajustes etapa 4', () => {
  it('IP duplicada: alerta por equipo en ambos (visibles en inspector e indicadores 3D)', () => {
    S().editarDireccion('P01-PC2', { ip: '192.168.10.10' })
    const dup = validar(S().p).filter(h => h.codigo.startsWith('IP-DUP-') && h.estado === 'no_cumple').map(h => h.elemento).sort()
    expect(dup).toHaveLength(2); expect(dup).toContain('P01-PC2')
  })
  it('gateway: heredado (derivado) vs personalizado; cambiar de VLAN conserva el personalizado y no inventa uno', () => {
    S().editarDireccion('P01-PC3', { vlan: 30 }); expect(S().p.dispositivos.find(d => d.id === 'P01-PC3')!.gateway).toBeUndefined()
    S().editarDireccion('P01-PC4', { gateway: '192.168.10.2' }); S().editarDireccion('P01-PC4', { vlan: 30 })
    expect(S().p.dispositivos.find(d => d.id === 'P01-PC4')!.gateway).toBe('192.168.10.2'); expect(hall('GW-P01-PC4')?.estado).toBe('no_cumple')
    S().editarDireccion('P01-PC4', { gateway: '' }); expect(S().p.dispositivos.find(d => d.id === 'P01-PC4')!.gateway).toBeUndefined()
  })
})
