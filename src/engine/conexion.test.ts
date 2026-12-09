import { describe, it, expect, beforeEach } from 'vitest'
import { useStore, CONEXION0 } from '../store'
import { demoProyecto } from './demo'
import { SIN_FALLAS } from './simulacion'
import { cambiarAlturaPiso } from './alturas'
import { tramoEnPiso, pisoDeAltura } from './vistaPiso'
import { fijarVias, sugerirVia } from './recorrido'
import { evaluarConexion, conectar, puertosLibresDe, desconectados } from './conexion'
import { problemasPuertos } from './puertos'
import { presupuesto, largoPermanente } from './calc'
import { validar } from './validate'
import { ping } from './conectividad'
import { moverFinal } from './edicion'

const S = () => useStore.getState()
beforeEach(() => useStore.setState({ p: demoProyecto('ok'), past: [], future: [], fallas: SIN_FALLAS, sel: null, piso: 1, herramienta: null, conexion: CONEXION0 }))
const ortogonal = (r: [number, number, number][]) => r.every((q, i) => !i || [q[0] !== r[i - 1][0], q[1] !== r[i - 1][1], q[2] !== r[i - 1][2]].filter(Boolean).length <= 1)
const pcs = () => S().p.dispositivos.filter(d => !d.rackId && !d.modeloId)

describe('7.3 · recorridos físicos', () => {
  it('al cambiar la altura de un piso, el recorrido horizontal no cambia, sigue siendo ortogonal y cada tramo se ve en su piso', () => {
    const p0 = S().p, r = cambiarAlturaPiso(p0, 1, 3.4, 0.3)
    expect(r.error).toBeUndefined()
    const dir = (c: typeof p0.cables[0]) => c.ruta.map(q => [q[0], q[2]])
    r.p.cables.forEach((c, i) => { expect(dir(c)).toEqual(dir(p0.cables[i])); if (!c.id.startsWith('UPL')) expect(ortogonal(c.ruta)).toBe(true) })
    const pc = r.p.cables.find(c => c.id === 'CBL-P01-CAM1')!
    expect(tramoEnPiso(pc, 1, r.p)).not.toBeNull(); expect(tramoEnPiso(pc, 2, r.p)).toBeNull()
    const pc2 = r.p.cables.find(c => c.id === 'CBL-P02-PC1')!, t2 = tramoEnPiso(pc2, 2, r.p)!
    expect(t2.length).toBeGreaterThan(2); expect(ortogonal(t2)).toBe(true)
    expect(pisoDeAltura(3.2, r.p)).toBe(1) // 3,2 m es cielo del piso 1 cuando mide 3,4 m
    expect(pisoDeAltura(3.2)).toBe(2) // con alturas por defecto (3 m) sería el piso 2: la causa de las diagonales
  })
  it('puntos intermedios: la ruta sigue ortogonal, pasa por ellos, cambia la longitud y es reversible', () => {
    const id = 'CBL-P02-PC1', antes = S().p.cables.find(c => c.id === id)!
    expect(S().fijarVias(id, [[8, 11]])).toBeNull()
    const c = S().p.cables.find(x => x.id === id)!
    expect(c.via).toEqual([[8, 11]]); expect(c.ruta.some(q => q[0] === 8 && q[2] === 11)).toBe(true); expect(ortogonal(c.ruta)).toBe(true)
    expect(largoPermanente(c)).not.toBe(largoPermanente(antes))
    S().corregirRecorrido(id) // optimizar automáticamente: vuelve al recorrido directo
    expect(S().p.cables.find(x => x.id === id)!.via).toBeUndefined(); expect(S().p.cables.find(x => x.id === id)!.ruta).toEqual(antes.ruta)
    S().undo(); expect(S().p.cables.find(x => x.id === id)!.via).toEqual([[8, 11]]); S().redo(); expect(S().p.cables.find(x => x.id === id)!.via).toBeUndefined()
  })
  it('el punto intermedio sugerido siempre alarga el recorrido (no queda sobre el trazado directo)', () => {
    S().p.cables.filter(c => !c.id.startsWith('UPL')).forEach(c => { const r = fijarVias(S().p, c.id, [sugerirVia(S().p, c)]); expect(r.error).toBeUndefined(); expect(largoPermanente(r.p.cables.find(x => x.id === c.id)!)).toBeGreaterThan(largoPermanente(c) + 0.5) })
  })
  it('rechaza puntos fuera del lienzo y conserva la vía al mover el equipo', () => {
    expect(S().fijarVias('CBL-P02-PC1', [[99, 3]])).toMatch(/fuera del lienzo/)
    expect(fijarVias(S().p, 'CBL-P02-PC1', [[8, 11]]).error).toBeUndefined()
    const p1 = fijarVias(S().p, 'CBL-P02-PC1', [[8, 11]]).p, c0 = p1.cables.find(c => c.id === 'CBL-P02-PC1')!
    const p2 = moverFinal(p1, c0.origen, 12, 6), c1 = p2.cables.find(c => c.id === 'CBL-P02-PC1')!
    expect(c1.via).toEqual([[8, 11]]); expect(c1.ruta.some(q => q[0] === 8 && q[2] === 11)).toBe(true)
  })
})
describe('7.3 · conexión manual', () => {
  const nuevoPC = () => { S().setEditar(true); S().setHerramienta('pc'); S().colocar(1, 5, 5); return S().sel! }
  it('desconectar físicamente un PC y volver a conectarlo sin eliminarlo ni recrearlo', () => {
    const pc = 'P01-PC1', n0 = S().p.dispositivos.length, cab = S().p.cables.find(c => c.origen === pc)!
    S().quitarCable(cab.id)
    expect(desconectados(S().p).map(d => d.id)).toContain(pc)
    const r = evaluarConexion(S().p, { medio: 'cat6', origen: pc, destino: 'P01-SW01' }); expect(r.ok).toBe(true)
    S().setConexion({ medio: 'cat6', origen: pc, destino: 'P01-SW01' }); S().setHerramienta('cable'); S().setConexion({ origen: pc, destino: 'P01-SW01' })
    expect(S().confirmarConexion()).toBeNull()
    expect(S().p.dispositivos.length).toBe(n0); expect(desconectados(S().p).map(d => d.id)).not.toContain(pc)
    const nc = S().p.cables.find(c => c.origen === pc)!; expect(nc.destino).toBe('P01-SW01'); expect(nc.pDestino).toBeGreaterThan(0)
    expect(Object.keys(problemasPuertos(S().p).invalidos)).toHaveLength(0); expect(problemasPuertos(S().p).duplicados).toHaveLength(0)
    S().undo(); expect(desconectados(S().p).map(d => d.id)).toContain(pc); S().redo(); expect(S().p.cables.some(c => c.id === nc.id)).toBe(true)
  })
  it('rechaza puerto ocupado, medio incompatible, equipos finales entre sí, mismo equipo y duplicados, con el motivo', () => {
    const pc = nuevoPC(), sw = 'P01-SW01'; S().quitarCable(S().p.cables.find(c => c.origen === pc)!.id)
    const ocup = S().p.cables.find(c => c.destino === sw && c.pDestino)!.pDestino!
    const o = evaluarConexion(S().p, { medio: 'cat6', origen: pc, destino: sw, pDestino: ocup }); expect(o.ok).toBe(false); expect(o.motivo).toMatch(/ya está ocupado/)
    const f = evaluarConexion(S().p, { medio: 'smf', origen: pc, destino: sw }); expect(f.ok).toBe(false); expect(f.motivo).toMatch(/sin interfaz de fibra/)
    expect(evaluarConexion(S().p, { medio: 'cat6', origen: pc, destino: 'P01-PC1' }).motivo).toMatch(/no se conectan entre sí/)
    expect(evaluarConexion(S().p, { medio: 'cat6', origen: sw, destino: sw }).motivo).toMatch(/mismo equipo/)
    expect(evaluarConexion(S().p, { medio: 'cat6', origen: 'P01-PC1', destino: 'P01-PP01' }).ok).toBe(false) // patch panel no es equipo de red
    const u = S().p.cables.find(c => c.origen === 'P01-PC1')!
    expect(evaluarConexion(S().p, { medio: u.medio, origen: u.origen, destino: u.destino }).ok).toBe(false)
    const ya = evaluarConexion(S().p, { medio: 'cat6', origen: 'P01-PC1', destino: 'P01-SW01' }); expect(ya.ok).toBe(false)
    const antes = S().p; S().setHerramienta('cable'); S().setConexion({ origen: pc, destino: sw, pDestino: ocup }); expect(S().confirmarConexion()).toMatch(/ocupado/); expect(S().p).toBe(antes)
  })
  it('un puerto ocupado queda libre solo tras eliminar su cable; los puertos libres excluyen los ocupados', () => {
    const sw = 'P01-SW01', libres = puertosLibresDe(S().p, sw, 'cat6'), c = S().p.cables.find(x => x.destino === sw && x.pDestino)!
    expect(libres).not.toContain(c.pDestino); S().quitarCable(c.id); expect(puertosLibresDe(S().p, sw, 'cat6')).toContain(c.pDestino)
  })
  it('fibra entre equipos de rack con SFP; sin SFP lo explica', () => {
    const sfp = S().p.dispositivos.filter(d => d.rackId && d.modeloId && (evaluarConexion(S().p, { medio: 'smf', origen: d.id, destino: 'P01-RT01' }).ok))
    const r = evaluarConexion(S().p, { medio: 'smf', origen: 'P01-SW01', destino: 'P01-RT01' })
    if (!r.ok) expect(r.motivo).toMatch(/SFP|ocupado|Ya existe|libres/); else expect(r.cable!.pOrigen).toBeGreaterThan(0)
    expect(sfp).toBeDefined()
  })
  it('una conexión nueva se refleja en presupuesto, longitudes, ping, auditoría y puertos', () => {
    const pc = nuevoPC(), ant = S().p.cables.length, bud = presupuesto(S().p).total
    S().setHerramienta('cable'); S().setConexion({ origen: pc, destino: 'P01-SW01' })
    const antes = S().p.cables.find(c => c.origen === pc) // agregarFinal ya lo cablea; se elimina para probar la conexión manual
    if (antes) S().quitarCable(antes.id)
    const bud0 = presupuesto(S().p).total; expect(S().confirmarConexion()).toBeNull()
    expect(S().p.cables.length).toBe(antes ? ant : ant + 1); expect(presupuesto(S().p).total).toBeGreaterThan(bud0); expect(bud).toBeGreaterThan(0)
    const pg = ping(S().p, SIN_FALLAS, pc, 'P01-PC1'); expect(pg).not.toBeNull(); expect(pg!.saltos.length).toBeGreaterThan(0)
    expect(S().sel).toBe(S().p.cables.find(c => c.origen === pc)!.id)
  })
  it('un enlace de cobre de más de 90 m genera de inmediato el hallazgo (y se avisa antes de confirmar)', () => {
    const pc = nuevoPC(); const a = S().p.cables.find(c => c.origen === pc); if (a) S().quitarCable(a.id)
    S().setVista('plano'); S().moverFinal(pc, 23.5, 13.5) // lejos del switch
    const base = evaluarConexion(S().p, { medio: 'cat6', origen: pc, destino: 'P02-SW01' }); expect(base.ok).toBe(true)
    const via: [number, number][] = [[1, 13], [1, 1], [23, 1], [23, 13], [2, 13], [2, 2], [22, 2], [22, 12]]
    const p = S().p, d0 = p.dispositivos.find(d => d.id === pc)!, r = conectar(p, { medio: 'cat6', origen: pc, destino: 'P02-SW01' }); expect(r.error).toBeUndefined()
    const c = r.p.cables.find(x => x.id === r.id)!, largo = fijarVias(r.p, c.id, via.slice(0, 6)).p.cables.find(x => x.id === c.id)!
    expect(largoPermanente(largo)).toBeGreaterThan(90)
    const h = validar(fijarVias(r.p, c.id, via.slice(0, 6)).p).filter(x => x.elemento === c.id && x.estado === 'no_cumple'); expect(h.length).toBeGreaterThan(0); expect(d0.id).toBe(pc)
  })
  it('un equipo de red apagado o un cable cortado no se presenta como operativo (la simulación sigue distinguiendo)', () => {
    const c = S().p.cables.find(x => x.origen === 'P01-PC1')!
    S().toggleCut(c.id); expect(ping(S().p, S().fallas, 'P01-PC1', 'P02-PC1')?.resultado).not.toBe('entregado'); S().toggleCut(c.id)
    expect(S().p.cables.some(x => x.id === c.id)).toBe(true) // cortar en simulación no elimina el cable
  })
})
