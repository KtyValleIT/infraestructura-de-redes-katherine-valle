import type { Proyecto } from './types'
import { ruta } from './demo'
/** Reubica un rack y sus equipos; recalcula la ruta física de todo cable que termina en equipos del rack. */
export function moverRack(p: Proyecto, id: string, x: number, z: number): Proyecto {
  const r = p.racks.find(k => k.id === id); if (!r) return p
  const dispositivos = p.dispositivos.map(d => (d.rackId === id ? { ...d, x, z } : d))
  const por = (i: string) => dispositivos.find(d => d.id === i)!
  const cables = p.cables.map(c => (por(c.destino)?.rackId === id || por(c.origen)?.rackId === id ? { ...c, ruta: ruta(por(c.origen), por(c.destino)) } : c))
  return { ...p, racks: p.racks.map(k => (k.id === id ? { ...k, x, z } : k)), dispositivos, cables }
}
/** Texto codificado en el QR: identificador consultable, sin datos sensibles. */
export const textoQR = (p: Proyecto, id: string) => `NEXORA|${p.nombre}|${id}`
export function etiquetas(p: Proyecto) {
  return [
    ...p.racks.map(r => ({ id: r.id, tipo: 'Rack', detalle: `${r.uTotal} U · piso ${r.piso}` })),
    ...p.dispositivos.filter(d => d.rackId).map(d => ({ id: d.id, tipo: 'Equipo', detalle: `${d.modeloId} · U${d.uPos}` })),
    ...p.cables.map(c => ({ id: c.id, tipo: 'Cable', detalle: `${c.origen} → ${c.destino} · ${c.medio}` })),
  ]
}
