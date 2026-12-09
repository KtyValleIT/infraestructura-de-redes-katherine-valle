/** Reconstrucción de texto a partir de fragmentos posicionados (lo que entrega un PDF) y evaluación de la extracción.
 *  Lógica pura: no depende de pdf.js ni del navegador, por eso se puede probar sin cargar ningún PDF. */

/** Fragmento de texto con su posición en la página (coordenadas PDF: el origen está abajo a la izquierda). */
export interface ItemTexto { str: string; x: number; y: number; w: number; h: number }

export const marcaPagina = (n: number) => `--- Página ${n} ---`

/** Agrupa fragmentos por línea (misma base) y los ordena de izquierda a derecha. Un hueco grande entre fragmentos se emite como
 *  tabulación: así las celdas de una tabla quedan separadas y el parser puede distinguir «Cámaras IP ⇥ 8» de texto corrido. */
export function lineasDePagina(items: ItemTexto[]): string[] {
  const its = items.filter(i => i.str.trim() !== '').sort((a, b) => b.y - a.y || a.x - b.x)
  const lineas: ItemTexto[][] = []
  for (const it of its) {
    const l = lineas[lineas.length - 1]
    const alto = Math.max(it.h, l?.[0].h ?? 0, 6)
    if (l && Math.abs(l[0].y - it.y) <= alto * 0.5) l.push(it); else lineas.push([it])
  }
  return lineas.map(l => {
    l.sort((a, b) => a.x - b.x)
    let s = l[0].str
    for (let i = 1; i < l.length; i++) {
      const p = l[i - 1], it = l[i], hueco = it.x - (p.x + p.w), u = Math.max(p.h, it.h, 6)
      if (hueco > u * 1.5) s = s.trimEnd() + '\t' + it.str.trimStart()
      else if (hueco > u * 0.12 && !/\s$/.test(s) && !/^\s/.test(it.str)) s += ' ' + it.str
      else s += it.str
    }
    return s.trim()
  })
}

const CONECTOR = /\b(?:de|del|la|las|el|los|un|una|y|e|o|en|con|a|al|por|para|hasta|unos|unas|que|es|son|total|aprox\.?|aproximadamente)$/i
/** Une las líneas que son continuación de un párrafo («…en total 45» + «computadores…») sin tocar filas de tabla ni listas. */
export function reflujo(lineas: string[]): string[] {
  const out: string[] = []
  for (const raw of lineas) {
    const l = raw.trim(); if (!l) continue
    const prev = out[out.length - 1]
    const sigue = prev !== undefined && !prev.includes('\t') && !l.includes('\t') && !/[.:;!?]$/.test(prev) && (/^[a-záéíóúñü(]/.test(l) || (/^\d/.test(l) && CONECTOR.test(prev)))
    if (!sigue) { out.push(l); continue }
    out[out.length - 1] = /[a-záéíóúñü]-$/.test(prev) ? prev.slice(0, -1) + l : prev + ' ' + l
  }
  return out
}

export const textoDePagina = (items: ItemTexto[]): string => reflujo(lineasDePagina(items)).join('\n')

export interface Extraccion {
  texto: string; paginas: number; caracteres: number
  paginasSinTexto: number[]
  estado: 'ok' | 'parcial' | 'sin_texto'
  aviso?: string
}
const letras = (s: string) => (s.match(/\p{L}/gu) ?? []).length
const PAGINA_VACIA = 8 // letras mínimas para considerar que una página tiene texto

/** Ensambla el texto de todas las páginas (con marcadores «--- Página N ---») y diagnostica si el PDF es escaneado o parcial. */
export function ensamblar(porPagina: string[]): Extraccion {
  const sinTexto = porPagina.map((t, i) => letras(t) < PAGINA_VACIA ? i + 1 : 0).filter(Boolean)
  const texto = porPagina.map((t, i) => `${marcaPagina(i + 1)}\n${t}`).join('\n\n')
  const e: Extraccion = { texto, paginas: porPagina.length, caracteres: porPagina.reduce((s, t) => s + t.length, 0), paginasSinTexto: sinTexto, estado: 'ok' }
  if (sinTexto.length === porPagina.length) {
    e.estado = 'sin_texto'
    e.aviso = 'Este PDF no tiene texto seleccionable: parece escaneado o formado solo por imágenes. NEXORA todavía no incluye OCR. Puedes pegar el texto manualmente o exportar el documento original a PDF con texto.'
  } else if (sinTexto.length) {
    e.estado = 'parcial'
    e.aviso = `${sinTexto.length === 1 ? 'La página' : 'Las páginas'} ${sinTexto.join(', ')} no ${sinTexto.length === 1 ? 'tiene' : 'tienen'} texto extraíble (imágenes, planos o escaneos). Revisa que no contengan requerimientos.`
  }
  return e
}
