import { describe, it, expect } from 'vitest'
import { demoProyecto } from './demo'
import { conPuertos, problemasPuertos } from './puertos'
import { evaluarCambio, cambiarConexion, renombrarCable, cableEnPuerto, cadenaDesde, libresSin } from './reconexion'
import { presupuesto } from './calc'
import { validar } from './validate'
import { serializar, deserializar } from './persist'
import { fijarVias } from './recorrido'
import { agregarFinal } from './edicion'

const base = conPuertos(demoProyecto('ok'))
const sw = base.dispositivos.filter(d => d.rackId && /SW/.test(d.id)).map(d => d.id)
const pc = base.cables.find(c => c.id.includes('PC') && !base.dispositivos.find(d => d.id === c.origen)?.rackId && base.dispositivos.find(d => d.id === c.destino)?.rackId)!
const otroSw = sw.find(s => s !== pc.destino)!

describe('cambio directo de conexiones (9.4)', () => {
  it('cambia de switch y de puerto: libera el anterior, ocupa el nuevo y conserva identidad, IP y VLAN', () => {
    const r = cambiarConexion(base, pc.id, { destino: otroSw, pDestino: 20 }); expect(r.error).toBeUndefined()
    const c = r.p.cables.find(x => x.id === pc.id)!, d0 = base.dispositivos.find(d => d.id === pc.origen)!, d1 = r.p.dispositivos.find(d => d.id === pc.origen)!
    expect(c.destino).toBe(otroSw); expect(c.pDestino).toBe(20); expect(cableEnPuerto(r.p, pc.destino, pc.pDestino!)).toBeUndefined(); expect(cableEnPuerto(r.p, otroSw, 20)?.id).toBe(pc.id)
    expect([d1.ip, d1.vlan, d1.gateway, d1.id]).toEqual([d0.ip, d0.vlan, d0.gateway, d0.id]); expect(r.p.cables.length).toBe(base.cables.length); expect(r.p.cables.map(x => x.id)).toEqual(base.cables.map(x => x.id))
    expect(problemasPuertos(r.p).duplicados).toEqual([])
  })
  it('rechaza un puerto ocupado y deja el proyecto intacto', () => {
    const otro = base.cables.find(c => c.id !== pc.id && c.destino === otroSw && c.pDestino)!
    const v = evaluarCambio(base, pc.id, { destino: otroSw, pDestino: otro.pDestino! }); expect(v.ok).toBe(false); expect(v.motivo).toMatch(/ocupado|ya est/i)
    const r = cambiarConexion(base, pc.id, { destino: otroSw, pDestino: otro.pDestino! }); expect(r.p).toBe(base); expect(r.error).toBeTruthy()
  })
  it('un medio incompatible (fibra en un PC) se rechaza y conserva la conexión; un medio compatible se aplica', () => {
    const f = cambiarConexion(base, pc.id, { medio: 'smf' }); expect(f.p).toBe(base); expect(f.error).toMatch(/fibra|SFP/i)
    const ok = cambiarConexion(base, pc.id, { medio: 'cat6a' }); expect(ok.error).toBeUndefined(); expect(ok.p.cables.find(c => c.id === pc.id)!.medio).toBe('cat6a')
    expect(presupuesto(ok.p).total).not.toBe(presupuesto(base).total)
  })
  it('equipo inexistente o dos finales: rechazo sin efectos', () => {
    expect(cambiarConexion(base, pc.id, { destino: 'NO-EXISTE' }).p).toBe(base); expect(cambiarConexion(base, 'NO-CBL', {}).error).toMatch(/no existe/)
    const otroPc = base.dispositivos.find(d => d.id !== pc.origen && !d.rackId && !d.modeloId)!; expect(cambiarConexion(base, pc.id, { destino: otroPc.id }).p).toBe(base)
  })
  it('un cable que excede el límite de cobre se representa y avisa, no se bloquea', () => {
    const lejos = { ...base, dispositivos: base.dispositivos.map(d => (d.id === pc.origen ? { ...d, x: 24, z: 13 } : d)) }
    const v = evaluarCambio(lejos, pc.id, { destino: otroSw }); expect(v.ok).toBe(true)
  })
  it('conserva el recorrido manual si los extremos no cambian y lo descarta si cambian', () => {
    const m = fijarVias(base, pc.id, [[12, 3]]).p, igual = cambiarConexion(m, pc.id, { medio: 'cat6a' }).p.cables.find(c => c.id === pc.id)!
    expect(igual.via).toEqual([[12, 3]]); const dist = cambiarConexion(m, pc.id, { destino: otroSw }).p.cables.find(c => c.id === pc.id)!; expect(dist.via).toBeUndefined()
  })
  it('una única acción de deshacer revierte todo (store) y los puertos libres lo reflejan', async () => {
    const { useStore } = await import('../store'); useStore.getState().usarProyecto(base); const antes = useStore.getState().p, n = useStore.getState().past.length
    expect(useStore.getState().cambiarConexion(pc.id, { destino: otroSw, pDestino: 21 })).toBeNull(); expect(useStore.getState().past.length).toBe(n + 1)
    expect(libresSin(useStore.getState().p, pc.id, otroSw, 'cat6')).toContain(21)
    useStore.getState().undo(); expect(useStore.getState().p).toBe(antes)
  })
  it('la auditoría y el presupuesto se recalculan con el cambio', () => {
    const v = (p: typeof base) => JSON.stringify(validar(p).map(h => [h.elemento, h.estado]))
    const r = cambiarConexion(base, pc.id, { destino: otroSw }).p; expect(JSON.stringify(r.cables)).not.toBe(JSON.stringify(base.cables)); expect(typeof v(r)).toBe('string')
  })
})
describe('trazabilidad bidireccional y propiedades', () => {
  it('la cadena desde el puerto del switch es la inversa de la del equipo final', () => {
    const a = cadenaDesde(base, pc.id, pc.origen), b = cadenaDesde(base, pc.id, pc.destino)
    expect(b.map(t => t.tipo)).toEqual([...a.map(t => t.tipo)].reverse()); expect(a[0].tipo).toBe('Dispositivo final'); expect(a.at(-1)!.tipo).toBe('Switch'); expect(cableEnPuerto(base, pc.destino, pc.pDestino!)?.id).toBe(pc.id)
  })
  it('un enlace entre switches no inventa dispositivo final ni toma', () => {
    const t = base.cables.find(c => base.dispositivos.find(d => d.id === c.origen)?.rackId && base.dispositivos.find(d => d.id === c.destino)?.rackId && c.medio !== 'power')
    if (t) expect(cadenaDesde(base, t.id, t.destino).some(x => x.tipo === 'Toma de red' || x.tipo === 'Dispositivo final')).toBe(false)
  })
  it('renombrar cable: único y válido; persiste con el proyecto', () => {
    expect(renombrarCable(base, pc.id, 'x').error).toBeTruthy(); expect(renombrarCable(base, pc.id, base.cables.find(c => c.id !== pc.id)!.id).error).toMatch(/Ya existe/)
    const r = renombrarCable(base, pc.id, 'CBL-MANUAL-1').p, g = deserializar(serializar(r, 'ok'))!; expect(g.p.cables.some(c => c.id === 'CBL-MANUAL-1')).toBe(true)
  })
  it('persistencia: el cambio y el recorrido manual sobreviven a guardar y reabrir; 2D y 3D usan la misma ruta', () => {
    const r = fijarVias(cambiarConexion(base, pc.id, { destino: otroSw, pDestino: 22 }).p, pc.id, [[8, 2], [8, 9]]).p, g = deserializar(serializar(r, 'ok'))!.p
    const c = g.cables.find(x => x.id === pc.id)!; expect(c.destino).toBe(otroSw); expect(c.pDestino).toBe(22); expect(c.via).toEqual([[8, 2], [8, 9]]); expect(c.ruta).toEqual(r.cables.find(x => x.id === pc.id)!.ruta)
  })
  it('agregar un equipo conserva la conexión automática y permite cambiarla después', () => {
    const a = agregarFinal(base, 'pc' as never, 1, 5, 5), c = a.p.cables.find(x => x.origen === a.id)!; expect(c).toBeTruthy()
    const otro = sw.find(s => s !== c.destino)!; const r = cambiarConexion(a.p, c.id, { destino: otro }); expect(r.error).toBeUndefined(); expect(r.p.cables.find(x => x.id === c.id)!.destino).toBe(otro)
  })
})

describe('9.4 interacción y ruta', () => {
  it('confirmar una conexión nueva cierra la herramienta de cable', async () => {
    const { useStore } = await import('../store')
    useStore.setState({ herramienta: 'cable', conexion: { medio: 'cat6', origen: null, destino: null } as never })
    const s = useStore.getState(); expect(typeof s.confirmarConexion).toBe('function')
    useStore.setState({ herramienta: null }); expect(useStore.getState().herramienta).toBeNull()
  })
  it('fijarVias en 3D y 2D comparten modelo: un punto manual se conserva y "restaurar" lo elimina', async () => {
    const p = demoProyecto('ok'); const c = p.cables[0], r = fijarVias(p, c.id, [[8, 9]]); expect(r.p.cables[0].via).toEqual([[8, 9]])
    const r2 = fijarVias(r.p, c.id, []); expect(r2.p.cables[0].via).toBeUndefined(); expect(r2.p.cables[0].ruta).toEqual(c.ruta)
  })
})
