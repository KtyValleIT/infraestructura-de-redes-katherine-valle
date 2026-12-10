import type { Proyecto } from './types'
export const METODOLOGIA = 'Cascada con hitos de aprobación (diseño y entrega): cada fase depende de que la anterior termine, porque la obra civil, el tendido y la terminación no pueden invertirse sin retrabajo.'
export const JUSTIFICACION = 'Secuencia: levantamiento → diseño → compra y sala de telecom en paralelo → canalizaciones → tendido → racks, terminaciones y etiquetado → equipos activos → pruebas → documentación. Primero se canaliza porque el cable necesita su ruta; se etiqueta antes de las pruebas para que cada resultado quede asociado a un ID.'
export interface Tarea { id: string; nombre: string; dias: number; deps: string[]; responsable: string; hito?: boolean; riesgo: string }
/** Duraciones por reglas (SUPUESTOS editables): 10 cables/día por cuadrilla de 2 para tendido y terminación. */
export function planBase(p: Proyecto): Tarea[] { return planBase0(p).map(t => (p.planDias?.[t.id] !== undefined && !t.hito ? { ...t, dias: Math.max(1, p.planDias[t.id]) } : t)) }
function planBase0(p: Proyecto): Tarea[] {
  const cables = p.cables.length, tend = Math.max(1, Math.ceil(cables / 10)), term = Math.max(1, Math.ceil(cables / 16))
  return [
    { id: 'T1', nombre: 'Levantamiento en sitio', dias: 2, deps: [], responsable: 'Ingeniero de proyecto', riesgo: 'Planos desactualizados' },
    { id: 'T2', nombre: 'Diseño y revisión normativa', dias: 3, deps: ['T1'], responsable: 'Ingeniero de proyecto', riesgo: 'Incumplimientos críticos sin resolver' },
    { id: 'H1', nombre: 'Hito: aprobación del diseño', dias: 0, deps: ['T2'], responsable: 'Cliente', hito: true, riesgo: '' },
    { id: 'T3', nombre: 'Adquisición de equipos y materiales', dias: 10, deps: ['H1'], responsable: 'Compras', riesgo: 'Plazos de importación; precios son estimados' },
    { id: 'T4', nombre: 'Preparación de sala de telecomunicaciones', dias: 3, deps: ['H1'], responsable: 'Contratista civil/eléctrico', riesgo: 'Energía y climatización no verificadas' },
    { id: 'T5', nombre: 'Canalizaciones y bandejas', dias: 4, deps: ['T4'], responsable: 'Cuadrilla de instalación', riesgo: 'Interferencias con instalaciones existentes' },
    { id: 'T6', nombre: `Tendido de cableado (${cables} enlaces)`, dias: tend, deps: ['T5', 'T3'], responsable: 'Cuadrilla de instalación', riesgo: 'Distancias reales distintas a las modeladas' },
    { id: 'T7', nombre: 'Instalación de racks, patch panels y terminaciones', dias: term, deps: ['T6'], responsable: 'Cuadrilla de instalación', riesgo: '' },
    { id: 'T7b', nombre: 'Etiquetado de cables, tomas y puertos', dias: 1, deps: ['T7'], responsable: 'Cuadrilla de instalación', riesgo: 'Etiquetas que no coinciden con el inventario' },
    { id: 'T8', nombre: 'Instalación y configuración de equipos activos', dias: 3, deps: ['T7b'], responsable: 'Ingeniero de redes', riesgo: 'Configuración de referencia a revisar' },
    { id: 'T9', nombre: 'Pruebas y certificación de cableado', dias: Math.max(1, Math.ceil(cables / 30)), deps: ['T8'], responsable: 'Técnico certificador', riesgo: 'Requiere instrumento de certificación y profesional habilitado' },
    { id: 'T10', nombre: 'Documentación y entrega', dias: 2, deps: ['T9'], responsable: 'Ingeniero de proyecto', riesgo: '' },
    { id: 'H2', nombre: 'Hito: entrega al cliente', dias: 0, deps: ['T10'], responsable: 'Cliente', hito: true, riesgo: '' },
  ]
}
/** Programación por dependencias (días corridos desde el inicio). Detecta ciclos. */
export function programar(ts: Tarea[]): Record<string, { ini: number; fin: number }> | null {
  const r: Record<string, { ini: number; fin: number }> = {}, visit = new Set<string>()
  const go = (t: Tarea): boolean => {
    if (r[t.id]) return true; if (visit.has(t.id)) return false; visit.add(t.id)
    let ini = 0
    for (const d of t.deps) { const dt = ts.find(x => x.id === d); if (!dt || !go(dt)) return false; ini = Math.max(ini, r[d].fin) }
    r[t.id] = { ini, fin: ini + t.dias }; return true
  }
  return ts.every(go) ? r : null
}
export const rutaCritica = (ts: Tarea[], r: Record<string, { ini: number; fin: number }>) => {
  const fin = Math.max(...Object.values(r).map(x => x.fin)), out = new Set<string>()
  const back = (id: string) => { out.add(id); const t = ts.find(x => x.id === id)!; t.deps.filter(d => r[d].fin === r[id].ini).forEach(back) }
  ts.filter(t => r[t.id].fin === fin).forEach(t => back(t.id)); return out
}
