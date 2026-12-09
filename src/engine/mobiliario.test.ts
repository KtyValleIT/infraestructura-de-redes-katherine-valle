import { describe, it, expect } from 'vitest'
import { demoProyecto } from './demo'
import { proyectoBlanco } from './lienzo'
import { presupuesto, metricasRack } from './calc'
import { mapaWifi } from './wifi'
import { serializar, deserializar } from './persist'
import { plantaDe } from './planta'
import { conMobiliario, advertencias, agregarMueble, moverMueble, rotarMueble, quitarMueble, colorearMuros, murosAfectados, regenerarAmbiente, regenerarTodo, huellaMueble } from './mobiliario'
import { SIN_FALLAS } from './simulacion'
import { useStore } from '../store'

const demo = () => demoProyecto('ok')
describe('mobiliario referencial (9.3.1b)', () => {
  it('es determinista, idempotente y sin interferencias en el proyecto demo', () => {
    const a = conMobiliario(demo()), b = conMobiliario(demo())
    expect(a.mobiliario!.length).toBeGreaterThan(20); expect(JSON.stringify(a.mobiliario)).toBe(JSON.stringify(b.mobiliario)); expect(conMobiliario(a)).toBe(a)
    a.mobiliario!.forEach(m => expect(advertencias(a, m), `${m.id} ${m.tipo}`).toEqual([]))
  })
  it('se adapta a proyectos de otras dimensiones y reparte por tipo de ambiente', () => {
    for (const [w, d] of [[12, 8], [30, 20]] as const) { const p = conMobiliario(proyectoBlanco(w, d)); p.mobiliario!.forEach(m => expect(advertencias(p, m)).toEqual([])); expect(p.mobiliario!.every(m => m.auto && m.ambId)).toBe(true) }
    const q = conMobiliario(demo()), amb = (u: string) => plantaDe(q, 1).ambientes.find(a => a.uso === u)!, de = (u: string) => q.mobiliario!.filter(m => m.ambId === amb(u).id).map(m => m.tipo)
    expect(de('reuniones')).toEqual(expect.arrayContaining(['mesaReuniones', 'silla'])); expect(de('recepcion')).toContain('mostrador'); expect(de('telecom')).toContain('mesaTecnica')
  })
  it('no toca la infraestructura técnica: presupuesto, inventario, WiFi y racks idénticos', () => {
    const a = demo(), b = conMobiliario(demo())
    expect(presupuesto(b).total).toBe(presupuesto(a).total); expect(b.dispositivos).toEqual(a.dispositivos); expect(b.cables).toEqual(a.cables); expect(b.racks).toEqual(a.racks)
    expect(mapaWifi(b, SIN_FALLAS, 1, '5')).toEqual(mapaWifi(a, SIN_FALLAS, 1, '5')); a.racks.forEach((r, i) => expect(metricasRack(b, b.racks[i])).toEqual(metricasRack(a, r)))
  })
  it('agregar, mover, rotar, quitar y advertencias', () => {
    const p = conMobiliario(demo()), n0 = p.mobiliario!.length
    const r = agregarMueble(p, 'sofa', 1, 0.2, 0.2); expect(r.avisos.join()).toMatch(/fuera|muro/)
    const q = agregarMueble(p, 'plantaM', 1, 8, 0.6); expect(q.p.mobiliario!.length).toBe(n0 + 1)
    const m = moverMueble(q.p, q.id, 3.1, 4.2).mobiliario!.find(x => x.id === q.id)!; expect(m.x).toBe(3.0); expect(m.z).toBe(4.25)
    const rot = rotarMueble(q.p, q.id).mobiliario!.find(x => x.id === q.id)!; expect(rot.rot).toBe(90); expect(huellaMueble({ ...rot, tipo: 'mostrador' }).w).toBeCloseTo(0.65)
    expect(quitarMueble(q.p, q.id).mobiliario!.length).toBe(n0)
  })
  it('el color es solo visual: no cambia el material y respeta alcance, reinicio y persistencia', () => {
    const p = conMobiliario(demo()), pl = plantaDe(p, 1), id = pl.muros[0].id
    const c = colorearMuros(p, [id], '#aabbcc'), m = plantaDe(c, 1).muros.find(x => x.id === id)!
    expect(m.color).toBe('#AABBCC'); expect(m.material).toBe(pl.muros[0].material); expect(presupuesto(c).total).toBe(presupuesto(p).total)
    expect(colorearMuros(p, [id], 'rojo')).toBe(p)
    expect(murosAfectados(p, id, 'muro')).toEqual([id]); expect(murosAfectados(p, id, 'piso').length).toBe(pl.muros.length); expect(murosAfectados(p, id, 'ambiente').length).toBeGreaterThanOrEqual(1)
    expect(plantaDe(colorearMuros(c, [id], null), 1).muros.find(x => x.id === id)!.color).toBeUndefined()
    const g = deserializar(serializar(c, 'ok'))!.p; expect(plantaDe(g, 1).muros.find(x => x.id === id)!.color).toBe('#AABBCC'); expect(g.mobiliario).toEqual(c.mobiliario)
  })
  it('tres niveles de ambientación: más densidad, sin interferencias y usando muchos tipos de la biblioteca', () => {
    for (const mk of [() => demoProyecto('ok'), () => proyectoBlanco(14, 9), () => proyectoBlanco(32, 18)]) {
      const n = (['minimalista', 'profesional', 'completa'] as const).map(nv => { const p = conMobiliario({ ...mk(), mobNivel: nv }); p.mobiliario!.forEach(m => expect(advertencias(p, m), `${nv} ${m.id} ${m.tipo}`).toEqual([])); return p.mobiliario!.length })
      expect(n[0]).toBeLessThan(n[1]); expect(n[1]).toBeLessThan(n[2])
    }
    const d = conMobiliario(demoProyecto('ok')), g = conMobiliario({ ...proyectoBlanco(32, 18) }), big = g.mobiliario!
    expect(new Set(d.mobiliario!.map(m => m.tipo)).size).toBeGreaterThanOrEqual(18); expect(new Set(big.map(m => m.tipo)).size).toBeGreaterThanOrEqual(12)
    expect(big.some(m => m.tipo === 'mesaReuniones') && big.some(m => m.tipo === 'sofa') && big.some(m => m.tipo === 'estacionGrupo')).toBe(true) // espacio indefinido grande: zonas colaborativas, estar y puestos neutros
  })
  it('regenerar todo con otro nivel conserva los muebles manuales y no toca lo técnico', () => {
    const p = conMobiliario(demoProyecto('ok')), e = agregarMueble(p, 'plantaL', 1, 9.5, 5.5).p, r = regenerarTodo(e, 'completa')
    expect(r.mobNivel).toBe('completa'); expect(r.mobiliario!.some(m => m.id === 'MOB-1')).toBe(true); expect(r.mobiliario!.length).toBeGreaterThan(e.mobiliario!.length); expect(r.dispositivos).toBe(e.dispositivos); expect(r.cables).toBe(e.cables)
  })
  it('regenerar un ambiente solo cambia su ambientación', () => {
    const p = conMobiliario(demo()), a = plantaDe(p, 1).ambientes.find(x => x.uso === 'reuniones')!, e = agregarMueble(p, 'papelero', 1, 5, 5).p
    const r = regenerarAmbiente(e, a.id); expect(r.dispositivos).toBe(e.dispositivos); expect(r.mobiliario!.filter(m => m.ambId !== a.id)).toEqual(e.mobiliario!.filter(m => m.ambId !== a.id))
  })
  it('store: la edición entra en deshacer y los cambios técnicos no regeneran ni borran mobiliario', () => {
    const s = useStore.getState(); const n0 = s.p.mobiliario!.length
    useStore.setState({ herramienta: 'mobiliario', editar: true, mobTipo: 'plantaL' }); useStore.getState().colocar(1, 9.5, 0.7)
    const n1 = useStore.getState().p.mobiliario!.length; expect(n1).toBe(n0 + 1)
    const id = useStore.getState().sel!; useStore.getState().quitarMob(id); expect(useStore.getState().p.mobiliario!.length).toBe(n0); useStore.getState().undo(); expect(useStore.getState().p.mobiliario!.length).toBe(n1)
    const antes = JSON.stringify(useStore.getState().p.mobiliario); useStore.getState().colorMuros(plantaDe(useStore.getState().p, 1).muros[0].id, '#112233', 'piso'); expect(JSON.stringify(useStore.getState().p.mobiliario)).toBe(antes)
  })
})
