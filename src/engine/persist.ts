import type { Proyecto } from './types'
const KEY = 'nexora.proyecto.v1'
export interface Guardado { version: 1; esc: string; guardadoEn: string; p: Proyecto }
export const serializar = (p: Proyecto, esc: string): string => JSON.stringify({ version: 1, esc, guardadoEn: new Date().toISOString(), p } satisfies Guardado)
/** Valida estructura mínima; devuelve null si el JSON no es un proyecto NEXORA válido. */
export function deserializar(txt: string): Guardado | null {
  try {
    const g = JSON.parse(txt) as Guardado
    if (g.version !== 1 || !g.p || !Array.isArray(g.p.racks) || !Array.isArray(g.p.dispositivos) || !Array.isArray(g.p.cables)) return null
    return g
  } catch { return null }
}
export const guardarLocal = (p: Proyecto, esc: string) => { try { localStorage.setItem(KEY, serializar(p, esc)) } catch { /* cuota o modo privado */ } }
export const cargarLocal = (): Guardado | null => { try { const t = localStorage.getItem(KEY); return t ? deserializar(t) : null } catch { return null } }
export const borrarLocal = () => { try { localStorage.removeItem(KEY) } catch { /* noop */ } }
