import { conEnlacesInfra } from './enlaces'
import { altoInterior, cotaPiso, yDeU } from './alturas'
import type { Cable, Dispositivo, Proyecto } from './types'

export type Escenario = 'ok' | 'fallas'
/** Ruta física: sube a bandeja (cielo del piso), recorre en X y Z, baja. Incluye tramo vertical entre pisos. Con el proyecto se usan las alturas reales de cada piso; sin él, las predeterminadas. */
export function ruta(a: Dispositivo, b: Dispositivo, p?: Proyecto, via: [number, number][] = []): [number, number, number][] {
  const q = p ?? ({} as Proyecto)
  // Dos equipos del MISMO rack: el enlace es interno (conexión de rack): recorre solo la diferencia de U reales, sin subir a la bandeja del edificio.
  if (a.rackId && a.rackId === b.rackId && a.piso === b.piso) return [[a.x, yDeU(q, a), a.z], [b.x, yDeU(q, b), b.z]]
  const ya = cotaPiso(q, a.piso), yb = cotaPiso(q, b.piso), ta = altoInterior(q, a.piso), tb = altoInterior(q, b.piso), top = ya + ta
  const r: [number, number, number][] = [[a.x, ya + 0.75, a.z], [a.x, top, a.z]]; let cz = a.z
  for (const [x, z] of [...via, [b.x, b.z]]) { r.push([x, top, cz], [x, top, z]); cz = z } // siempre ortogonal: primero X (a la altura de bandeja), luego Z
  r.push([b.x, yb + tb, b.z], [b.x, yb + 1.0, b.z])
  return r
}
const ws = (id: string, piso: number, x: number, z: number, poe = 0, vlan = 10, n = 10): Dispositivo =>
  ({ id, modeloId: '', piso, x, z, etiqueta: id, cargaPoeW: poe || undefined, vlan, ip: `192.168.${vlan}.${n}`, prefijo: 24 })

export function demoProyecto(esc: Escenario): Proyecto {
  const fallas = esc === 'fallas'
  const sw1: Dispositivo = { id: 'P01-SW01', modeloId: fallas ? 'sw-poe-150' : 'sw-ubnt-pro24', piso: 1, x: 2, z: 2, rackId: 'RACK-01', uPos: 12, etiqueta: 'P01-SW01' }
  const devs: Dispositivo[] = [
    sw1,
    { id: 'P02-SW01', modeloId: 'sw-tplink-2428p', piso: 1, x: 2, z: 2, rackId: 'RACK-01', uPos: 10, etiqueta: 'P02-SW01' },
    { id: 'P01-PP01', modeloId: 'pp-24', piso: 1, x: 2, z: 2, rackId: 'RACK-01', uPos: 14, etiqueta: 'P01-PP01' },
    { id: 'P02-PP01', modeloId: 'pp-24', piso: 1, x: 2, z: 2, rackId: 'RACK-01', uPos: 16, etiqueta: 'P02-PP01' },
    { id: 'P01-RT01', modeloId: 'rt-mikrotik', piso: 1, x: 2, z: 2, rackId: 'RACK-01', uPos: 8, etiqueta: 'P01-RT01' },
    { id: 'UPS-01', modeloId: fallas ? 'ups-450' : 'ups-3000', piso: 1, x: 2, z: 2, rackId: 'RACK-01', uPos: fallas ? 1 : 1, etiqueta: 'UPS-01' },
  ]
  if (fallas) devs.push({ id: 'P01-SW01', modeloId: 'sw-tplink-2428p', piso: 1, x: 2, z: 2, rackId: 'RACK-01', uPos: 4, etiqueta: 'P01-SW01 (dup)' }) // ID duplicado intencional
  const cables: Cable[] = []
  const add = (d: Dispositivo, sw: string, medio: Cable['medio'] = 'cat6') => {
    devs.push(d)
    cables.push({ id: `CBL-${d.id}`, medio, origen: d.id, destino: sw, ruta: ruta(d, devs[0]), reservaM: 3, patchM: 5 })
  }
  // piso 1: 8 PCs + 4 cámaras/APs PoE ; piso 2: 8 PCs + 2 AP
  for (let i = 0; i < 8; i++) add(ws(`P01-PC${i + 1}`, 1, 6 + (i % 4) * 4, 3 + Math.floor(i / 4) * 4, 0, 10, 10 + i), 'P01-SW01')
  for (let i = 0; i < 4; i++) add(ws(`P01-CAM${i + 1}`, 1, 5 + i * 5, 12, fallas ? 40 : 12, 30, 50 + i), 'P01-SW01')
  for (let i = 0; i < 8; i++) add(ws(`P02-PC${i + 1}`, 2, 6 + (i % 4) * 4, 3 + Math.floor(i / 4) * 4, 0, 10, 30 + i), 'P02-SW01')
  for (let i = 0; i < 2; i++) add({ ...ws(`P02-AP${i + 1}`, 2, 7 + i * 10, 7, fallas ? 25 : 13, 20, 80 + i), modeloId: 'ap-omada' }, 'P02-SW01')
  if (fallas) {
    // Enlace largo intencional: permanente 96 m, canal 104 m
    const far = ws('P02-PC99', 2, 21, 12, 0, 10, 99)
    devs.push(far)
    // Recorrido por canalización perimetral (desvío intencional) → permanente exactamente 96 m, canal 104 m
    const base: [number, number, number][] = [[21, 3.75, 12], [21, 5.7, 12], [21, 5.7, 2], [2, 5.7, 2], [2, 3.0, 2]]
    const medido = base.reduce((s, p, k) => (k ? s + Math.hypot(p[0] - base[k - 1][0], p[1] - base[k - 1][1], p[2] - base[k - 1][2]) : 0), 0)
    const extra = 96 - 3 - medido // reserva 3 m
    const r2: [number, number, number][] = [base[0], base[1], [21, 5.7, 12 + extra / 2], [21, 5.7, 12], ...base.slice(2)]
    cables.push({ id: 'CBL-P01-024', medio: 'cat6', origen: far.id, destino: 'P02-SW01', ruta: r2.map(p => p), reservaM: 3, patchM: 8 })
    devs.push(ws('P01-PC1', 1, 2, 2)) // IP duplicada abajo
  }
  return conEnlacesInfra({
    nombre: fallas ? 'Demo · Escenario con incumplimientos' : 'Demo · Oficina Andes (ficticia)', cliente: 'Empresa ficticia (datos de demostración)', demo: true,
    racks: [{ id: 'RACK-01', piso: 1, x: 2, z: 2, uTotal: fallas ? 12 : 24, maxKg: 80, profundidadMm: 600 }],
    dispositivos: devs, cables, tarifaCLPkWh: 150, presupuestoClienteCLP: 12000000, upsId: fallas ? 'ups-450' : 'ups-3000', upsDeviceId: 'UPS-01', crecimiento: 0.3,
  })
}
