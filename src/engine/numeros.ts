/** Utilidades de texto para el parser de requerimientos: plegado (minúsculas, sin tildes) y conversión de números en palabras.
 *  El plegado conserva la longitud (1 carácter → 1 carácter) y la conversión registra anclas, de modo que cualquier posición del
 *  texto interpretado puede volver al fragmento original (trazabilidad). */

/** Minúsculas y sin tildes, carácter a carácter. Normaliza espacios Unicode a espacio simple. Trabaja sobre NFC. */
export function plegar(s: string): string {
  let o = ''
  for (const ch of s.normalize('NFC')) {
    if (ch.length !== 1) { o += ch; continue }
    if (/[  -​  　]/.test(ch)) { o += ' '; continue }
    const b = ch.normalize('NFD')[0].toLowerCase()
    o += b.length === 1 ? b : ch
  }
  return o
}

const VAL: Record<string, number> = {
  uno: 1, una: 1, un: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15,
  dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19, veinte: 20, veintiuno: 21, veintiuna: 21, veintiun: 21, veintidos: 22, veintitres: 23, veinticuatro: 24,
  veinticinco: 25, veintiseis: 26, veintisiete: 27, veintiocho: 28, veintinueve: 29, treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90,
  cien: 100, ciento: 100, doscientos: 200, doscientas: 200, trescientos: 300, trescientas: 300, cuatrocientos: 400, cuatrocientas: 400, quinientos: 500, quinientas: 500,
  seiscientos: 600, seiscientas: 600, setecientos: 700, setecientas: 700, ochocientos: 800, ochocientas: 800, novecientos: 900, novecientas: 900,
}
const alt = (o: string[]) => o.join('|')
const U = alt(['uno', 'una', 'un', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve'])
const E = alt(['diez', 'once', 'doce', 'trece', 'catorce', 'quince', 'dieciseis', 'diecisiete', 'dieciocho', 'diecinueve', 'veinte', 'veintiuno', 'veintiuna', 'veintiun', 'veintidos', 'veintitres', 'veinticuatro', 'veinticinco', 'veintiseis', 'veintisiete', 'veintiocho', 'veintinueve'])
const D = alt(['treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'])
const C = alt(['ciento', 'cien', 'doscientos', 'doscientas', 'trescientos', 'trescientas', 'cuatrocientos', 'cuatrocientas', 'quinientos', 'quinientas', 'seiscientos', 'seiscientas', 'setecientos', 'setecientas', 'ochocientos', 'ochocientas', 'novecientos', 'novecientas'])
// Tramo 1–999 y miles ("dos mil quinientos"). Gramática explícita: no encadena números independientes ("dos tres").
const T = `(?:(?:${C})(?:\\s+(?:${D})(?:\\s+y\\s+(?:${U}))?|\\s+(?:${E}|${U}))?|(?:${D})(?:\\s+y\\s+(?:${U}))?|${E}|${U})`
const RE_NUM = new RegExp(`\\b(?:(?:${T}\\s+)?mil(?:\\s+${T})?|${T})\\b`, 'g')

/** Valor de una frase numérica ya plegada ("cuarenta y cinco" → 45, "dos mil quinientos" → 2500). */
export function valorPalabras(frase: string): number {
  let total = 0, cur = 0
  for (const w of frase.trim().split(/\s+/)) {
    if (w === 'y') continue
    if (w === 'mil') { total += (cur || 1) * 1000; cur = 0 } else cur += VAL[w] ?? 0
  }
  return total + cur
}

interface Ancla { n0: number; n1: number; o0: number; o1: number }
export interface Conversion { texto: string; aOriginal: (i: number, lado: 'ini' | 'fin') => number }

/** Reemplaza números escritos con palabras por dígitos en un texto ya plegado. «un/una/uno» sueltos y «mil» solo se dejan tal cual
 *  (son artículos); «12 mil» y «mil millones» se dejan para el presupuesto. */
export function convertirNumeros(plegado: string): Conversion {
  const anclas: Ancla[] = []
  let out = '', ult = 0
  for (const m of plegado.matchAll(RE_NUM)) {
    const frase = m[0], ini = m.index!
    if (/^(?:uno|una|un)$/.test(frase)) continue
    const despues = plegado.slice(ini + frase.length), antes = plegado.slice(0, ini)
    if (/^cien(?:to)?$/.test(frase) && /\bpor\s+$/.test(antes)) continue // «por ciento» (porcentaje), no 100
    if (frase === 'mil' && /\d\s*$/.test(antes)) continue // «12 mil»: lo interpreta el presupuesto
    if (/\bmil\b/.test(frase) && /^\s+millon/.test(despues)) continue // «mil millones» / «dos mil millones»
    const rep = String(valorPalabras(frase))
    out += plegado.slice(ult, ini)
    anclas.push({ n0: out.length, n1: out.length + rep.length, o0: ini, o1: ini + frase.length })
    out += rep; ult = ini + frase.length
  }
  out += plegado.slice(ult)
  const aOriginal = (i: number, lado: 'ini' | 'fin') => {
    let d = 0
    for (const a of anclas) {
      if (i <= a.n0) break
      if (i < a.n1 || (lado === 'fin' && i === a.n1)) return lado === 'ini' ? a.o0 : a.o1
      d += (a.n1 - a.n0) - (a.o1 - a.o0)
    }
    return i - d
  }
  return { texto: out, aOriginal }
}

/** Compatibilidad: texto plegado con los números en palabras convertidos. */
export function normalizar(txt: string): string { return convertirNumeros(plegar(txt)).texto }
