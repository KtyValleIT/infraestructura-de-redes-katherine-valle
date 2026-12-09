import { describe, it, expect, beforeEach } from 'vitest'
import { useStore } from '../store'
import { demoProyecto } from '../engine/demo'
import { SIN_FALLAS } from '../engine/simulacion'
import { nombreDe, nombreBase, nombreConId } from './nombres'
import { validar } from '../engine/validate'
import { mapaWifi } from '../engine/wifi'
import { focoPara, idPuerto, inspeccionaRack, posPuertoLocal } from './foco'

const S = () => useStore.getState()
beforeEach(() => useStore.setState({ p: demoProyecto('ok'), past: [], future: [], fallas: SIN_FALLAS, sel: null, vista: 'plano', herramienta: null, aviso: null }))

describe('Etapa 7: identificación comprensible (solo presentación)', () => {
  it('nombres con ubicación; los ids técnicos no cambian', () => {
    const p = S().p
    expect(nombreDe(p, 'P01-PC2')).toBe('Computador 2 · Piso 1'); expect(nombreDe(p, 'P02-AP1')).toBe('Punto de acceso 1 · Piso 2')
    expect(nombreDe(p, 'P01-SW01')).toBe('Switch principal · Rack 1'); expect(nombreConId(p, 'P01-PC2')).toBe('Computador 2 · Piso 1 (P01-PC2)')
    const c = p.cables.find(x => x.origen === 'P01-PC2')!; expect(nombreBase(p, c.id)).toMatch(/^Cable de red · Computador 2 a /)
    expect(p.dispositivos.some(d => d.id === 'P01-PC2')).toBe(true); expect(nombreDe(p, 'desconocido')).toBe('desconocido')
  })
})
describe('Etapa 7: modos de interacción y espacio de trabajo', () => {
  it('cambiar de vista cancela herramienta, consulta de cobertura y selección de ping', () => {
    S().setHerramienta('pc'); S().setWifiUI({ consulta: true }); S().setPing({ pick: 'o' }); S().setVista('3d')
    expect(S().herramienta).toBeNull(); expect(S().wifiUI.consulta).toBe(false); expect(S().ping.pick).toBe('')
  })
  it('el ancho del inspector se limita y contraer el inspector conserva la selección', () => {
    S().select('P01-PC1'); S().setInspUI({ ancho: 5000 }); expect(S().inspUI.ancho).toBe(640); S().setInspUI({ ancho: 10 }); expect(S().inspUI.ancho).toBe(260)
    S().setInspUI({ cerrado: true }); expect(S().sel).toBe('P01-PC1'); S().setInspUI({ cerrado: false, ancho: 320 })
  })
  it('las secciones recuerdan su estado y la colocación fallida avisa', () => {
    S().toggleSec('equipo:e', false); expect(S().secs['equipo:e']).toBe(false)
    S().setHerramienta('puerta'); S().colocar(1, 12, 7); expect(S().aviso?.k).toBe('warn'); expect(S().aviso?.t).toMatch(/No se pudo colocar/)
  })
})

describe('Etapa 7.1: correcciones de usabilidad', () => {
  it('advertencia WiFi: elemento principal es la cobertura del piso y los AP son información secundaria', () => {
    const p = S().p, h = validar(p).filter(x => x.codigo.startsWith('WIFI-COB'))
    expect(h.length).toBeGreaterThan(0)
    for (const x of h) { expect(x.elemento).toMatch(/^WIFI-P\d+$/); expect(nombreDe(p, x.elemento)).toBe(`Cobertura WiFi · Piso ${x.elemento.slice(6)}`) }
    expect(nombreDe(p, 'WIFI-P1')).toBe('Cobertura WiFi · Piso 1')
    expect(h.some(x => /AP que aportan: /.test(x.explicacion))).toBe(true)
  })
  it('plegar el panel WiFi es solo interfaz: no apaga la capa ni cambia el cálculo', () => {
    const p = S().p, antes = mapaWifi(p, SIN_FALLAS, 1, '5').aceptable, capa = S().capas.wifi
    S().setWifiUI({ plegado: true }); expect(S().wifiUI.plegado).toBe(true); expect(S().capas.wifi).toBe(capa); expect(mapaWifi(S().p, SIN_FALLAS, 1, '5').aceptable).toBe(antes)
    S().setWifiUI({ plegado: false }); expect(S().wifiUI.plegado).toBe(false)
  })
  it('la cobertura se oculta solo al inspeccionar rack, equipos de rack o puertos', () => {
    const p = S().p, rack = p.racks[0].id, enRack = p.dispositivos.find(d => d.rackId)!.id, fuera = p.dispositivos.find(d => !d.rackId)!.id
    expect(inspeccionaRack(p, null, 1)).toBe(false); expect(inspeccionaRack(p, fuera, 2)).toBe(false)
    expect(inspeccionaRack(p, rack, 1)).toBe(true); expect(inspeccionaRack(p, enRack, 1)).toBe(true); expect(inspeccionaRack(p, enRack + '-p3', 1)).toBe(true); expect(inspeccionaRack(p, null, 4)).toBe(true)
  })
  it('puerto: se enfoca el puerto exacto, distinto de otro puerto y del equipo', () => {
    const p = S().p, sw = p.dispositivos.find(d => d.id === 'P01-SW01') ?? p.dispositivos.find(d => d.rackId)!
    expect(idPuerto(sw.id + '-p7')).toEqual({ dev: sw.id, n: 7 }); expect(idPuerto(sw.id)).toBeNull()
    const f1 = focoPara(p, sw.id + '-p1', 0)!, f2 = focoPara(p, sw.id + '-p2', 0)!, f3 = focoPara(p, sw.id + '-p24', 0)!, fd = focoPara(p, sw.id, 0)!
    expect(f1).not.toBeNull(); expect(f1.tgt).not.toEqual(f2.tgt); expect(f1.tgt).not.toEqual(f3.tgt); expect(f1.tgt).not.toEqual(fd.tgt)
    expect(posPuertoLocal(24, 1, 1)).not.toEqual(posPuertoLocal(24, 1, 2))
    expect(S().localizar(sw.id + '-p5')).toBe(true); expect(S().sel).toBe(sw.id + '-p5'); expect(S().vista).toBe('3d')
  })
  it('deshacer una colocación deselecciona el equipo que ya no existe; rehacer lo restaura', () => {
    S().setHerramienta('pc'); const n0 = S().p.dispositivos.length, c0 = S().p.cables.length; S().colocar(1, 6, 9)
    const nuevo = S().sel!; expect(S().p.dispositivos.length).toBe(n0 + 1); expect(S().p.cables.length).toBeGreaterThan(c0)
    S().undo(); expect(S().p.dispositivos.length).toBe(n0); expect(S().p.cables.length).toBe(c0); expect(S().sel).toBeNull()
    S().redo(); expect(S().p.dispositivos.some(d => d.id === nuevo)).toBe(true)
  })
})
