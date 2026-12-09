import { describe, it, expect } from 'vitest'
import { demoProyecto } from './demo'
import { generar } from './generar'
import { parseReq } from './requerimientos'
import { colisiones, mover, holgura, inicial, ubicarEnPiso, puedeCerrar, objetivos, apuntar, rayoCaja, RADIO } from './caminar'
import { plantaDe } from './planta'
import { rectDe, conMobiliario } from './mobiliario'
import { useStore } from '../store'

const demo = conMobiliario(demoProyecto('ok'))
const otro = conMobiliario(generar(parseReq('red para una oficina de un piso con 12 trabajadores, 10 computadores, dos cámaras y dos access points, sala de servidores'), 'equilibrado'))
const proyectos = [['demo', demo], ['otro', otro]] as const

describe('recorrido en primera persona: colisiones', () => {
  for (const [n, p] of proyectos) it(`posición inicial libre en todos los pisos (${n})`, () => {
    const pisos = Math.max(...p.dispositivos.map(d => d.piso), 1)
    for (let k = 1; k <= pisos; k++) { const c = colisiones(p, k, {}, true), s = inicial(p, k, c); expect(holgura(c, s.x, s.z)).toBeGreaterThanOrEqual(0.6 - 1e-9) }
  })
  it('un muro detiene el avance y se desliza en diagonal', () => {
    const c = colisiones(demo, 1, {}, true), s = inicial(demo, 1, c), L = c.limites
    let [x, z] = [s.x, s.z]; for (let i = 0; i < 400; i++) [x, z] = mover(c, x, z, 0.1, 0); expect(x).toBeLessThan(L[2]) // nunca sale del edificio
    const z0 = z; for (let i = 0; i < 20; i++) [x, z] = mover(c, x, z, 0.1, 0.1)
    expect(z).toBeGreaterThan(z0 - 1e-9) // la componente paralela se conserva (desliza) o el obstáculo la frena, pero no retrocede
  })
  it('pasos grandes (Shift o caída de fotogramas) no atraviesan muros', () => {
    const c = colisiones(demo, 1, {}, true), s = inicial(demo, 1, c)
    for (const ang of [0, 1, 2, 3, 4, 5]) { let [x, z] = [s.x, s.z]; for (let i = 0; i < 30; i++) [x, z] = mover(c, x, z, Math.cos(ang) * 1.5, Math.sin(ang) * 1.5); expect(holgura(c, x, z)).toBeGreaterThanOrEqual(-0.02); expect(x).toBeGreaterThan(c.limites[0]); expect(x).toBeLessThan(c.limites[2]); expect(z).toBeGreaterThan(c.limites[1]); expect(z).toBeLessThan(c.limites[3]) }
  })
  it('puerta cerrada bloquea y abierta deja pasar; no se cierra sobre el visitante', () => {
    const pl = plantaDe(demo, 1), ab = pl.aberturas.find(a => a.tipo === 'puerta' && pl.muros.find(k => k.id === a.muroId)?.tipo === 'interior')!, m = pl.muros.find(k => k.id === ab.muroId)!
    const cer = colisiones(demo, 1, {}, true), abi = colisiones(demo, 1, { [ab.id]: true }, true), q = abi.puertas.find(x => x.id === ab.id)!
    const [cx, cz] = q.centro, horiz = Math.abs(m.z2 - m.z1) < 1e-6
    const recorre = (c: typeof cer) => { let [x, z] = horiz ? [cx, cz - 1.2] : [cx - 1.2, cz]; for (let i = 0; i < 60; i++) [x, z] = mover(c, x, z, horiz ? 0 : 0.05, horiz ? 0.05 : 0); return horiz ? z : x }
    const fin = (v: number) => v - (horiz ? cz : cx)
    expect(fin(recorre(cer))).toBeLessThan(0); expect(fin(recorre(abi))).toBeGreaterThan(0.5)
    expect(puedeCerrar(q, cx, cz)).toBe(false); expect(puedeCerrar(q, cx + (horiz ? 0 : 3), cz + (horiz ? 3 : 0))).toBe(true)
  })
  it('el mobiliario colisiona solo con su capa visible', () => {
    const m = demo.mobiliario?.find(k => k.piso === 1 && k.tipo !== 'plantaS'); expect(m).toBeTruthy()
    const r = rectDe(m!), cx = (r[0] + r[2]) / 2, cz = (r[1] + r[3]) / 2
    expect(holgura(colisiones(demo, 1, {}, true), cx, cz)).toBeLessThan(0); expect(colisiones(demo, 1, {}, false).rects.length).toBeLessThan(colisiones(demo, 1, {}, true).rects.length)
  })
  it('racks y equipos de piso son sólidos; AP y cámaras no', () => {
    const r = demo.racks[0], c = colisiones(demo, r.piso, {}, true); expect(holgura(c, r.x, r.z)).toBeLessThan(0)
    const sinAp = { ...demo, dispositivos: demo.dispositivos.filter(d => !/^ap/i.test(d.modeloId) && !d.id.includes('CAM')) }
    expect(colisiones(sinAp, r.piso, {}, true).rects.length).toBe(c.rects.length) // AP y cámaras no aportan obstáculos
  })
  it('cambio de piso: ubica en un punto libre', () => {
    const c2 = colisiones(demo, 2, {}, true), q = ubicarEnPiso(demo, 2, c2, 3, 3, 0); expect(holgura(c2, q.x, q.z)).toBeGreaterThanOrEqual(0.45 - 1e-9)
  })
  it('la mira distingue objetivos y los muros los ocultan', () => {
    const r = demo.racks[0], c = colisiones(demo, r.piso, {}, true), ob = objetivos(demo, r.piso, c, 0.04445)
    const h = apuntar(ob, c, [r.x, 0.8, r.z + 1.8], [0, 0, -1], 2.7); expect(h?.tipo === 'rack' || (h?.tipo === 'equipo' && h.rackId === r.id)).toBe(true)
    expect(rayoCaja([0, 0, 0], [1, 0, 0], [2, -1, -1, 3, 1, 1])).toBeCloseTo(2); expect(rayoCaja([0, 0, 0], [-1, 0, 0], [2, -1, -1, 3, 1, 1])).toBeNull()
  })
  it('no modifica el proyecto (solo lectura)', () => { const antes = JSON.stringify(demo); colisiones(demo, 1, {}, true); inicial(demo, 1, colisiones(demo, 1, {}, true)); expect(JSON.stringify(demo)).toBe(antes); expect(RADIO).toBeGreaterThan(0) })
})
describe('recorrido: entrar y salir', () => {
  it('restaura capas, muros, explosión y selección sin tocar el proyecto', () => {
    const s = useStore.getState(); useStore.setState({ explosion: 0.5, modoMuros: 'transparentes', sel: null, ver3d: [2] }); s.capa('xray')
    const p0 = useStore.getState().p, antes = JSON.stringify({ c: useStore.getState().capas, m: useStore.getState().modoMuros, e: useStore.getState().explosion, v: useStore.getState().ver3d })
    useStore.getState().entrarRec(); const d = useStore.getState()
    expect(d.rec.on && d.modoMuros === 'solidos' && d.explosion === 0 && d.capas.cielo && d.capas.mobiliario && !d.capas.xray && d.ver3d.length === 0).toBe(true)
    useStore.getState().salirRec(); const q = useStore.getState()
    expect(JSON.stringify({ c: q.capas, m: q.modoMuros, e: q.explosion, v: q.ver3d })).toBe(antes); expect(q.p).toBe(p0); expect(q.rec.on).toBe(false)
  })
})
