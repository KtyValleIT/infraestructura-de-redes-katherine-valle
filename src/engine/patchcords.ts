import type { Cable, Proyecto } from './types'
import { modelo } from './catalog'
import { puertoLocal } from './geomPuertos'
import { esHorizontal } from './puertos'

/** Longitudes comerciales de patch cord (m). Supuesto de catálogo; se elige la menor que cubre recorrido + holgura. */
export const LARGOS_COMERCIALES = [0.3, 0.5, 1, 1.5, 2, 3, 5]
export const HOLGURA_PC = 0.1 // bucle de servicio (m)
export const ENTRADA_ORGANIZADOR = 0.05 // salida y regreso del conector al plano del organizador frontal (m, por extremo)
export interface PatchCordRack {
  id: string // «PC-» + id del cable horizontal: derivado del modelo, no es un cable nuevo
  cableId: string; ppId: string; ppPuerto: number; swId: string; swPuerto: number; rackId: string
  a: [number, number, number]; b: [number, number, number] // extremos locales al rack (patch panel y switch)
  geom: number // distancia geométrica (línea recta entre los dos puertos)
  recorrido: number // longitud del recorrido frontal: |Δx| + |Δy| (lacing por el organizador) + entradas
  comercial: number // longitud comercial presupuestada
}
export const comercialDe = (recorrido: number) => LARGOS_COMERCIALES.find(l => l >= recorrido + HOLGURA_PC - 1e-9) ?? Math.ceil(recorrido + HOLGURA_PC)
/** Patch cords del rack: uno por enlace horizontal con terminación en patch panel (patch panel → switch). Se derivan de los datos reales del cable. */
export function patchCordsRack(p: Proyecto): PatchCordRack[] {
  const out: PatchCordRack[] = []
  for (const c of p.cables) {
    if (!c.ppId || !c.ppPuerto || !c.pDestino || !esHorizontal(p, c)) continue
    const pp = p.dispositivos.find(d => d.id === c.ppId), sw = p.dispositivos.find(d => d.id === c.destino)
    if (!pp?.modeloId || !sw?.modeloId || !pp.rackId || pp.rackId !== sw.rackId) continue
    const a = puertoLocal(modelo(pp.modeloId), pp.uPos ?? 1, c.ppPuerto), b = puertoLocal(modelo(sw.modeloId), sw.uPos ?? 1, c.pDestino)
    const dx = Math.abs(a[0] - b[0]), dy = Math.abs(a[1] - b[1]), geom = Math.hypot(dx, dy), recorrido = dx + dy + 2 * ENTRADA_ORGANIZADOR
    out.push({ id: `PC-${c.id}`, cableId: c.id, ppId: c.ppId, ppPuerto: c.ppPuerto, swId: sw.id, swPuerto: c.pDestino, rackId: pp.rackId, a, b, geom, recorrido, comercial: comercialDe(recorrido) })
  }
  return out
}
export const patchCordDe = (p: Proyecto, id: string) => patchCordsRack(p).find(x => x.id === id)
export interface UsoPuerto { cable?: Cable; cord?: PatchCordRack; cara: 'libre' | 'normal' | 'patch' }
/** Quién ocupa el puerto n de un equipo. En un patch panel el puerto tiene dos caras: posterior (enlace permanente) y frontal (patch cord al switch). */
export function usoPuerto(p: Proyecto, devId: string, n: number): UsoPuerto {
  const d = p.dispositivos.find(x => x.id === devId), cat = d?.modeloId ? modelo(d.modeloId).categoria : ''
  const cords = patchCordsRack(p)
  if (cat === 'patch') { const c = p.cables.find(x => x.medio !== 'power' && x.ppId === devId && x.ppPuerto === n); return c ? { cable: c, cord: cords.find(k => k.cableId === c.id), cara: 'patch' } : { cara: 'libre' } }
  const c = p.cables.find(x => x.medio !== 'power' && ((x.destino === devId && x.pDestino === n) || (x.origen === devId && x.pOrigen === n)))
  return c ? { cable: c, cord: cords.find(k => k.cableId === c.id && k.swId === devId && k.swPuerto === n), cara: 'normal' } : { cara: 'libre' }
}
