import type { Cable, Muro, PisoAltura, Proyecto } from './types'
import { largoPermanente, largoCanal, LIM_PERMANENTE_M, LIM_CANAL_M, esCobre } from './calc'

/** Alturas por piso. Valores por defecto = geometría histórica de NEXORA (paso de 3 m: 2,7 m interiores + 0,3 m de losa). */
export const ALTO_INT_DEF = 2.7, LOSA_DEF = 0.3, ALTO_MIN = 2.2, ALTO_MAX = 6, LOSA_MIN = 0.1, LOSA_MAX = 1
const UH = 0.04445
const reg = (p: Proyecto, n: number) => p.pisos?.find(q => q.piso === n)
/** Altura interior (suelo a cielo) del piso n. */
export const altoInterior = (p: Proyecto, n: number) => reg(p, n)?.alto ?? ALTO_INT_DEF
/** Separación vertical entre la planta n y la siguiente (losa + cielo falso). */
export const losaDe = (p: Proyecto, n: number) => reg(p, n)?.losa ?? LOSA_DEF
/** Cota (m) del suelo del piso n: suma de alturas interiores y losas de los pisos inferiores. */
export const cotaPiso = (p: Proyecto, n: number) => { let y = 0; for (let k = 1; k < n; k++) y += altoInterior(p, k) + losaDe(p, k); return Math.round(y * 1e6) / 1e6 }
/** Cota (m) de la unidad U de un equipo en rack (U1 = base del rack + 0,2 m; cada U = 44,45 mm). Fuente única de las alturas dentro del rack. */
export const yDeU = (p: Proyecto, d: { piso: number; uPos?: number }) => cotaPiso(p, d.piso) + 0.2 + (d.uPos ?? 1) * UH
/** Altura efectiva de un muro: la propia (p. ej. media altura) o la del piso; nunca mayor que la altura interior. */
export const altoMuro = (p: Proyecto, piso: number, m: Muro) => Math.min(m.alto ?? altoInterior(p, piso), altoInterior(p, piso))
export const esMediaAltura = (p: Proyecto, piso: number, m: Muro) => altoMuro(p, piso, m) < altoInterior(p, piso) - 1e-6
const nPisos = (p: Proyecto) => Math.max(1, ...p.dispositivos.map(d => d.piso), ...p.racks.map(r => r.piso), ...(p.plantas ?? []).map(q => q.piso), ...(p.pisos ?? []).map(q => q.piso))
export const totalPisos = nPisos

/** Valida una altura interior y una losa; devuelve el motivo del rechazo o null. */
export function validarAltura(p: Proyecto, piso: number, alto: number, losa: number): string | null {
  if (!Number.isFinite(alto) || !Number.isFinite(losa)) return 'Las alturas deben ser números.'
  if (alto < ALTO_MIN || alto > ALTO_MAX) return `La altura interior debe estar entre ${ALTO_MIN} y ${ALTO_MAX} m.`
  if (losa < LOSA_MIN || losa > LOSA_MAX) return `La separación entre plantas (losa y cielo falso) debe estar entre ${LOSA_MIN} y ${LOSA_MAX} m.`
  const r = p.racks.find(x => x.piso === piso && x.uTotal * UH + 0.1 > alto)
  if (r) return `El rack ${r.id} (${(r.uTotal * UH + 0.1).toFixed(2)} m con base) no cabe en ${alto} m: reduce el rack o aumenta la altura.`
  return null
}

/** Reubica en vertical los puntos de ruta cuando cambian las alturas: cada punto se asigna al piso que ocupaba, se desplaza con la cota de ese piso y, si estaba en el cielo, sigue a la nueva altura interior. Una ruta sin cambios conserva su identidad. */
export function reubicarRutas(antes: Proyecto, despues: Proyecto): Proyecto {
  const n = nPisos(antes), nuevo = (y: number): number => {
    for (let k = 1; k <= n; k++) {
      const c0 = cotaPiso(antes, k), c1 = k === n ? Infinity : cotaPiso(antes, k + 1)
      if (y >= c0 - 1e-6 && y < c1 - 1e-6) { let rel = y - c0; if (rel >= altoInterior(antes, k) - 1e-6) rel += altoInterior(despues, k) - altoInterior(antes, k); return Math.round((cotaPiso(despues, k) + rel) * 1e6) / 1e6 }
    }
    return y
  }
  let cambio = false
  const cables = antes.cables.map(c => { const ruta = c.ruta.map(q => [q[0], nuevo(q[1]), q[2]] as [number, number, number]); return ruta.some((q, i) => Math.abs(q[1] - c.ruta[i][1]) > 1e-9) ? ((cambio = true), { ...c, ruta } as Cable) : c })
  return cambio ? { ...despues, cables } : despues
}
export interface ImpactoAltura { error?: string; p: Proyecto; cablesAfectados: number; deltaM: number; excedidos: string[]; muros: number }
/** Cambia la altura interior y la losa de un piso. Los pisos superiores suben o bajan con sus elementos (misma distribución horizontal) y se recalculan solo las rutas afectadas. */
export function cambiarAlturaPiso(p: Proyecto, piso: number, alto: number, losa: number): ImpactoAltura {
  const error = validarAltura(p, piso, alto, losa); if (error) return { error, p, cablesAfectados: 0, deltaM: 0, excedidos: [], muros: 0 }
  const reg0 = p.pisos ?? Array.from({ length: nPisos(p) }, (_, i) => ({ piso: i + 1, alto: altoInterior(p, i + 1), losa: losaDe(p, i + 1) }))
  const pisos: PisoAltura[] = (reg0.some(q => q.piso === piso) ? reg0 : [...reg0, { piso, alto: altoInterior(p, piso), losa: losaDe(p, piso) }]).map(q => (q.piso === piso ? { piso, alto, losa } : q))
  let q: Proyecto = { ...p, pisos }, muros = 0
  if (p.plantas) q = { ...q, plantas: p.plantas.map(pl => pl.piso !== piso ? pl : { ...pl, muros: pl.muros.map(m => (m.alto !== undefined && m.alto >= alto - 1e-9 ? (muros++, (({ alto: _a, ...r }) => r)(m) as Muro) : m)) }) }
  q = reubicarRutas(p, q)
  const largo = (r: Proyecto) => r.cables.reduce((s, c) => s + largoCanal(c), 0)
  const afect = q.cables.filter((c, i) => c !== p.cables[i]).length
  const excedidos = q.cables.filter((c, i) => c !== p.cables[i] && ((esCobre(c) && (largoPermanente(c) > LIM_PERMANENTE_M || largoCanal(c) > LIM_CANAL_M)))).map(c => c.id)
  return { p: q, cablesAfectados: afect, deltaM: largo(q) - largo(p), excedidos, muros }
}
