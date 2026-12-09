import { describe, it, expect } from 'vitest'
import { demoProyecto } from './demo'
import { ping } from './conectividad'
import { SIN_FALLAS } from './simulacion'
import { quitarCable } from './edicion'
import { conectar } from './conexion'
import { interfacesRouter } from './direccionamiento'
import { serializar, deserializar } from './persist'

const RT = 'P01-RT01'
describe('ping hacia el router (interfaz = gateway de la VLAN)', () => {
  it('PC → router llega al gateway de su VLAN por los enlaces físicos; el router no queda como «IP no asignada»', () => {
    const p = demoProyecto('ok'), r = ping(p, SIN_FALLAS, 'P01-PC1', RT)!
    expect(r.motivo).not.toMatch(/no asignada/); expect(r.resultado).toBe('entregado'); expect(r.saltos.length).toBeGreaterThan(1)
    expect(r.saltos[r.saltos.length - 1].a).toBe(RT); expect(r.motivo).toContain('192.168.10.1'); expect(r.notas.join(' ')).toMatch(/no configura ni verifica/)
    expect(ping(p, SIN_FALLAS, RT, 'P01-PC1')!.resultado).toBe('entregado') // sentido inverso
  })
  it('sigue dependiendo del estado físico: router apagado, cable cortado o equipo desconectado no responden', () => {
    const p = demoProyecto('ok')
    expect(ping(p, { ...SIN_FALLAS, off: [RT] }, 'P01-PC1', RT)!.resultado).toBe('descartado')
    expect(ping(p, { ...SIN_FALLAS, cut: ['CBL-P01-PC1'] }, 'P01-PC1', RT)!.resultado).toBe('descartado')
    expect(ping(quitarCable(p, 'CBL-P01-PC1'), SIN_FALLAS, 'P01-PC1', RT)!.resultado).toBe('descartado')
  })
  it('tras desconectar y reconectar el PC conserva IP/VLAN y el ping al router vuelve a funcionar', () => {
    const p0 = demoProyecto('ok'), pc0 = p0.dispositivos.find(d => d.id === 'P01-PC1')!
    const q = conectar(quitarCable(p0, 'CBL-P01-PC1'), { medio: 'cat6', origen: 'P01-PC1', destino: 'P01-SW01' })
    expect(q.error).toBeUndefined(); const pc1 = q.p.dispositivos.find(d => d.id === 'P01-PC1')!
    expect([pc1.ip, pc1.vlan, pc1.prefijo]).toEqual([pc0.ip, pc0.vlan, pc0.prefijo])
    expect(ping(q.p, SIN_FALLAS, 'P01-PC1', RT)!.resultado).toBe('entregado'); expect(ping(q.p, SIN_FALLAS, 'P01-PC1', 'P01-PC2')!.resultado).toBe('entregado')
  })
  it('no inventa respuestas: entre VLAN distintas sigue «no comprobable»; un switch sin IP sigue sin responder', () => {
    const p = demoProyecto('ok'), cam = p.dispositivos.find(d => d.vlan === 30)!.id
    expect(ping(p, SIN_FALLAS, 'P01-PC1', cam)!.resultado).toBe('no_comprobable')
    expect(ping(p, SIN_FALLAS, 'P01-PC1', 'P01-SW01')!.motivo).toMatch(/no asignada/)
  })
  it('las interfaces del router salen de las redes del proyecto, también en proyectos guardados sin `redes`', () => {
    const p = demoProyecto('ok'), ifs = interfacesRouter(p); expect(ifs.find(i => i.vlan === 10)!.ip).toBe('192.168.10.1')
    const sin = { ...p, redes: undefined }, g = deserializar(serializar(sin, 'ok'))!.p
    expect(interfacesRouter(g).map(i => [i.vlan, i.ip])).toEqual(ifs.map(i => [i.vlan, i.ip])); expect(ping(g, SIN_FALLAS, 'P01-PC1', RT)!.resultado).toBe('entregado')
  })
})
