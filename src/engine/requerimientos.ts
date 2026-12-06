export interface Req {
  usuarios: number | null; pcs: number | null; camaras: number | null; aps: number | null
  impresoras: number | null; telefonos: number | null; pisos: number | null
  presupuestoCLP: number | null; crecimiento: number | null // fracción
  invitados: boolean; ups: boolean; telefoniaIP: boolean
  fuentes: Record<string, string> // fragmento del texto que originó cada dato (trazabilidad)
}
const UNI: Record<string, number> = { un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19, veinte: 20 }
const DEC: Record<string, number> = { treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90, cien: 100 }
const base = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
/** Convierte números escritos con palabras ("cuarenta y cinco", "ocho") a dígitos. */
export function normalizar(txt: string): string {
  let s = base(txt)
  s = s.replace(/\b(treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa)\s+y\s+(uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve)\b/g, (_, d, u) => String(DEC[d] + UNI[u]))
  s = s.replace(/\bveinti(uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve)\b/g, (_, u) => String(20 + UNI[u]))
  s = s.replace(new RegExp('\\b(' + [...Object.keys(DEC), ...Object.keys(UNI).filter(k => k !== 'un' && k !== 'una' && k !== 'uno')].join('|') + ')\\b', 'g'), w => String(DEC[w] ?? UNI[w]))
  return s
}
const num = (s: string) => parseInt(s.replace(/[.,]/g, ''), 10)
export function parseReq(texto: string): Req {
  const s = normalizar(texto), fuentes: Record<string, string> = {}
  const get = (campo: string, re: RegExp): number | null => { const m = s.match(re); if (!m) return null; fuentes[campo] = m[0].trim(); return num(m[1]) }
  const r: Req = {
    usuarios: get('usuarios', /(\d+)\s*(?:trabajadores|usuarios|personas|empleados|colaboradores|funcionarios)/),
    pcs: get('pcs', /(\d+)\s*(?:computadores|computadoras|pcs?|notebooks|laptops|estaciones de trabajo|equipos de escritorio)/),
    camaras: get('camaras', /(\d+)\s*camaras?/),
    aps: get('aps', /(\d+)\s*(?:access points?|aps?\b|puntos de acceso)/),
    impresoras: get('impresoras', /(\d+)\s*impresoras?/),
    telefonos: get('telefonos', /(\d+)\s*(?:telefonos?|anexos)/),
    pisos: get('pisos', /(\d+)\s*(?:pisos?|niveles|plantas)/),
    presupuestoCLP: null, crecimiento: null,
    invitados: /invitados?/.test(s), ups: /respaldo|\bups\b|autonomia/.test(s), telefoniaIP: /telefonia ip|voip|anexos|telefonos? ip/.test(s),
    fuentes,
  }
  const cr = s.match(/crecimiento[^\d]{0,25}(\d+)\s*%/) ?? s.match(/(\d+)\s*%\s*(?:de\s+)?(?:crecimiento|reserva)/)
  if (cr) { r.crecimiento = +cr[1] / 100; fuentes.crecimiento = cr[0] }
  const pr = s.match(/presupuesto[^\d$]{0,25}\$?\s*([\d.,]+)\s*(millones|millon|mm|mil)?/)
  if (pr) { const n = parseFloat(pr[1].replace(/\./g, '').replace(',', '.')); r.presupuestoCLP = Math.round(n * (/mill|mm/.test(pr[2] ?? '') ? 1e6 : pr[2] === 'mil' ? 1e3 : 1)); fuentes.presupuesto = pr[0] }
  return r
}
export interface Analisis { faltantes: string[]; advertencias: string[]; bloqueante: boolean }
/** Detecta información faltante e inconsistencias antes de generar. No inventa datos: los supuestos se declaran en generar(). */
export function analizar(r: Req): Analisis {
  const faltantes: string[] = [], advertencias: string[] = []
  if (r.usuarios === null && r.pcs === null) faltantes.push('Cantidad de usuarios o computadores (obligatorio)')
  if (r.pisos === null) faltantes.push('Cantidad de pisos (se asumirá 1)')
  if (r.crecimiento === null) faltantes.push('Crecimiento esperado (se asumirá 30 %)')
  if (r.presupuestoCLP === null) faltantes.push('Presupuesto del cliente (la comparación quedará pendiente)')
  faltantes.push('Dimensiones reales del edificio (se usa una planta tipo estimada de 24 × 14 m)')
  if (r.usuarios !== null && r.pcs !== null && r.pcs > r.usuarios) advertencias.push('Hay más computadores que usuarios: confirmar.')
  if (r.telefoniaIP && r.telefonos === null) advertencias.push('Telefonía IP sin cantidad: se asumirá un teléfono por computador.')
  return { faltantes, advertencias, bloqueante: r.usuarios === null && r.pcs === null }
}
