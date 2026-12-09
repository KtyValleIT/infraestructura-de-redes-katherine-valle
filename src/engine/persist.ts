import { conEnlacesInfra } from './enlaces'
import type { Proyecto } from './types'
const KEY = 'nexora.proyecto.v1'
export interface Guardado { version: 1; esc: string; guardadoEn: string; p: Proyecto; lienzo?: 2 } // lienzo:2 = guardado con el redimensionado actual (el contenido no se estira)
export const serializar = (p: Proyecto, esc: string): string => JSON.stringify({ version: 1, esc, guardadoEn: new Date().toISOString(), p, lienzo: 2 } satisfies Guardado)
/** Valida estructura mínima; devuelve null si el JSON no es un proyecto NEXORA válido. */
export function deserializar(txt: string): Guardado | null {
  try {
    const g = JSON.parse(txt) as Guardado
    if (g.version !== 1 || !g.p || !Array.isArray(g.p.racks) || !Array.isArray(g.p.dispositivos) || !Array.isArray(g.p.cables)) return null
    return { ...g, p: conEnlacesInfra(g.p) } // proyectos guardados antes de la Etapa 2: se completan puertos y uplinks explícitos (una sola vez) sin tocar lo ya asignado
  } catch { return null }
}
export const guardarLocal = (p: Proyecto, esc: string) => { try { localStorage.setItem(KEY, serializar(p, esc)) } catch { /* cuota o modo privado */ } }
const RESPALDO = 'nexora.proyecto.v1.respaldo'
/** Un guardado con lienzo editado y sin la marca `lienzo: 2` salió de una versión anterior que estiraba el contenido al redimensionar:
 *  se aparta (queda en `RESPALDO`, no se borra) y se parte de la demo. */
export const cargarLocal = (): Guardado | null => { try {
  const t = localStorage.getItem(KEY); const g = t ? deserializar(t) : null
  if (g && g.p.huella && g.lienzo !== 2) { localStorage.setItem(RESPALDO, t!); localStorage.removeItem(KEY); return null }
  return g } catch { return null } }
export const borrarLocal = () => { try { localStorage.removeItem(KEY) } catch { /* noop */ } }
