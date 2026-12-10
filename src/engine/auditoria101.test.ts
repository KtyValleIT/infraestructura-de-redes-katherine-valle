import { describe, it, expect } from 'vitest'
import { demoProyecto, ruta } from './demo'
import { conPuertos } from './puertos'
import { presupuesto, metricasRack, cargaUPS, autonomiaUPS, largoRuta, BTU_POR_W } from './calc'
import { cubicar, canaletaCompartida, salidas, precioDe, TARIFA_HH } from './cubicacion'
import { conectar } from './conexion'
import { riesgosDe, nivelRiesgo, etiquetaRiesgo } from './riesgos'
import { planBase, programar } from './plan'
import { rssi, ALT_RECEPTOR, AP_BAJO_CIELO, paramsDe, apsDe } from './wifi'
import { modelo } from './catalog'
import { cotaPiso, altoInterior } from './alturas'
import type { Proyecto } from './types'

const base = () => conPuertos(demoProyecto('ok'))
const UH = 0.04445
describe('10.1 enlace interno de rack usa las U reales (no la altura del edificio)', () => {
  it('SW U12 → SW U10 del mismo rack: recorrido = 2 U = 0,0889 m (antes ≈ 3,7 m)', () => {
    const p = base(), a = p.dispositivos.find(d => d.id === 'P01-SW01')!, b = p.dispositivos.find(d => d.id === 'P02-SW01')!
    const r = ruta(a, b, p); expect(r.length).toBe(2); expect(largoRuta(r)).toBeCloseTo(2 * UH, 6)
    // la fórmula anterior: (2,7 − 0,75) + (2,7 − 1,0) = 3,65 m de recorrido vertical por la bandeja del cielo
    expect((altoInterior(p, 1) - 0.75) + (altoInterior(p, 1) - 1.0)).toBeCloseTo(3.65, 6)
  })
  it('conectar dos equipos del mismo rack genera ese recorrido corto', () => {
    const p = base(); const q = { ...p, cables: p.cables.filter(c => !(c.origen === 'P01-SW01' && c.destino === 'P01-RT01') && !(c.origen === 'P02-SW01' && c.destino === 'P01-SW01')) }
    const r = conectar(q, { medio: 'cat6', origen: 'P02-SW01', destino: 'P01-SW01' }); expect(r.error).toBeUndefined()
    const c = r.p.cables.find(x => x.id === r.id)!; expect(largoRuta(c.ruta)).toBeCloseTo(2 * UH, 6)
  })
})
describe('10.1 presupuesto: el caso del switch de $1.900.000', () => {
  it('el incremento histórico se reproduce exacto: 1.900.000 × 1,25 × 1,05 × 1,19 = 2.967.562,5', () => { expect(1900000 * 1.25 * 1.05 * 1.19).toBeCloseTo(2967562.5, 6) })
  it('con el modelo nuevo la mano de obra no depende del precio del equipo: el incremento se desglosa', () => {
    const p = base(), t0 = presupuesto(p)
    const q: Proyecto = { ...p, precios: { 'sw-cisco-9200l': { unit: 1900000, estado: 'cotizado' } }, dispositivos: [...p.dispositivos, { id: 'P01-SW09', modeloId: 'sw-cisco-9200l', piso: 1, x: 2, z: 2, rackId: 'RACK-01', uPos: 20, etiqueta: 'P01-SW09' }] }
    const t1 = presupuesto(q), dEq = 1900000, dKit = 2500, dOrg = 12000, dHH = 1 * TARIFA_HH // 1 equipo montado: kit + organizador + 1 HH
    const dNeto0 = dEq + dKit + dOrg + dHH, conCont = Math.round((t0.equipos + t0.materiales + t0.herramientas + t0.manoObra) * 0.05)
    expect(t1.equipos - t0.equipos).toBe(dEq); expect(t1.materiales - t0.materiales).toBe(dKit + dOrg); expect(t1.manoObra - t0.manoObra).toBe(dHH)
    const esperado = (t0.neto - t0.contingencia + dNeto0) * 1.05; expect(Math.abs(t1.neto - esperado)).toBeLessThanOrEqual(1); void conCont
    expect(t1.total - t0.total).toBeLessThan(2967563); expect(t1.total - t0.total).toBeCloseTo(Math.round(dNeto0 * 1.05 * 1.19), -1)
  })
  it('el total reconcilia: Σ categorías − descuento + contingencia = neto; IVA 19 % redondeado', () => {
    const p = { ...base(), descuentoPct: 10 }, b = presupuesto(p)
    expect(b.descuento).toBe(Math.round((b.equipos + b.materiales) * 0.1))
    const bas = b.equipos + b.materiales + b.herramientas + b.manoObra - b.descuento; expect(b.contingencia).toBe(Math.round(bas * 0.05)); expect(b.neto).toBe(bas + b.contingencia)
    expect(b.iva).toBe(Math.round(b.neto * 0.19)); expect(b.total).toBe(b.neto + b.iva)
    expect(b.lineas.reduce((s, l) => s + l.sub, 0)).toBe(b.neto) // las líneas visibles suman el neto (sin doble conteo)
  })
  it('precio con IVA incluido se convierte a neto: 11.900 con IVA → 10.000 neto', () => { expect(precioDe({ ...base(), precios: { x: { unit: 11900, incluyeIVA: true, estado: 'verificado' } } }, 'x', 1, 'estimado').unit).toBe(10000) })
  it('un precio sin editar queda «referencial»; editado con estado cotizado se refleja', () => {
    const p = base(), it0 = cubicar(p).find(l => l.key === 'sw-ubnt-pro24')!; expect(it0.estado).toBe('referencial')
    const q = { ...p, precios: { 'sw-ubnt-pro24': { unit: 700000, proveedor: 'Proveedor X', fuente: 'cotización 123', fecha: '2026-12-01', estado: 'cotizado' as const } } }
    const it1 = cubicar(q).find(l => l.key === 'sw-ubnt-pro24')!; expect(it1.unit).toBe(700000); expect(it1.estado).toBe('cotizado'); expect(it1.meta?.proveedor).toBe('Proveedor X')
  })
})
describe('10.1 cubicación: cantidades verificadas contra cálculo independiente', () => {
  const p = base(), items = cubicar(p), q = (k: string, sub?: string) => items.find(l => l.key === k && (!sub || l.desc.includes(sub)))
  const dat = p.cables.filter(c => c.medio === 'cat6' && !c.id.startsWith('UPL-'))
  it('cable cat6: base = Σ largo ortogonal; holgura = Σ reserva; merma = 10 % de ambas (redondeo hacia arriba)', () => {
    const base = dat.reduce((s, c) => s + c.ruta.reduce((t, a, i) => (i ? t + Math.abs(a[0] - c.ruta[i - 1][0]) + Math.abs(a[1] - c.ruta[i - 1][1]) + Math.abs(a[2] - c.ruta[i - 1][2]) : 0), 0), 0), hol = dat.reduce((s, c) => s + c.reservaM, 0)
    expect(q('cab:cat6', 'longitud base')!.cant).toBe(Math.ceil(base)); expect(q('cab:cat6', 'holgura')!.cant).toBe(Math.ceil(hol)); expect(q('cab:cat6', 'merma')!.cant).toBe(Math.ceil((base + hol) * 0.1))
    expect(q('cab:cat6', 'merma')!.tipo).toBe('estimado'); expect(q('cab:cat6', 'longitud base')!.tipo).toBe('calculado')
  })
  it('jacks = 1 por enlace horizontal; patch cords de usuario = enlaces; de rack = enlaces + uplinks', () => {
    const hz = dat.length; expect(q('jack6')!.cant).toBe(hz); expect(q('pcUser')!.cant).toBe(hz)
    expect(q('pcRack')!.cant).toBe(hz + p.cables.filter(c => c.id.startsWith('UPL-')).length)
  })
  it('faceplates: simples + 2 × dobles = enlaces (una salida doble = dos enlaces independientes)', () => { const s = salidas(p); expect(s.simples + 2 * s.dobles).toBe(s.enlaces); expect((q('face1')?.cant ?? 0) + 2 * (q('face2')?.cant ?? 0)).toBe(s.enlaces) })
  it('canaleta compartida: dos cables con la misma ruta cuentan UNA vez el tramo horizontal', () => {
    const c0 = dat[0], dup = { ...c0, id: 'DUP' }, a = canaletaCompartida({ ...p, cables: [c0] }), b = canaletaCompartida({ ...p, cables: [c0, dup] })
    expect(b.bandejaM).toBeCloseTo(a.bandejaM, 6); expect(b.bajantesM).toBeCloseTo(a.bajantesM, 6)
    const hor = c0.ruta.reduce((s, r, i) => (i && Math.abs(r[1] - c0.ruta[i - 1][1]) < 1e-9 ? s + Math.abs(r[0] - c0.ruta[i - 1][0]) + Math.abs(r[2] - c0.ruta[i - 1][2]) : s), 0); expect(a.bandejaM).toBeCloseTo(hor, 2)
  })
  it('organizadores: se descuentan los ya instalados como equipo (sin doble conteo)', () => {
    const org = (['org-1u', 'org-2u'] as const).find(id => { try { return modelo(id).categoria === 'organizador' } catch { return false } })
    if (!org) return
    const q2 = { ...p, dispositivos: [...p.dispositivos, { id: 'ORG1', modeloId: org, piso: 1, x: 2, z: 2, rackId: 'RACK-01', uPos: 18, etiqueta: 'ORG1' }] }
    expect(cubicar(q2).find(l => l.key === 'orgH')!.cant).toBe(cubicar(p).find(l => l.key === 'orgH')!.cant - 1)
  })
  it('mano de obra por actividad (HH × tarifa) y herramientas están separadas de los materiales', () => { const b = presupuesto(p); expect(b.manoObra).toBe(items.filter(l => l.cat === 'mano_obra').reduce((s, l) => s + l.sub, 0)); expect(b.herramientas).toBeGreaterThan(0); expect(items.every(l => l.criterio.length > 8)).toBe(true) })
  it('el mobiliario decorativo no entra al presupuesto', () => { const m = { ...p, mobiliario: [{ id: 'm1', tipo: 'sofa' as const, piso: 1, x: 3, z: 3, rot: 0 as const }] }; expect(presupuesto(m).total).toBe(presupuesto(p).total) })
})
describe('10.1 energía, UPS y térmica sin doble conteo', () => {
  const p = base(), r = p.racks[0], m = metricasRack(p, r)
  it('consumo = propio + PoE entregado (una vez); BTU/h solo con la potencia propia', () => {
    const propio = p.dispositivos.filter(d => d.rackId === r.id).reduce((s, d) => s + modelo(d.modeloId).consumoW, 0)
    const poe = p.cables.filter(c => modelo(p.dispositivos.find(d => d.id === c.destino)?.modeloId ?? '')?.categoria === 'switch').reduce((s, c) => s + (p.dispositivos.find(d => d.id === c.origen)?.cargaPoeW ?? 0), 0)
    expect(m.propioW).toBe(propio); expect(m.poeW).toBe(poe); expect(m.consumoW).toBe(propio + poe); expect(m.btuh).toBeCloseTo(propio * 3.412, 6); expect(BTU_POR_W).toBe(3.412)
  })
  it('VA = W / FP(0,9) y autonomía = Wh × 0,8 × 0,9 × 60 / W', () => {
    const u = cargaUPS(p); expect(u.va).toBeCloseTo(u.w / 0.9, 6)
    const wh = p.dispositivos.filter(d => d.rackId && d.modeloId).reduce((s, d) => s + (modelo(d.modeloId).bateriaWh ?? 0), 0); expect(autonomiaUPS(p)).toBeCloseTo((wh * 0.8 * 0.9 * 60) / u.w, 6)
  })
})
describe('10.1 WiFi: piso 1 con AP en el piso 2', () => {
  it('RSSI bajo el AP = Tx − (PL1m + 10·n·log10(d)) − atenuación de entrepiso, con d 3D real', () => {
    const p = base(), ap = apsDe(p, 2)[0], prm = paramsDe(p), hA = cotaPiso(p, 2) + altoInterior(p, 2) - AP_BAJO_CIELO - cotaPiso(p, 1), d = Math.max(1, hA - ALT_RECEPTOR)
    const r = rssi(p, ap, ap.x, ap.z, prm, '5', 1); expect(r.entrepisos).toBe(1); expect(r.dist).toBeCloseTo(d, 6)
    expect(r.dbm).toBeLessThan(rssi(p, ap, ap.x, ap.z, prm, '5', 2).dbm - prm.entrepiso.db['5'] + 8) // pierde la losa y más distancia respecto de su propio piso
    expect(rssi(p, ap, ap.x, ap.z, prm, '5', 2).dbm - r.dbm).toBeGreaterThanOrEqual(prm.entrepiso.db['5'])
  })
})
describe('10.1 riesgos y plan', () => {
  it('nivel = P × I y clasificación', () => { expect(nivelRiesgo({ p: 3, i: 5 })).toBe(15); expect(etiquetaRiesgo(15)).toBe('crítico'); expect(etiquetaRiesgo(10)).toBe('alto'); expect(etiquetaRiesgo(6)).toBe('medio'); expect(etiquetaRiesgo(4)).toBe('bajo') })
  it('la matriz cubre las categorías pedidas y los riesgos del proyecto', () => {
    const rs = riesgosDe(base()); (['tecnico', 'economico', 'plazo', 'seguridad'] as const).forEach(c => expect(rs.some(r => r.categoria === c)).toBe(true))
    ;['altura', 'eléctrico', 'Tropiezos', 'cubicación', 'Retraso'].forEach(w => expect(rs.some(r => r.nombre.includes(w))).toBe(true)); expect(rs.every(r => r.prevencion && r.mitigacion && r.responsable)).toBe(true)
  })
  it('el plan incluye etiquetado, duraciones editables persistentes y sin ciclos', () => {
    const p = base(), t = planBase(p); expect(t.some(x => x.nombre.startsWith('Etiquetado'))).toBe(true); expect(programar(t)).not.toBeNull()
    const q = { ...p, planDias: { T5: 9 } }; expect(planBase(q).find(x => x.id === 'T5')!.dias).toBe(9)
  })
  it('demo Oficina Andes: USW-Pro-24-PoE de 650.000 a 750.000 neto → mano de obra igual, contingencia 319.715, neto 6.714.015, IVA 1.275.663, total 7.989.678', () => {
    const p = demoProyecto('ok'), b0 = presupuesto(p), b1 = presupuesto({ ...p, precios: { 'sw-ubnt-pro24': { unit: 750000, estado: 'cotizado' } } })
    expect(b0.manoObra).toBe(604000); expect(b1.manoObra).toBe(604000)
    expect(b1.contingencia).toBe(319715); expect(b1.neto).toBe(6714015); expect(b1.iva).toBe(1275663); expect(b1.total).toBe(7989678)
  })
})
