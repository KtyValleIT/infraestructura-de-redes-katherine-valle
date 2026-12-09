import { conEnlacesInfra } from './enlaces'
import type { Dispositivo, PlantaPiso, Proyecto } from './types'
import { conPlantas, huellaDe, plantaVacia } from './planta'

export const LIENZO_MIN = 3 // m por lado (supuesto de diseño, no normativo)
const snap = (v: number) => Math.round(v * 2) / 2
const igual = (a: number, b: number) => Math.abs(a - b) < 1e-6

/** Caja (m) que ocupa todo el contenido: equipos y racks (con 0,5 m de holgura), muros y ambientes. */
export function cajaContenido(p: Proyecto): { x0: number; x1: number; z0: number; z1: number } {
  const c = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity }
  const pt = (x: number, z: number, m = 0) => { c.x0 = Math.min(c.x0, x - m); c.x1 = Math.max(c.x1, x + m); c.z0 = Math.min(c.z0, z - m); c.z1 = Math.max(c.z1, z + m) }
  p.dispositivos.forEach(v => pt(v.x, v.z, 0.5)); p.racks.forEach(r => pt(r.x, r.z, 0.5))
  conPlantas(p).forEach(pl => { pl.muros.forEach(m => { pt(m.x1, m.z1); pt(m.x2, m.z2) }); pl.ambientes.forEach(a => { pt(a.x, a.z); pt(a.x + a.w, a.z + a.d) }) })
  return c.x0 === Infinity ? { x0: 0, x1: 0, z0: 0, z1: 0 } : c
}
/** Traslada todo el contenido (equipos, racks, rutas de cable, muros y ambientes) sin cambiar su tamaño. */
function trasladar(p: Proyecto, dx0: number, dz0: number): Proyecto {
  if (!dx0 && !dz0) return p
  const X = (v: number) => Math.round((v + dx0) * 1e4) / 1e4 + 0, Z = (v: number) => Math.round((v + dz0) * 1e4) / 1e4 + 0 // redondeo: evita deriva de coma flotante y -0
  return { ...p,
    dispositivos: p.dispositivos.map(d => ({ ...d, x: X(d.x), z: Z(d.z) })), racks: p.racks.map(r => ({ ...r, x: X(r.x), z: Z(r.z) })),
    cables: p.cables.map(c => ({ ...c, ruta: c.ruta.map(([x, y, z]) => [X(x), y, Z(z)] as [number, number, number]), ...(c.via ? { via: c.via.map(([x, z]) => [X(x), Z(z)] as [number, number]) } : {}) })),
    plantas: conPlantas(p).map((pl): PlantaPiso => ({ ...pl, muros: pl.muros.map(m => ({ ...m, x1: X(m.x1), x2: X(m.x2), z1: Z(m.z1), z2: Z(m.z2) })),
      ambientes: pl.ambientes.map(a => ({ ...a, x: X(a.x), z: Z(a.z), lx: a.lx === undefined ? undefined : X(a.lx), lz: a.lz === undefined ? undefined : Z(a.lz) })) })) }
}
export type Ancla = 'centro' | 'esquina'
/** Cambia el tamaño del lienzo como en un editor de imágenes: el contenido conserva su tamaño y solo se agrega (o recorta) espacio vacío.
 *  `centro`: el contenido queda en medio; `esquina`: queda en la esquina superior izquierda. Rechaza lados < 3 m o que el contenido no quepa. */
export function redimensionar(p: Proyecto, w0: number, d0: number, ancla: Ancla = 'centro'): { p: Proyecto; error?: string } {
  const w = snap(w0), d = snap(d0), o = huellaDe(p)
  if (!(w >= LIENZO_MIN && d >= LIENZO_MIN)) return { p, error: `El mínimo es ${LIENZO_MIN} × ${LIENZO_MIN} m.` }
  if (igual(w, o.w) && igual(d, o.d)) return { p }
  const dx = ancla === 'centro' ? snap((w - o.w) / 2) : 0, dz = ancla === 'centro' ? snap((d - o.d) / 2) : 0, c = cajaContenido(p)
  if (c.x0 + dx < -1e-6 || c.z0 + dz < -1e-6 || c.x1 + dx > w + 1e-6 || c.z1 + dz > d + 1e-6)
    return { p, error: `El contenido ocupa ${(c.x1 - c.x0).toFixed(1)} × ${(c.z1 - c.z0).toFixed(1)} m y no cabe en ${w.toFixed(1)} × ${d.toFixed(1)} m: muévelo, elimínalo o usa un lienzo mayor.` }
  return { p: { ...trasladar(p, dx, dz), huella: { w, d } } }
}
/** Recorta (o ajusta) el lienzo a la caja del contenido; el contenido se traslada para quedar en la esquina. */
export function ajustarAlContenido(p: Proyecto): { p: Proyecto; error?: string } {
  const c = cajaContenido(p), x0 = Math.floor(c.x0 * 2) / 2, z0 = Math.floor(c.z0 * 2) / 2
  const q = trasladar(p, -x0, -z0)
  return { p: { ...q, huella: { w: Math.max(LIENZO_MIN, Math.ceil((c.x1 - x0) * 2) / 2), d: Math.max(LIENZO_MIN, Math.ceil((c.z1 - z0) * 2) / 2) } } }
}
/** Proyecto en blanco: espacio vacío de w × d m con un rack de arranque (router, patch panel, organizador y un switch PoE) y sin equipos finales. */
export function proyectoBlanco(w: number, d: number, nombre = 'Proyecto nuevo'): Proyecto {
  const W = Math.max(LIENZO_MIN, snap(w)), D = Math.max(LIENZO_MIN, snap(d))
  const r = (id: string, modeloId: string, uPos: number): Dispositivo => ({ id, modeloId, piso: 1, x: 1, z: 1, rackId: 'RACK-01', uPos, etiqueta: id })
  return conEnlacesInfra({ nombre, cliente: '', demo: false, huella: { w: W, d: D }, plantas: [plantaVacia(1, W, D)],
    racks: [{ id: 'RACK-01', piso: 1, x: 1, z: 1, uTotal: 12, maxKg: 60, profundidadMm: 800 }],
    dispositivos: [r('P01-RT01', 'rt-mikrotik', 1), r('P01-PP01', 'pp-24', 2), r('P01-ORG01', 'org-1u', 3), r('P01-SW01', 'sw-tplink-2428p', 4)],
    cables: [], tarifaCLPkWh: 150, presupuestoClienteCLP: 0, crecimiento: 0.3,
    supuestos: [`Lienzo de ${W} × ${D} m definido por el usuario; los largos de cable salen de esta geometría, no de un levantamiento.`, 'Rack de arranque de 12 U (supuesto): router, patch panel, organizador y un switch de referencia. Sin UPS.'] })
}
