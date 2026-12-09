import { describe, it, expect, beforeEach } from 'vitest'
import { useStore } from '../store'
import { demoProyecto } from './demo'
import { SIN_FALLAS } from './simulacion'
import { agregarMuro } from './planta'
import { agregarFinal, quitarElemento } from './edicion'
import { problemasWifi, requiereWifi, apsDe, consulta, estadoAP, mapaWifi, materialDe, paramsDe, rssi, WIFI_DEFAULT } from './wifi'
import { resumen, validar } from './validate'
import { serializar, deserializar } from './persist'
import { presupuesto } from './calc'

const S = () => useStore.getState(), F = () => S().fallas
beforeEach(() => { useStore.setState({ p: demoProyecto('ok'), past: [], future: [], fallas: SIN_FALLAS, sel: null, piso: 2 }) })
const AP = () => apsDe(S().p, 2)[0]
const dbmAP = (a: ReturnType<typeof AP>, x: number, z: number) => rssi(S().p, a, x, z, paramsDe(S().p), '2.4').dbm
const lec = (x: number, z: number, b: '2.4' | '5' = '2.4') => consulta(S().p, F(), 2, b, x, z).mejor!.dbm

describe('reactividad de la auditoría al estado de los AP (6.2.1)', () => {
  it('apagar y encender AP desde el estado central actualiza hallazgos y resumen sin regenerar el proyecto', () => {
    const cob = () => validar(S().p, F()).filter(h => h.codigo.startsWith('WIFI-COB')), adv = () => resumen(validar(S().p, F())).adv, ids = apsDe(S().p, 2).map(a => a.id)
    const base = cob().map(h => [h.codigo, h.estado, h.calculado]); const adv0 = adv(); expect(base[1]).toEqual(['WIFI-COB-P2', 'cumple', 100])
    S().toggleOff(ids[0]); const uno = cob(); expect(uno[1].estado).toBe('cumple'); expect(uno[0].calculado).toBeLessThan(base[0][2] as number)
    S().toggleOff(ids[1]); const cero = cob(); expect(cero.map(h => [h.estado, h.calculado])).toEqual([['advertencia', 0], ['advertencia', 0]]); expect(adv()).toBe(adv0 + 1)
    S().toggleOff(ids[0]); S().toggleOff(ids[1]); expect(cob().map(h => [h.codigo, h.estado, h.calculado])).toEqual(base); expect(adv()).toBe(adv0)
  })
})
describe('auditoría de cobertura por piso (6.2)', () => {
  it('todo piso que requiere WiFi aparece aunque no tenga AP o reciba 0 %, y advierte bajo el objetivo; los que no la requieren van como N/A', () => {
    const hs = () => validar(S().p).filter(h => h.codigo.startsWith('WIFI-COB'))
    expect(hs().map(h => h.codigo)).toEqual(['WIFI-COB-P1', 'WIFI-COB-P2']); expect(apsDe(S().p, 1).length).toBe(0); expect(requiereWifi(S().p, 1)).toBe(true)
    useStore.setState({ p: { ...S().p, wifi: { entrepiso: { db: { '2.4': 90, '5': 90 } } } } })
    const p1 = hs().find(h => h.codigo === 'WIFI-COB-P1')!; expect(p1.calculado).toBe(0); expect(p1.estado).toBe('advertencia')
    S().editarWifi({ requiere: { '1': false } }); expect(hs().find(h => h.codigo === 'WIFI-COB-P1')!.estado).toBe('na'); expect(requiereWifi(S().p, 1)).toBe(false)
    S().editarWifi({ requiere: { '1': true } }); expect(hs().find(h => h.codigo === 'WIFI-COB-P1')!.estado).toBe('advertencia')
  })
  it('la auditoría evalúa ambas bandas con el mismo mapa que 2D/3D y toma la más exigente', () => {
    const w = problemasWifi(S().p).find(x => x.piso === 1)!, a = mapaWifi(S().p, F(), 1, '2.4').aceptable, b = mapaWifi(S().p, F(), 1, '5').aceptable
    expect(w.pct).toBeCloseTo(Math.min(a, b), 8); expect(w.banda).toBe(b <= a ? '5' : '2.4'); S().editarWifi({ soporta5: false }); expect(problemasWifi(S().p).find(x => x.piso === 1)!.pct).toBeCloseTo(a, 8)
  })
})
describe('propagación entre pisos (6.1)', () => {
  it('el piso 1 recibe señal de los AP del piso 2 (distancia 3D + entrepiso), distinta por banda, y no se asume ni cero ni total', () => {
    const m24 = mapaWifi(S().p, F(), 1, '2.4'), m5 = mapaWifi(S().p, F(), 1, '5'), a = AP()
    expect(apsDe(S().p, 1).length).toBe(0); expect(m24.aps.length).toBeGreaterThan(0); expect(m24.pct.sin).toBeLessThan(100)
    expect(m24.aceptable).toBeGreaterThan(m5.aceptable)
    const r = rssi(S().p, a, a.x, a.z, paramsDe(S().p), '2.4', 1); expect(r.entrepisos).toBe(1); expect(r.dist).toBeCloseTo(4.5, 5) // AP a 2,5 m del suelo del piso 2 (cota 3 m) y receptor a 1 m en el piso 1
    expect(r.dbm).toBeCloseTo(18 - (40.2 + 32 * Math.log10(4.5)) - 15, 5)
  })
  it('el entrepiso es editable y el mismo motor alimenta consulta, mapa y auditoría; apagar los AP del piso 2 vacía ambos pisos', () => {
    S().editarWifi({ entrepiso: { db: { '2.4': 40, '5': 40 } } }); expect(mapaWifi(S().p, F(), 1, '2.4').aceptable).toBe(0)
    S().editarWifi({ entrepiso: { material: 'madera', db: { '2.4': 0, '5': 0 } } })
    const m = mapaWifi(S().p, F(), 1, '5'), c = consulta(S().p, F(), 1, '5', 12, 7); expect(Math.abs(m.rssi[Math.floor(7 / m.cell) * m.nx + Math.floor(12 / m.cell)] - c.mejor!.dbm)).toBeLessThan(1.5) // la celda se muestrea en su centro
    const h = validar(S().p).find(x => x.codigo === 'WIFI-COB-P1'); if (h) expect(h.calculado).toBeCloseTo(m.aceptable, 5)
    for (const x of apsDe(S().p, 2)) S().toggleOff(x.id)
    expect(mapaWifi(S().p, F(), 1, '5').aceptable).toBe(0); expect(mapaWifi(S().p, F(), 2, '5').aceptable).toBe(0)
  })
})
describe('cobertura WiFi estimada', () => {
  it('1. un AP sin obstáculos: la señal cae con la distancia y sigue el modelo log-distancia', () => {
    const a = AP(), r1 = rssi(S().p, a, a.x + 2, a.z, paramsDe(S().p), '2.4'), r2 = rssi(S().p, a, a.x + 10, a.z, paramsDe(S().p), '2.4')
    expect(r1.dbm).toBeGreaterThan(r2.dbm); expect(r2.dbm).toBeCloseTo(18 - (40.2 + 32 * Math.log10(Math.hypot(10, 1.5))), 5) // AP bajo el cielo (2,5 m) y receptor a 1 m; expect(r2.cruces).toBe(0)
  })
  it('2-3. un muro reduce la señal detrás de él y el material cambia la diferencia sin rehacer el proyecto', () => {
    const a = AP(), x = a.x + 6, antes = dbmAP(a, x, a.z)
    useStore.setState({ p: agregarMuro(S().p, 2, a.x + 3, a.z - 5, a.x + 3, a.z + 5).p }) // muro vertical entre el AP y el punto
    const id = S().p.plantas!.find(q => q.piso === 2)!.muros.at(-1)!.id
    const tabique = dbmAP(a, x, a.z); expect(tabique).toBeLessThan(antes); expect(antes - tabique).toBeCloseTo(3, 1)
    S().setMaterialMuro(id, 'hormigon'); const hor = dbmAP(a, x, a.z); expect(antes - hor).toBeCloseTo(12, 1); expect(hor).toBeLessThan(tabique)
    S().undo(); expect(dbmAP(a, x, a.z)).toBeCloseTo(tabique, 5) // deshacer restablece el material
    expect(S().p.plantas!.find(q => q.piso === 2)!.muros.find(m => m.id === id)!.material).toBeUndefined(); expect(materialDe(S().p.plantas!.flatMap(q => q.muros).find(m => m.id === id)!)).toBe('tabique')
  })
  it('4. las frecuencias difieren: 5 GHz pierde más que 2,4 GHz a igual distancia, y sin soporte no hay mapa', () => {
    const a = AP(); expect(lec(a.x + 10, a.z, '5')).toBeLessThan(lec(a.x + 10, a.z, '2.4'))
    S().editarWifi({ soporta5: false }); expect(mapaWifi(S().p, F(), 2, '5').aps.length).toBe(0); expect(mapaWifi(S().p, F(), 2, '5').pct.sin).toBe(100)
  })
  it('5. apagar y restablecer un AP cambia la cobertura', () => {
    const base = mapaWifi(S().p, F(), 2, '5').aceptable; expect(base).toBeGreaterThan(90)
    for (const a of apsDe(S().p, 2)) S().toggleOff(a.id)
    expect(mapaWifi(S().p, F(), 2, '5').aceptable).toBe(0); for (const a of apsDe(S().p, 2)) S().toggleOff(a.id)
    expect(mapaWifi(S().p, F(), 2, '5').aceptable).toBe(base)
  })
  it('6. señal, alimentación y red son distintas: sin PoE (alimentación externa) el AP emite sin acceso a la red; con PoE pierde ambas', () => {
    const a = AP(), c = S().p.cables.find(x => x.origen === a.id)!
    S().toggleCut(c.id); let e = estadoAP(S().p, F(), a); expect(e).toMatchObject({ emite: false, red: false, alimentacion: 'PoE' })
    S().toggleCut(c.id); useStore.setState({ p: { ...S().p, dispositivos: S().p.dispositivos.map(d => (d.id === a.id ? { ...d, cargaPoeW: undefined } : d)) } }); S().toggleCut(c.id)
    e = estadoAP(S().p, F(), AP()); expect(e).toMatchObject({ emite: true, red: false, alimentacion: 'externa' })
  })
  it('7. agregar, mover y eliminar AP actualiza cobertura, inventario, presupuesto y PoE', () => {
    const n0 = apsDe(S().p, 1).length, pre0 = presupuesto(S().p).total
    const r = agregarFinal(S().p, 'ap', 1, 5, 5); useStore.setState({ p: r.p }); expect(apsDe(S().p, 1).length).toBe(n0 + 1); expect(mapaWifi(S().p, F(), 1, '5').aceptable).toBeGreaterThan(0); expect(presupuesto(S().p).total).toBeGreaterThan(pre0)
    const a = apsDe(S().p, 1)[0], antes = lec2(a.x + 1, a.z), movido = { ...S().p, dispositivos: S().p.dispositivos.map(d => (d.id === a.id ? { ...d, x: a.x + 15 } : d)) }
    expect(consulta(movido, F(), 1, '5', a.x + 1, a.z).mejor!.dbm).toBeLessThan(antes)
    useStore.setState({ p: quitarElemento(S().p, r.id) }); expect(apsDe(S().p, 1).length).toBe(n0); expect(mapaWifi(S().p, F(), 1, '5').aps.filter(q => q.piso === 1).length).toBe(n0)
  })
  it('hallazgo de cobertura insuficiente con umbral configurable y persistencia de parámetros y materiales', () => {
    expect(validar(S().p).find(h => h.codigo === 'WIFI-COB-P2')?.estado).toBe('cumple')
    S().editarWifi({ objetivoPct: 100, umbrales: { aceptable: -40 } }); expect(validar(S().p).find(h => h.codigo === 'WIFI-COB-P2')?.estado).toBe('advertencia')
    const id = S().p.plantas?.[0]?.muros[0].id ?? 'P2-M1'; S().setMaterialMuro(id, 'vidrio'); const q = deserializar(serializar(S().p, 'ok'))!.p
    expect(q.wifi?.umbrales?.aceptable).toBe(-40); expect(WIFI_DEFAULT.umbrales.aceptable).toBe(-70); expect(q.plantas!.flatMap(x => x.muros).find(m => m.id === id)!.material).toBe('vidrio')
  })
})
const lec2 = (x: number, z: number) => consulta(S().p, F(), 1, '5', x, z).mejor!.dbm
