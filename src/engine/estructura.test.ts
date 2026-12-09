import { describe, it, expect, beforeEach } from 'vitest'
import { useStore } from '../store'
import { demoProyecto } from './demo'
import { SIN_FALLAS } from './simulacion'
import { agregarMuro, agregarAbertura, agregarAmbiente, editarMuro, plantaDe, largoMuro } from './planta'
import { altoInterior, cotaPiso, losaDe, cambiarAlturaPiso, validarAltura } from './alturas'
import { apsDe, consulta, mapaWifi, paramsDe, rssi, espesorVisual } from './wifi'
import { presupuesto, largoCanal, largoPermanente } from './calc'
import { serializar, deserializar } from './persist'
import { validar, resumen } from './validate'

const S = () => useStore.getState()
beforeEach(() => useStore.setState({ p: demoProyecto('ok'), past: [], future: [], fallas: SIN_FALLAS, sel: null, piso: 2 }))
const AP = () => apsDe(S().p, 2)[0]
const dbm = (x: number, z: number) => rssi(S().p, AP(), x, z, paramsDe(S().p), '2.4').dbm
const muroNuevo = (x1: number, z1: number, x2: number, z2: number) => { const r = agregarMuro(S().p, 2, x1, z1, x2, z2); useStore.setState({ p: r.p }); return r.id }

describe('Etapa 7.2: edición de muros', () => {
  it('edita largo, posición, orientación y altura; valida límites y dimensiones', () => {
    const id = muroNuevo(8, 3, 8, 9), p0 = S().p
    expect(S().editarMuro(id, { largo: 4 })).toBeNull()
    const m = plantaDe(S().p, 2).muros.find(x => x.id === id)!; expect(largoMuro(m)).toBeCloseTo(4, 5)
    expect(S().editarMuro(id, { orient: 'h', x1: 5, z1: 5 })).toBeNull(); const h = plantaDe(S().p, 2).muros.find(x => x.id === id)!; expect(h.z1).toBe(h.z2); expect(h.x2).toBeCloseTo(9, 5)
    expect(S().editarMuro(id, { largo: 0 })).toMatch(/positivo/); expect(S().editarMuro(id, { largo: -2 })).toMatch(/positivo/)
    expect(S().editarMuro(id, { largo: 100 })).toMatch(/fuera del edificio/)
    expect(S().editarMuro(id, { alto: 5 })).toMatch(/altura interior/); expect(S().editarMuro(id, { alto: 0 })).toMatch(/positiva/)
    expect(S().p).not.toBe(p0) // los intentos inválidos no cambian el proyecto (solo los dos cambios válidos)
    expect(plantaDe(S().p, 2).muros.find(x => x.id === id)!.x1).toBe(5)
  })
  it('una puerta que ya no cabe impide acortar el muro', () => {
    const id = muroNuevo(10, 2, 10, 8); useStore.setState({ p: agregarAbertura(S().p, 2, 10, 5, 'puerta').p })
    expect(S().editarMuro(id, { largo: 1 })).toMatch(/no cabe/)
  })
  it('deshacer y rehacer restauran el muro', () => {
    const id = muroNuevo(8, 3, 8, 9); S().editarMuro(id, { largo: 3 }); expect(largoMuro(plantaDe(S().p, 2).muros.find(x => x.id === id)!)).toBeCloseTo(3, 5)
    S().undo(); expect(largoMuro(plantaDe(S().p, 2).muros.find(x => x.id === id)!)).toBeCloseTo(6, 5)
    S().redo(); expect(largoMuro(plantaDe(S().p, 2).muros.find(x => x.id === id)!)).toBeCloseTo(3, 5)
  })
  it('el espesor visual depende del material y no es un campo del muro', () => {
    const id = muroNuevo(8, 3, 8, 9), m = plantaDe(S().p, 2).muros.find(x => x.id === id)!
    expect('espesor' in m).toBe(false); expect(espesorVisual(m)).toBe(0.1); expect(espesorVisual({ ...m, material: 'hormigon' })).toBeGreaterThan(espesorVisual(m))
  })
})

describe('Etapa 7.2: WiFi con alturas (media altura)', () => {
  it('una división de media altura no atenúa si la trayectoria pasa por encima, y un muro completo sí', () => {
    const a = AP(), x = a.x + 8, z = a.z, base = dbm(x, z)
    const cerca = muroNuevo(a.x + 1.5, a.z - 4, a.x + 1.5, a.z + 4)            // cerca del AP: la señal va alta
    const completo = dbm(x, z); expect(base - completo).toBeCloseTo(3, 1)
    expect(S().editarMuro(cerca, { alto: 1.2 })).toBeNull(); expect(dbm(x, z)).toBeCloseTo(base, 5) // pasa por encima
    S().editarMuro(cerca, { alto: null }); expect(base - dbm(x, z)).toBeCloseTo(3, 1)
    const lejos = muroNuevo(a.x + 7.5, a.z - 4, a.x + 7.5, a.z + 4)           // junto al receptor: la señal ya bajó a ~1 m
    S().editarMuro(cerca, { alto: 1.2 }); const conLejos = dbm(x, z)
    S().editarMuro(lejos, { alto: 1.2 }); expect(base - dbm(x, z)).toBeGreaterThan(2.5)
    expect(conLejos).toBeLessThan(base + 1e-9)
  })
  it('mapa, consulta puntual y auditoría usan el mismo cálculo con muros editados', () => {
    const a = AP(), id = muroNuevo(a.x + 3, a.z - 6, a.x + 3, a.z + 6); S().editarMuro(id, { alto: 1.2 })
    const m = mapaWifi(S().p, SIN_FALLAS, 2, '2.4'), i = Math.floor((a.x + 6) / m.cell), j = Math.floor(a.z / m.cell)
    expect(m.rssi[j * m.nx + i]).toBeCloseTo(consulta(S().p, SIN_FALLAS, 2, '2.4', (i + 0.5) * m.cell, (j + 0.5) * m.cell).mejor!.dbm, 3)
    const h = validar(S().p).find(x => x.codigo === 'WIFI-COB-P2')!; expect(h.calculado).toBeCloseTo(Math.min(mapaWifi(S().p, SIN_FALLAS, 2, '2.4').aceptable, mapaWifi(S().p, SIN_FALLAS, 2, '5').aceptable), 5)
  })
})

describe('Etapa 7.2: altura de cada piso', () => {
  it('valores predeterminados coherentes con proyectos anteriores (sin pisos)', () => {
    const p = S().p; expect(p.pisos).toBeUndefined(); expect(altoInterior(p, 1)).toBe(2.7); expect(losaDe(p, 1)).toBe(0.3); expect(cotaPiso(p, 1)).toBe(0); expect(cotaPiso(p, 2)).toBeCloseTo(3, 9)
  })
  it('valida rangos y el rack del piso', () => {
    const p = S().p; expect(validarAltura(p, 1, 1.5, 0.3)).toMatch(/entre/); expect(validarAltura(p, 1, 3, 5)).toMatch(/separación/); const alto = { ...p, racks: p.racks.map(r => ({ ...r, uTotal: 60 })) }; expect(validarAltura(alto, 1, 2.5, 0.3)).toMatch(/rack/); expect(validarAltura(p, 1, 3, 0.3)).toBeNull()
  })
  it('sube los pisos superiores, recalcula solo los cables afectados y actualiza longitudes, presupuesto y auditoría', () => {
    const p = S().p, c1 = p.cables.find(c => c.id === 'CBL-P01-PC1')!, c2 = p.cables.find(c => c.id === 'CBL-P02-PC1')!, pr0 = presupuesto(p).total
    const r = cambiarAlturaPiso(p, 2, 3.5, 0.3); expect(r.error).toBeUndefined()
    expect(r.p.cables.find(c => c.id === 'CBL-P01-PC1')).toBe(c1) // piso 1 intacto: misma referencia
    const n2 = r.p.cables.find(c => c.id === 'CBL-P02-PC1')!; expect(largoCanal(n2)).toBeGreaterThan(largoCanal(c2)); expect(n2.reservaM).toBe(c2.reservaM); expect(n2.patchM).toBe(c2.patchM)
    expect(presupuesto(r.p).total).toBeGreaterThan(pr0); expect(r.cablesAfectados).toBeGreaterThan(0)
    const piso1 = cambiarAlturaPiso(p, 1, 3.2, 0.3).p; expect(cotaPiso(piso1, 2)).toBeCloseTo(3.5, 9); expect(largoPermanente(piso1.cables.find(c => c.id === 'CBL-P01-PC1')!)).toBeCloseTo(largoPermanente(c1) + 1, 5)
  })
  it('cancelar no cambia nada; aplicar, deshacer y rehacer', () => {
    const p0 = S().p; cambiarAlturaPiso(S().p, 1, 3.2, 0.3); expect(S().p).toBe(p0) // la vista previa es pura
    expect(S().cambiarAltura(1, 1.0, 0.3)).toMatch(/entre/); expect(S().p).toBe(p0)
    expect(S().cambiarAltura(1, 3.2, 0.3)).toBeNull(); expect(altoInterior(S().p, 1)).toBe(3.2)
    S().undo(); expect(S().p).toBe(p0); S().redo(); expect(altoInterior(S().p, 1)).toBe(3.2)
  })
  it('la cobertura entre pisos y el muro completo siguen la nueva altura', () => {
    const a = AP(), antes = rssi(S().p, a, a.x, a.z, paramsDe(S().p), '2.4', 1).dist; S().cambiarAltura(1, 3.5, 0.3)
    expect(rssi(S().p, a, a.x, a.z, paramsDe(S().p), '2.4', 1).dist).toBeGreaterThan(antes)
    const id = muroNuevo(8, 3, 8, 9); S().cambiarAltura(2, 3, 0.3); S().editarMuro(id, { alto: 2.9 }); S().cambiarAltura(2, 2.6, 0.3)
    expect(plantaDe(S().p, 2).muros.find(m => m.id === id)!.alto).toBeUndefined() // se ajustó a la altura del piso (queda completo)
  })
  it('serialización: conserva alturas y acepta proyectos antiguos', () => {
    S().cambiarAltura(2, 3.1, 0.4); const r = deserializar(serializar(S().p, 'ok'))!; expect(r).not.toBeNull(); expect(altoInterior(r.p, 2)).toBe(3.1)
    const viejo = JSON.parse(serializar(demoProyecto('ok'), 'ok')); delete viejo.p.pisos; const v = deserializar(JSON.stringify(viejo))!; expect(v).not.toBeNull(); expect(altoInterior(v.p, 1)).toBe(2.7)
  })
})

describe('Etapa 7.2: presupuesto solo de la instalación de red', () => {
  it('muros, puertas, ventanas y ambientes no cambian presupuesto ni inventario', () => {
    const p0 = S().p, t0 = presupuesto(p0), n0 = p0.dispositivos.length, c0 = p0.cables.length
    muroNuevo(8, 3, 8, 9); let q = S().p; q = agregarAbertura(q, 2, 8, 6, 'puerta').p; q = agregarAbertura(q, 2, 8, 4, 'ventana').p; q = agregarAmbiente(q, 2, 1, 1, 5, 5).p
    const t1 = presupuesto(q); expect(t1.total).toBe(t0.total); expect(t1.lineas.length).toBe(t0.lineas.length); expect(q.dispositivos.length).toBe(n0); expect(q.cables.length).toBe(c0)
    expect(t1.lineas.some(l => /muro|puerta|ventana|ambiente/i.test(l.desc))).toBe(false)
  })
  it('el resumen de la auditoría sigue disponible con alturas editadas', () => { S().cambiarAltura(1, 3.2, 0.3); expect(resumen(validar(S().p)).total).toBeGreaterThan(0) })
})
