import type { Cable, Dispositivo, Medio, Proyecto } from './types'
import { modelo } from './catalog'
import { ruta } from './demo'
import { conPuertos, capacidadPuertos, esFibra, esHorizontal } from './puertos'
import { largoPermanente, largoCanal, esCobre, LIM_PERMANENTE_M, LIM_CANAL_M } from './calc'

/** Conexión manual de cables. Reutiliza el motor existente: rutas (demo.ruta), puertos y patch panels (puertos.conPuertos) y validaciones (validate); no hay un sistema paralelo. */
export const MEDIOS_CONEXION: { m: Medio; t: string }[] = [{ m: 'cat6', t: 'Cat 6' }, { m: 'cat6a', t: 'Cat 6A' }, { m: 'smf', t: 'Fibra monomodo' }, { m: 'mmf', t: 'Fibra multimodo' }]
const dev = (p: Proyecto, id: string) => p.dispositivos.find(d => d.id === id)
const cat = (d?: Dispositivo) => (d?.modeloId ? modelo(d.modeloId).categoria : 'final')
const INFRA = ['switch', 'router', 'firewall'], CON_PUERTOS = [...INFRA, 'servidor', 'ap']
const cableDe = (medio: Medio) => ({ medio } as Cable)
const clase = (m: Medio) => (m === 'smf' || m === 'mmf' ? 'fibra' : 'cobre')
const nombreMedio = (m: Medio) => MEDIOS_CONEXION.find(x => x.m === m)?.t ?? m

/** Puertos libres de un equipo para el tipo de medio (RJ45 para cobre, SFP para fibra). Un equipo final sin modelo tiene una sola NIC: libre solo si no tiene cable de datos. */
export function puertosLibresDe(p0: Proyecto, id: string, medio: Medio): number[] {
  const p = conPuertos(p0), d = dev(p, id); if (!d) return []
  const usados = p.cables.filter(c => c.medio !== 'power' && (c.origen === id || c.destino === id))
  if (!d.modeloId) return usados.length ? [] : [1]
  const cap = capacidadPuertos(modelo(d.modeloId), cableDe(medio)), ocup = new Set(usados.filter(c => clase(c.medio) === clase(medio)).map(c => (c.origen === id ? c.pOrigen : c.pDestino)))
  return Array.from({ length: cap }, (_, i) => i + 1).filter(n => !ocup.has(n))
}
/** Equipos que pueden ser extremo de una conexión (para el selector de la herramienta). */
export const candidatosConexion = (p: Proyecto) => p.dispositivos.filter(d => !d.modeloId || CON_PUERTOS.includes(cat(d)))
/** Equipos finales sin ningún cable de datos. */
export const desconectados = (p: Proyecto) => p.dispositivos.filter(d => !d.rackId && !p.cables.some(c => c.medio !== 'power' && (c.origen === d.id || c.destino === d.id)))

function motivoExtremo(p: Proyecto, d: Dispositivo, medio: Medio): string | null {
  const m = d.modeloId ? modelo(d.modeloId) : undefined
  if (m && !CON_PUERTOS.includes(m.categoria)) return `${d.id} (${m.modelo}) no es un equipo de red: no tiene puertos de datos.`
  if (!m) return esFibra(cableDe(medio)) ? `${d.id} es un equipo final sin interfaz de fibra: usa un medio de cobre (Cat 6 / Cat 6A).` : null
  const cap = capacidadPuertos(m, cableDe(medio))
  return cap === 0 ? `${d.id} (${m.modelo}) no tiene puertos ${clase(medio) === 'fibra' ? 'SFP (fibra)' : 'RJ45 (cobre)'}: no admite ${nombreMedio(medio)}.` : null
}
export interface EvalConexion { ok: boolean; motivo?: string; avisos: string[]; cable?: Cable; permanenteM?: number; canalM?: number; libresO: number[]; libresD: number[] }
export interface PedidoConexion { medio: Medio; origen: string; destino: string; pOrigen?: number; pDestino?: number }
/** Evalúa una conexión sin modificar el proyecto: devuelve el cable resultante (vista previa) o el motivo exacto del rechazo. */
export function evaluarConexion(p0: Proyecto, q: PedidoConexion): EvalConexion {
  const p = conPuertos(p0), no = (motivo: string, extra: Partial<EvalConexion> = {}): EvalConexion => ({ ok: false, motivo, avisos: [], libresO: [], libresD: [], ...extra })
  if (!(q.medio in { cat5e: 1, cat6: 1, cat6a: 1, smf: 1, mmf: 1 })) return no('Medio no válido para una conexión de datos.')
  let o = dev(p, q.origen), d = dev(p, q.destino), po = q.pOrigen, pd = q.pDestino
  if (!o || !d) return no('Elige el equipo de origen y el de destino.')
  if (o.id === d.id) return no('El origen y el destino son el mismo equipo.')
  if (!o.rackId && !d.rackId) return no('Dos equipos finales no se conectan entre sí: conecta uno de ellos a un switch.')
  if (d && !d.rackId && o.rackId) { [o, d] = [d, o]; [po, pd] = [pd, po] } // convención del proyecto: el equipo final es el origen
  const infra = (x: Dispositivo) => INFRA.includes(cat(x))
  if (!o.rackId && !infra(d)) return no(`${o.id} (equipo final) debe conectarse a un switch, router o firewall; ${d.id} es ${cat(d)}.`)
  if (o.rackId && d.rackId && !infra(o) && !infra(d)) return no(`Entre ${o.id} y ${d.id} falta un switch, router o firewall: no se conectan directamente.`)
  for (const x of [o, d]) { const m = motivoExtremo(p, x, q.medio); if (m) return no(m) }
  const libresO = puertosLibresDe(p, o.id, q.medio), libresD = puertosLibresDe(p, d.id, q.medio)
  const ex = p.cables.find(c => c.medio !== 'power' && ((c.origen === o!.id && c.destino === d!.id) || (c.origen === d!.id && c.destino === o!.id)) && clase(c.medio) === clase(q.medio))
  if (ex) return no(`Ya existe ${ex.id} entre ${o.id} y ${d.id} (${nombreMedio(ex.medio)}).`, { libresO, libresD })
  const chk = (x: Dispositivo, n: number | undefined, libres: number[]): string | null => {
    if (!x.modeloId) return libres.length ? null : `${x.id} solo tiene una interfaz de red y ya está conectado (${p.cables.find(c => c.medio !== 'power' && (c.origen === x.id || c.destino === x.id))?.id}). Elimina o desconecta ese cable antes de conectarlo de nuevo.`
    const tipo = clase(q.medio) === 'fibra' ? 'SFP' : 'RJ45', cap = capacidadPuertos(modelo(x.modeloId), cableDe(q.medio))
    if (n !== undefined) { if (!Number.isInteger(n) || n < 1 || n > cap) return `El puerto ${n} no existe en ${x.id} (${cap} puertos ${tipo}).`; if (!libres.includes(n)) { const u = p.cables.find(c => c.origen === x.id ? c.pOrigen === n && clase(c.medio) === clase(q.medio) : c.destino === x.id && c.pDestino === n && clase(c.medio) === clase(q.medio)); return `El puerto ${tipo} ${n} de ${x.id} ya está ocupado${u ? ` por ${u.id}` : ''}. Elige otro puerto libre.` } return null }
    return libres.length ? null : `${x.id} no tiene puertos ${tipo} libres (${cap} de ${cap} ocupados): libera un puerto o usa otro equipo.`
  }
  const eo = chk(o, po, libresO), ed = chk(d, pd, libresD); if (eo || ed) return no((eo ?? ed)!, { libresO, libresD })
  const reservaM = !o.rackId ? 3 : 0.5, patchM = !o.rackId ? 5 : 0.5
  let id = `CBL-${o.id}`; if (p.cables.some(c => c.id === id)) { id = `CBL-${o.id}-${d.id}`; let k = 2; const b = id; while (p.cables.some(c => c.id === id)) id = `${b}-${k++}` }
  const base: Cable = { id, medio: q.medio, origen: o.id, destino: d.id, pOrigen: o.modeloId ? (po ?? libresO[0]) : undefined, pDestino: d.modeloId ? (pd ?? libresD[0]) : undefined, ruta: ruta(o, d, p), reservaM, patchM }
  const cable = conPuertos({ ...p, cables: [...p.cables, base] }).cables.find(c => c.id === id)!
  const perm = largoPermanente(cable), canal = largoCanal(cable), avisos: string[] = []
  if (esCobre(cable) && perm > LIM_PERMANENTE_M) avisos.push(`Enlace permanente de ${perm.toFixed(1)} m: excede el límite convencional de ${LIM_PERMANENTE_M} m y generará un hallazgo en la auditoría.`)
  if (esCobre(cable) && canal > LIM_CANAL_M) avisos.push(`Canal de ${canal.toFixed(1)} m: excede el límite convencional de ${LIM_CANAL_M} m y generará un hallazgo en la auditoría.`)
  if (o.cargaPoeW && cat(d) === 'switch' && modelo(d.modeloId).poeBudgetW === 0) avisos.push(`${d.id} no entrega PoE y ${o.id} lo requiere (${o.cargaPoeW} W): quedará sin alimentación.`)
  if (esHorizontal(p, cable) && !cable.ppId) avisos.push('Sin puerto libre en el patch panel del rack: el enlace queda con terminación directa y la auditoría lo indicará.')
  return { ok: true, avisos, cable, permanenteM: perm, canalM: canal, libresO, libresD }
}
/** Crea la conexión (o devuelve el motivo del rechazo). El cable resultante ya trae puertos y patch panel asignados por el motor existente. */
export function conectar(p: Proyecto, q: PedidoConexion): { p: Proyecto; id?: string; error?: string; avisos: string[] } {
  const r = evaluarConexion(p, q); if (!r.ok || !r.cable) return { p, error: r.motivo, avisos: [] }
  return { p: conPuertos({ ...p, cables: [...p.cables, r.cable] }), id: r.cable.id, avisos: r.avisos }
}
