import type { Proyecto } from '../engine/types'
import { modelo } from '../engine/catalog'
import { TIPOS_FINAL } from '../engine/edicion'

/** Nombres comprensibles para identificadores técnicos (los ids internos no cambian). Solo presentación. */
const NOM_PREF: Record<string, string> = Object.fromEntries(Object.values(TIPOS_FINAL).map(t => [t.pref, t.nombre === 'Access point' ? 'Punto de acceso' : t.nombre]))
const CAT: Record<string, string> = { switch: 'Switch', router: 'Router', ap: 'Punto de acceso', ups: 'UPS', pdu: 'PDU', patch: 'Patch panel', firewall: 'Firewall', organizador: 'Organizador', servidor: 'Servidor', bateria: 'Batería' }
const num = (id: string) => id.match(/(\d+)$/)?.[1].replace(/^0+(?=\d)/, '') ?? ''
export const nombreRack = (p: Proyecto, id: string) => { const i = p.racks.findIndex(r => r.id === id); return i < 0 ? id : `Rack ${i + 1}` }
/** Nombre sin el lugar («Computador 2», «Switch principal»). */
export function nombreBase(p: Proyecto, id: string): string {
  const d = p.dispositivos.find(x => x.id === id)
  if (d) {
    if (!d.rackId) { const pref = d.id.match(/-([A-Z]+)\d+$/)?.[1]; return pref && NOM_PREF[pref] ? `${NOM_PREF[pref]} ${num(d.id)}` : d.id }
    const cat = modelo(d.modeloId)?.categoria, mismos = p.dispositivos.filter(x => x.rackId && modelo(x.modeloId)?.categoria === cat), i = mismos.findIndex(x => x.id === id)
    return cat === 'switch' && i === 0 ? 'Switch principal' : `${CAT[cat] ?? d.id}${mismos.length > 1 ? ` ${i + 1}` : ''}`
  }
  const r = p.racks.find(x => x.id === id); if (r) return nombreRack(p, id)
  const c = p.cables.find(x => x.id === id)
  if (c) { const t = c.medio === 'power' ? 'Cable de energía' : c.medio === 'smf' || c.medio === 'mmf' ? 'Fibra óptica' : 'Cable de red'; return `${t} · ${nombreBase(p, c.origen)} a ${nombreBase(p, c.destino)}` }
  const wf = id.match(/^WIFI-P(\d+)$/); if (wf) return `Cobertura WiFi · Piso ${+wf[1]}`
  const m = id.match(/^P(\d+)-([MAW])(\d+)$/); if (m) return `${m[2] === 'M' ? 'Muro' : m[2] === 'A' ? 'Abertura' : 'Elemento'} ${m[3]} · Piso ${+m[1]}`
  return id
}
/** Nombre completo con ubicación: «Computador 2 · Piso 1», «Switch principal · Rack 1». */
export function nombreDe(p: Proyecto, id: string): string {
  const d = p.dispositivos.find(x => x.id === id); if (!d) return nombreBase(p, id)
  return `${nombreBase(p, id)} · ${d.rackId ? nombreRack(p, d.rackId) : `Piso ${d.piso}`}`
}
/** Para tablas: «Nombre (ID)». */
export const nombreConId = (p: Proyecto, id: string) => { const n = nombreDe(p, id); return n === id ? id : `${n} (${id})` }
