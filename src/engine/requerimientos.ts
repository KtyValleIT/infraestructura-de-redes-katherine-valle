import { plegar, convertirNumeros, normalizar, type Conversion } from './numeros'
export { normalizar }

/** Un dato numérico detectado: de dónde salió y qué alcance tiene (global, por piso, total). */
export interface Candidato { valor: number; fragmento: string; pagina?: number; ambito?: string | null; total?: boolean; interpretado: string }
export interface Evidencia { fragmento: string; pagina?: number; menciones?: number; nota?: string }
export interface Alerta { nivel: 'contradiccion' | 'ambiguo' | 'info'; campo?: string; mensaje: string }
export type TipoDetalle = 'seguridad' | 'segmentacion' | 'redundancia' | 'ups' | 'infraestructura' | 'norma' | 'tecnico' | 'restriccion'
/** Requerimiento cualitativo declarado (seguridad, VLAN, redundancia, restricciones…). Se registra; no se modela automáticamente. */
export interface Detalle { tipo: TipoDetalle; etiqueta: string; fragmento: string; pagina?: number; menciones: number }

export interface Req {
  usuarios: number | null; pcs: number | null; camaras: number | null; aps: number | null
  impresoras: number | null; telefonos: number | null; pisos: number | null
  presupuestoCLP: number | null; crecimiento: number | null // fracción
  invitados: boolean; ups: boolean; telefoniaIP: boolean
  fuentes: Record<string, string> // texto interpretado que originó cada dato (trazabilidad, ya normalizado)
  // Ampliación del lector de documentos (todos opcionales: null = no indicado, nunca 0 por omisión)
  habitaciones?: number | null; puntosRed?: number | null; servidores?: number | null
  areaM2?: number | null; largoM?: number | null; anchoM?: number | null; alturaM?: number | null
  autonomiaUpsMin?: number | null; vlans?: number | null
  evidencia?: Record<string, Evidencia> // fragmento ORIGINAL + página (si el texto viene de un PDF)
  candidatos?: Record<string, Candidato[]> // valores en conflicto, para que la persona elija
  alertas?: Alerta[]; detalles?: Detalle[]
  paginas?: number // páginas del documento, si el texto trae marcadores de página
}

export const ETIQUETAS: Record<string, string> = {
  usuarios: 'Usuarios', pcs: 'Computadores', camaras: 'Cámaras IP', aps: 'Access points', impresoras: 'Impresoras', telefonos: 'Teléfonos IP', pisos: 'Pisos',
  habitaciones: 'Habitaciones', puntosRed: 'Puntos de red', servidores: 'Servidores', presupuestoCLP: 'Presupuesto CLP (con IVA)', crecimiento: 'Crecimiento',
  areaM2: 'Superficie (m²)', largoM: 'Largo (m)', anchoM: 'Ancho (m)', alturaM: 'Altura (m)', autonomiaUpsMin: 'Autonomía UPS (min)', vlans: 'VLAN',
  invitados: 'Red de invitados', ups: 'Respaldo energético (UPS)', telefoniaIP: 'Telefonía IP',
}

// ───────────────────────────── vocabulario (texto ya plegado: minúsculas, sin tildes) ─────────────────────────────
type CampoNum = 'usuarios' | 'pcs' | 'camaras' | 'aps' | 'impresoras' | 'telefonos' | 'pisos' | 'habitaciones' | 'puntosRed' | 'servidores'
const CAMPOS_NUM: CampoNum[] = ['usuarios', 'pcs', 'camaras', 'aps', 'impresoras', 'telefonos', 'pisos', 'habitaciones', 'puntosRed', 'servidores']
const SUST: Record<CampoNum, string> = {
  usuarios: '(?:usuarios?|trabajador(?:es|as?)?|personas|emplead[oa]s?|colaborador(?:es|as?)?|funcionari[oa]s?|personal|staff|employees?|users?|workers?|headcount)(?! +(?:simultane|concurrent))',
  pcs: '(?:computador(?:es|as?)?|ordenador(?:es)?|pcs?|notebooks?|laptops?|portatil(?:es)?|computers?|desktops?|workstations?|estaciones? de trabajo|puestos? de trabajo|equipos? de (?:escritorio|computo)|equipos? (?:informaticos|computacionales))',
  camaras: '(?:(?:ip +)?(?:camaras?|cameras?)(?: +(?:ip|cctv|de +(?:seguridad|vigilancia|videovigilancia|video|red)))?)',
  aps: '(?:access ?points?|puntos? de acceso(?: +(?:inalambricos?|wi-?fi))?|puntos? wi-?fi|antenas? wi-?fi|wi-?fi +(?:aps?|access ?points?)|waps?|aps?)',
  impresoras: '(?:impresor(?:as?|es)?|printers?|multifuncional(?:es)?|fotocopiador(?:as?|es)|plotters?)',
  telefonos: '(?:telefonos?(?! +(?:moviles?|celulares?|inteligentes|satelitales))(?: +(?:ip|voip|fijos?|de escritorio))?|anexos?|(?:ip|voip) +phones?|phones?|extensiones +(?:telefonicas|ip|voip))',
  pisos: '(?:pisos?|niveles?(?! +de\\b)|plantas?(?! +(?:de|electrica|baja|alta)\\b)|floors?|levels?|storeys?|stories)',
  habitaciones: '(?:habitacion(?:es)?|dormitorios?|rooms?|suites?)',
  puntosRed: '(?:puntos? de (?:red|datos|voz(?: y datos)?|cableado|conexion|conectividad)|puntos? rj-?45|bocas? de (?:red|datos)|tomas? de (?:red|datos)|salidas? de (?:red|datos)|nodos? de (?:red|datos)|(?:network|data) +(?:drops?|points?|outlets?)|drops? de red)',
  servidores: '(?:servidor(?:es)?|servers?|nas)',
}
// Fórmulas de cantidad y etiqueta (comunes a todos los campos)
const NUMTOK = '(\\d{1,3}(?:[.,]\\d{3})+|\\d+|uno|una|un)'
const SIN_DIG = '(?![\\d.,]*\\d)'
const PREF = '(?:(?:cantidad|numero|nro|n[°º]|num|cant|total|totales|qty|quantity|number|count)\\.? *(?:de|of)? *)*'
const MOD = '(?: +(?:del?|la|el|en|totales?|actuales?|proyectad[oa]s?|existentes?|requerid[oa]s?|necesari[oa]s?|estimad[oa]s?|nuev[oa]s?|edificio|oficina|proyecto|empresa|aprox\\w*)){0,3}'
const SEP = '(?: *(?::|=|\\||→|->|–|—|-|\\.{2,}|·|…) *|\\t+| {2,}| *\\( *)'
const NO_UNIDAD = '(?! *(?:%|por ciento|m2|m²|mts?\\b|metros|mbps|gbps|gb\\b|tb\\b|kw|w\\b|va\\b|usd|clp|pesos|\\$|meses|anos|horas|dias|minutos))'
const FILL = '(?:(?:nuev|futur|fij|adicional|actual|existent|total)\\w*\\s+)?'
const reA = (n: string) => new RegExp(`(?<![\\d.,])\\b${NUMTOK}${SIN_DIG} {1,3}${FILL}(?:${n})\\b`, 'g')
const reB = (n: string) => new RegExp(`(?<!\\w)${PREF}(?:${n})${MOD}(?: *\\([^)]*\\))?${SEP}${NUMTOK}${SIN_DIG}${NO_UNIDAD}`, 'g')
const reB2 = (n: string) => new RegExp(`^\\W*${PREF}(?:${n})${MOD} +${NUMTOK}[ .;,]*$`)
const reCero = (n: string) => new RegExp(`(?:\\bsin\\b|\\bni\\b|\\bno +(?:se +)?(?:requier\\w+|incluy\\w+|consider\\w+|contempl\\w+|necesit\\w+|hay|existe\\w*|cuent\\w+))(?: +[a-z]+){0,2} +(?:${n})\\b`, 'g')
const RE_A = Object.fromEntries(CAMPOS_NUM.map(c => [c, reA(SUST[c])])) as Record<CampoNum, RegExp>
const RE_B = Object.fromEntries(CAMPOS_NUM.map(c => [c, reB(SUST[c])])) as Record<CampoNum, RegExp>
const RE_B2 = Object.fromEntries(CAMPOS_NUM.filter(c => c !== 'pisos').map(c => [c, reB2(SUST[c])])) as Partial<Record<CampoNum, RegExp>>
const RE_CERO = Object.fromEntries((['camaras', 'aps', 'impresoras', 'telefonos', 'servidores', 'habitaciones', 'puntosRed'] as CampoNum[]).map(c => [c, reCero(SUST[c])])) as Partial<Record<CampoNum, RegExp>>
const RE_CELDA = Object.fromEntries(CAMPOS_NUM.map(c => [c, new RegExp(`^${PREF}(?:${SUST[c]})${MOD}$`)])) as Record<CampoNum, RegExp>

const RE_AMBITO = /\b(?:piso|planta|nivel) +(\d+|baja|alta|subsuelo)\b|\b(primer|segundo|tercer|cuarto|quinto|sexto) +(?:piso|nivel)\b|\b(sede|sucursal|torre|bloque|edificio) +(\d+|[a-d])\b/
const ORDINAL: Record<string, string> = { primer: '1', segundo: '2', tercer: '3', cuarto: '4', quinto: '5', sexto: '6' }
const RE_TOTAL = /\b(?:total(?:es)?|en total|consolidado)\b/
const RE_RESET = /^\W*(?:\d+(?:\.\d+)*[.)]? +)?(?:total|resumen|consolidado|requerimientos? generales?|generalidades|presupuesto|alcance|objetivos?)/
const RE_MARCA_PAG = /^\W*-{2,}\s*pagina\s+(\d+)\s*-{2,}\W*$/
const RE_CLAUSULA_FIN = /[.;](?: |$)/

// ───────────────────────────── preparación del texto ─────────────────────────────
interface Linea { orig: string; n: string; conv: Conversion; pagina?: number; encabezado: string | null; tabla?: boolean }
function ambitoDe(m: RegExpMatchArray): string {
  if (m[3]) return `${m[3]} ${m[4]}`
  if (m[2]) return `piso ${ORDINAL[m[2]]}`
  const g = m[0].match(/(piso|planta|nivel) +(\S+)/)!
  return /^\d+$/.test(g[2]) ? `piso ${g[2]}` : `planta ${g[2]}`
}
function prepararLineas(texto: string): { lineas: Linea[]; paginas?: number } {
  const lineas: Linea[] = []
  let pagina: number | undefined, maxPag = 0, encabezado: string | null = null
  for (const raw of texto.split(/\r?\n|\f/)) {
    const orig = raw.normalize('NFC'), f = plegar(orig)
    if (!f.trim()) continue
    const mp = f.match(RE_MARCA_PAG)
    if (mp) { pagina = +mp[1]; maxPag = Math.max(maxPag, pagina); continue }
    const conv = convertirNumeros(f), n = conv.texto
    const solo = n.match(RE_AMBITO)
    if (solo && n.trim().replace(/[\W_]+$/, '').length <= solo[0].length + 2 && solo.index! <= 3) encabezado = ambitoDe(solo)
    else if (RE_RESET.test(n)) encabezado = null
    lineas.push({ orig, n, conv, pagina, encabezado })
  }
  return { lineas, paginas: maxPag || undefined }
}
/** Fragmento original alrededor de [ini, fin) del texto interpretado. */
function fragmento(l: Linea, ini: number, fin: number): string {
  const o0 = l.conv.aOriginal(ini, 'ini'), o1 = l.conv.aOriginal(fin, 'fin'), t = l.orig
  let a = Math.max(0, o0 - 45), b = Math.min(t.length, o1 + 45)
  if (a > 0) { const s = t.indexOf(' ', a); if (s >= 0 && s < o0) a = s + 1 }
  if (b < t.length) { const s = t.lastIndexOf(' ', b); if (s > o1) b = s }
  return (a > 0 ? '…' : '') + t.slice(a, b).replace(/\s+/g, ' ').trim() + (b < t.length ? '…' : '')
}
const filaCompleta = (l: Linea) => l.orig.replace(/\s+/g, ' ').trim().slice(0, 170)
const entero = (s: string) => /^(?:un|una|uno)$/.test(s) ? 1 : parseInt(s.replace(/[.,]/g, ''), 10)
const decimal = (s: string) => parseFloat(s.replace(',', '.'))
function negado(n: string, idx: number): boolean {
  const pre = n.slice(Math.max(0, idx - 36), idx), corte = Math.max(pre.lastIndexOf(','), pre.lastIndexOf(';'), pre.lastIndexOf(':'), pre.lastIndexOf('.'))
  return /\b(?:sin|ni|no|tampoco|excluy\w+|descart\w+)\b/.test(pre.slice(corte + 1))
}

// ───────────────────────────── resolución: duplicados, totales, parciales y contradicciones ─────────────────────────────
const ref = (c: Candidato) => `${fmtVal(c.valor)}${c.pagina ? ` (p. ${c.pagina})` : ''}`
const fmtVal = (v: number) => Number.isInteger(v) ? v.toLocaleString('es-CL') : String(v)
const unicos = (xs: number[]) => [...new Set(xs)]
interface Resuelto { valor: number | null; ev?: Evidencia; interpretado?: string; alertas: Alerta[]; conflicto?: Candidato[] }
function resolver(campo: string, todos: Candidato[]): Resuelto {
  const et = (ETIQUETAS[campo] ?? campo).toLowerCase(), al: Alerta[] = []
  if (!todos.length) return { valor: null, alertas: al }
  const vistos = new Map<string, Candidato>()
  for (const c of todos) { const k = `${c.valor}|${c.ambito ?? ''}|${c.total ? 1 : 0}`; if (!vistos.has(k)) vistos.set(k, c) }
  const u = [...vistos.values()]
  const ok = (c: Candidato, nota?: string): Resuelto => ({ valor: c.valor, ev: { fragmento: c.fragmento, pagina: c.pagina, menciones: todos.filter(x => x.valor === c.valor).length, nota }, interpretado: c.interpretado, alertas: al })
  const nivel = ['largoM', 'anchoM', 'areaM2', 'alturaM', 'autonomiaUpsMin', 'vlans'].includes(campo) ? 'ambiguo' : 'contradiccion' // medidas de recintos distintos no son contradicción
  const conflicto = (xs: Candidato[]): Resuelto => { al.push({ nivel, campo, mensaje: `${et}: el documento da valores distintos (${xs.map(ref).join(' · ')}). Elige el correcto; no se asumió ninguno.` }); return { valor: null, alertas: al, conflicto: xs } }
  // Secciones: un valor por ámbito (piso, sede…); si un mismo ámbito trae dos valores distintos, es un conflicto.
  const parciales = u.filter(c => c.ambito), porAmbito = new Map<string, Candidato[]>()
  for (const c of parciales) porAmbito.set(c.ambito!, [...(porAmbito.get(c.ambito!) ?? []), c])
  const ambitosOk = [...porAmbito.values()].every(cs => unicos(cs.map(c => c.valor)).length === 1)
  const suma = porAmbito.size >= 2 && ambitosOk ? [...porAmbito.values()].reduce((a, cs) => a + cs[0].valor, 0) : null
  const detalle = () => [...porAmbito.entries()].map(([a, cs]) => `${a}: ${fmtVal(cs[0].valor)}`).join(', ')
  const globales = u.filter(c => !c.ambito), totales = globales.filter(c => c.total), base = totales.length ? totales : globales
  if (base.length) {
    if (unicos(base.map(c => c.valor)).length > 1) return conflicto(base)
    const v = base[0].valor
    if (suma !== null && suma !== v) al.push({ nivel: 'ambiguo', campo, mensaje: `${et}: el total indicado es ${fmtVal(v)}, pero los valores por sección suman ${fmtVal(suma)} (${detalle()}). Se usó el total; revísalo.` })
    else if (suma !== null) al.push({ nivel: 'info', campo, mensaje: `${et}: el total ${fmtVal(v)} coincide con la suma por sección (${detalle()}).` })
    else if (todos.filter(x => x.valor === v).length > 1) al.push({ nivel: 'info', campo, mensaje: `${et}: ${todos.filter(x => x.valor === v).length} menciones coinciden en ${fmtVal(v)}; se cuenta una sola vez.` })
    return ok(globales.find(c => c.valor === v) ?? base[0]) // la primera mención del valor elegido
  }
  if (!ambitosOk) return conflicto(parciales)
  if (suma !== null) {
    al.push({ nivel: 'info', campo, mensaje: `${et}: el documento no da un total; se sumaron las secciones (${detalle()}) = ${fmtVal(suma)}.` })
    return { valor: suma, ev: { fragmento: `Suma de secciones: ${detalle()}`, pagina: parciales[0].pagina, menciones: todos.length, nota: 'suma' }, interpretado: `${suma} ${campo}`, alertas: al }
  }
  al.push({ nivel: 'ambiguo', campo, mensaje: `${et}: solo aparece el valor de «${parciales[0].ambito}» (${fmtVal(parciales[0].valor)}); confirma si es el total del proyecto.` })
  return ok(parciales[0])
}

// ───────────────────────────── extracción de cantidades ─────────────────────────────
function extraerCantidades(lineas: Linea[], cands: Record<string, Candidato[]>) {
  const push = (campo: string, c: Candidato) => (cands[campo] ??= []).push(c)
  const ctx = (l: Linea, ini: number, fin: number, campo: string) => {
    const antes = l.n.slice(0, ini).split(RE_CLAUSULA_FIN).pop() ?? '', despues = l.n.slice(fin).split(RE_CLAUSULA_FIN)[0] ?? ''
    const clausula = antes + l.n.slice(ini, fin) + despues, a0 = antes.length, a1 = a0 + (fin - ini)
    let ambito: string | null = campo === 'pisos' ? null : l.encabezado, mejor = Infinity
    if (campo !== 'pisos') for (const m of clausula.matchAll(new RegExp(RE_AMBITO.source, 'g'))) { // el ámbito más cercano al dato
      const e = m.index! + m[0].length, d = e <= a0 ? a0 - e : m.index! >= a1 ? m.index! - a1 : 0
      if (d < mejor) { mejor = d; ambito = ambitoDe(m) }
    }
    return { ambito, total: RE_TOTAL.test(clausula) }
  }
  for (const l of lineas) {
    if (l.tabla) continue
    for (const c of CAMPOS_NUM) {
      const vistos = new Set<number>()
      const add = (ini: number, fin: number, valor: number) => {
        if (vistos.has(ini)) return; vistos.add(ini)
        const x = ctx(l, ini, fin, c)
        push(c, { valor, fragmento: fragmento(l, ini, fin), pagina: l.pagina, ambito: x.ambito, total: x.total, interpretado: l.n.slice(ini, fin).trim() })
      }
      for (const m of l.n.matchAll(RE_A[c])) add(m.index!, m.index! + m[0].length, entero(m[1]))
      for (const m of l.n.matchAll(RE_B[c])) add(m.index!, m.index! + m[0].length, entero(m[1]))
      const b2 = RE_B2[c]?.exec(l.n); if (b2) add(b2.index, b2.index + b2[0].length, entero(b2[1]))
      const rc = RE_CERO[c]
      if (rc) for (const m of l.n.matchAll(rc)) add(m.index!, m.index! + m[0].length, 0)
    }
  }
}

/** Tablas con encabezados en columnas (p. ej. «Piso | Usuarios | Computadores» seguido de filas). */
function extraerTablas(lineas: Linea[], cands: Record<string, Candidato[]>) {
  const celdas = (s: string) => s.split(/\t+| {2,}|\s*\|\s*/).map(x => x.trim()).filter(Boolean)
  const campoDe = (c: string): CampoNum | null => CAMPOS_NUM.find(k => RE_CELDA[k].test(c.replace(/[:()]/g, '').trim())) ?? null
  const esNum = (c: string) => /^(?:\d{1,3}(?:[.,]\d{3})+|\d+)$/.test(c)
  for (let i = 0; i < lineas.length; i++) {
    const enc = celdas(lineas[i].n); if (enc.length < 2 || lineas[i].tabla) continue
    const cols = enc.map((c, k) => k === 0 && /^(?:pisos?|plantas?|niveles|nivel)$/.test(c) ? null : campoDe(c)), reconocidas = cols.filter(Boolean).length
    const etiquetaFila = cols[0] === null && /^(?:piso|planta|nivel|sede|sucursal|torre|bloque|edificio|area|sector|zona|ubicacion|recinto|oficina|sala|departamento|unidad)/.test(enc[0])
    if (reconocidas < 2 && !(reconocidas >= 1 && etiquetaFila)) continue
    let j = i + 1, filas = 0
    for (; j < lineas.length; j++) {
      const fila = celdas(lineas[j].n)
      if (fila.length !== enc.length || !fila.some((c, k) => cols[k] && esNum(c))) break
      const l = lineas[j], rotulo = cols[0] === null ? fila[0] : ''
      const oc = celdas(l.orig), oe = celdas(lineas[i].orig), cita = oc.length === fila.length && oe.length === enc.length ? `${oe.join(' | ')}  →  ${oc.join(' | ')}`.slice(0, 170) : filaCompleta(l)
      const esTot = /^(?:total|suma|consolidado)/.test(rotulo)
      let ambito: string | null = null
      if (rotulo && !esTot) { const m = (/^\d+$/.test(rotulo) ? `${enc[0]} ${rotulo}` : rotulo).match(RE_AMBITO); ambito = m ? ambitoDe(m) : rotulo }
      fila.forEach((c, k) => { const campo = cols[k]; if (campo && esNum(c)) (cands[campo] ??= []).push({ valor: entero(c), fragmento: cita, pagina: l.pagina, ambito, total: esTot, interpretado: `${rotulo ? rotulo + ' ' : ''}${enc[k]} ${c}` }) })
      l.tabla = true; filas++
    }
    if (filas) { lineas[i].tabla = true; i = j - 1 }
  }
}

// ───────────────────────────── otros datos: dinero, porcentaje, medidas, autonomía, VLAN ─────────────────────────────
const MONTO = '(\\d{1,3}(?:\\.\\d{3})+(?:,\\d+)?|\\d{1,3}(?:,\\d{3})+|\\d+(?:[.,]\\d+)?)'
const RE_PRESUP = new RegExp(`(?:presupuesto|budget|monto|inversion|costo +(?:maximo|total|estimado)|tope|valor +(?:maximo|total|referencial)|disponibilidad +(?:de +)?(?:fondos|recursos))[^\\d\\n]{0,45}?${MONTO} *(mil +millones|millones|millon|mm|mil)?( *(?:pesos|clp|uf|usd|dolares|eur))?`, 'g')
const RE_MONEDA_ANTES = /(?:\bclp\b|\$|\bpesos\b|\buf\b|\busd\b|us\$|\bdolares\b|\beur\b)[ ]*$/
function monto(s: string): number {
  if (/^\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(s)) return parseFloat(s.replace(/\./g, '').replace(',', '.'))
  if (/^\d{1,3}(?:,\d{3})+$/.test(s)) return parseFloat(s.replace(/,/g, ''))
  return parseFloat(s.replace(',', '.'))
}
const RE_CREC = [
  /(?:crecimiento|holgura|expansion|escalabilidad|reserva|growth)[^.\n%]{0,40}?(\d+(?:[.,]\d+)?) *(?:%|por *ciento|percent)/g,
  /(\d+(?:[.,]\d+)?) *(?:%|por *ciento) *(?:de +)?(?:crecimiento|holgura|expansion|reserva|growth)/g,
]
const RE_DIM = /(?<![\d.,])(\d+(?:[.,]\d+)?) *(?:m|mts?|metros?)? *(?:x|×|por) *(\d+(?:[.,]\d+)?) *(?:m|mts?|metros?)\b/g
const RE_AREA = /(?<![\d.,])(\d{1,3}(?:\.\d{3})+|\d+(?:,\d+)?) *(?:m2|m²|mt2|mts2|metros +cuadrados|metros2)/g
const RE_ALTURA = /altura[^.\n\d]{0,25}(\d+(?:[.,]\d+)?) *(?:m|mts?|metros?)\b/g
const RE_AUTON = [
  /(?:autonomia|respaldo|backup|\bups\b|runtime|bateria)[^.\n]{0,40}?(\d+(?:[.,]\d+)?) *(minutos?|mins?|horas?|hrs?|h)\b/g,
  /(\d+(?:[.,]\d+)?) *(minutos?|mins?|horas?|hrs?|h) +de +(?:autonomia|respaldo|backup)/g,
]
const RE_VLAN_N = /(?<![\d.,])(\d+) *vlans\b|\bvlans *[:=] *(\d+)/g
const RE_VLAN_ID = /\bvlan *(?:id *)?[:#]? *(\d{1,4})\b/g

function extraerOtros(lineas: Linea[], cands: Record<string, Candidato[]>, alertas: Alerta[]) {
  const push = (campo: string, l: Linea, ini: number, fin: number, valor: number) =>
    (cands[campo] ??= []).push({ valor, fragmento: fragmento(l, ini, fin), pagina: l.pagina, ambito: null, total: RE_TOTAL.test(l.n), interpretado: l.n.slice(ini, fin).trim() })
  const idsVlan = new Map<number, Candidato>()
  for (const l of lineas) {
    if (l.tabla) continue
    const n = l.n
    for (const m of n.matchAll(RE_PRESUP)) {
      const ini = m.index!, fin = ini + m[0].length, unidad = m[3]?.trim() ?? '', antes = n.slice(0, ini + m[0].indexOf(m[1]))
      if (/uf|usd|dolares|eur/.test(unidad) || /(?:\buf\b|\busd\b|us\$|\bdolares\b|\beur\b)[ ]*$/.test(antes)) { alertas.push({ nivel: 'ambiguo', campo: 'presupuestoCLP', mensaje: `El presupuesto parece estar en otra moneda o en UF («${fragmento(l, ini, fin)}»). Conviértelo a CLP e ingrésalo a mano.` }); continue }
      const mult = /mill|mm/.test(m[2] ?? '') ? (/mil +millones/.test(m[2]) ? 1e9 : 1e6) : m[2] === 'mil' ? 1e3 : 1
      const v = Math.round(monto(m[1]) * mult), marcado = !!m[2] || !!unidad || RE_MONEDA_ANTES.test(antes)
      if (!marcado && v < 100000) { alertas.push({ nivel: 'ambiguo', campo: 'presupuestoCLP', mensaje: `Se encontró «${fragmento(l, ini, fin)}» sin unidad de moneda; no se interpretó como presupuesto.` }); continue }
      push('presupuestoCLP', l, ini, fin, v)
      if (/\+ *iva|mas +iva|\bneto\b|sin +iva/.test(n.slice(ini, fin + 25))) alertas.push({ nivel: 'ambiguo', campo: 'presupuestoCLP', mensaje: 'El presupuesto parece ser neto (+ IVA); NEXORA lo compara con IVA incluido. Ajusta el valor si corresponde.' })
    }
    for (const re of RE_CREC) for (const m of n.matchAll(re)) push('crecimiento', l, m.index!, m.index! + m[0].length, decimal(m[1]) / 100)
    for (const m of n.matchAll(RE_AREA)) push('areaM2', l, m.index!, m.index! + m[0].length, monto(m[1]))
    for (const m of n.matchAll(RE_ALTURA)) push('alturaM', l, m.index!, m.index! + m[0].length, decimal(m[1]))
    for (const m of n.matchAll(RE_DIM)) { const a = decimal(m[1]), b = decimal(m[2]); push('largoM', l, m.index!, m.index! + m[0].length, Math.max(a, b)); push('anchoM', l, m.index!, m.index! + m[0].length, Math.min(a, b)) }
    for (const re of RE_AUTON) for (const m of n.matchAll(re)) push('autonomiaUpsMin', l, m.index!, m.index! + m[0].length, Math.round(decimal(m[1]) * (/^h/.test(m[2]) ? 60 : 1)))
    for (const m of n.matchAll(RE_VLAN_N)) push('vlans', l, m.index!, m.index! + m[0].length, +(m[1] ?? m[2]))
    for (const m of n.matchAll(RE_VLAN_ID)) { const id = +m[1]; if (id >= 1 && id <= 4094 && !idsVlan.has(id)) idsVlan.set(id, { valor: id, fragmento: fragmento(l, m.index!, m.index! + m[0].length), pagina: l.pagina, interpretado: m[0] }) }
  }
  // Sin conteo explícito, las VLAN distintas nombradas («VLAN 10», «VLAN 20») dan una cuenta mínima.
  if (!cands.vlans && idsVlan.size) { const p = [...idsVlan.values()][0]; cands.vlans = [{ ...p, valor: idsVlan.size, interpretado: `${idsVlan.size} vlans (${[...idsVlan.keys()].join(', ')})` }] }
}

// ───────────────────────────── requerimientos cualitativos ─────────────────────────────
// «respaldo» a secas cuenta como respaldo energético (comportamiento original); se excluyen los respaldos de datos.
const RE_UPS_DEF = /\bups\b|\bsai\b|autonomia|bateria|generador|grupo electrogeno|energia de respaldo|\brespaldos?\b(?! +(?:de +)?(?:los +|las +|la +|el +)?(?:datos|informacion|archivos|bases?|nube|cloud|servidores|sistemas|correo|copias?|documentos?|configuraciones))/
const RE_UPS = RE_UPS_DEF
type DefDetalle = [TipoDetalle, string | ((m: RegExpMatchArray) => string), RegExp]
const DEFS: DefDetalle[] = [
  ['seguridad', 'Firewall', /\bfirewalls?\b|cortafuegos|\butm\b/],
  ['seguridad', 'VPN', /\bvpns?\b/],
  ['seguridad', 'IDS / IPS', /\bids\b|\bips\b|deteccion de intrusos|prevencion de intrusos/],
  ['seguridad', '802.1X / RADIUS / NAC', /802\.1x|\bradius\b|\bnac\b|control de acceso a la red/],
  ['seguridad', 'WiFi seguro (WPA2/WPA3)', /\bwpa[23]?\b/],
  ['seguridad', 'ACL', /\bacls?\b|listas? de control de acceso/],
  ['seguridad', 'Autenticación / control de acceso', /control de acceso|autenticacion|\bmfa\b|doble factor|\b2fa\b|multifactor/],
  ['seguridad', 'Cifrado', /cifrad\w+|encript\w+|encrypt\w+|\btls\b|\bssl\b|ipsec/],
  ['seguridad', 'Filtrado web / proxy', /filtrado (?:web|de contenido|de urls?)|\bproxy\b/],
  ['seguridad', 'Antivirus / antimalware', /antivirus|antimalware|\bedr\b|\bxdr\b/],
  ['seguridad', 'Seguridad de puertos', /port[- ]security|seguridad de puertos|dhcp snooping/],
  ['seguridad', 'DMZ', /\bdmz\b/],
  ['segmentacion', 'VLAN', /\bvlans?\b/],
  ['segmentacion', 'Segmentación / redes separadas', /segmentaci\w+|segmentar\w*|subredes?|aislamiento|redes? (?:separadas|aisladas)s?/],
  ['segmentacion', 'Red independiente / aislada', /\bredes? (?:de \w+ )?(?:independientes?|aislad[oa]s?|separad[oa]s?|dedicad[oa]s?)/],
  ['redundancia', 'Redundancia / alta disponibilidad', /redundan\w+|alta disponibilidad|\bha\b|failover|conmutacion por error|\bn\+1\b/],
  ['redundancia', 'Doble enlace / proveedor', /doble (?:enlace|isp|proveedor|salida)|(?:dos|2) (?:isp|proveedores?|enlaces|salidas)|enlaces? (?:redundantes?|de respaldo|secundari\w+)|multihoming/],
  ['redundancia', 'Stack / agregación de enlaces', /\bstack\w*|\blacp\b|etherchannel|agregacion de enlaces|link aggregation|\bmlag\b|\bvrrp\b|\bhsrp\b/],
  ['redundancia', 'Fuentes de poder redundantes', /fuentes? (?:de (?:poder|alimentacion) )?(?:redundantes?|duales?|dobles?)|doble fuente|dual psu/],
  ['ups', 'UPS / respaldo energético', RE_UPS_DEF],
  ['infraestructura', 'Sala de servidores / telecomunicaciones', /sala (?:de )?(?:servidores|telecomunicaciones|comunicaciones|tecnica)|data ?center|centro de datos|cuarto de (?:telecomunicaciones|comunicaciones|servidores)|\bmdf\b|\bidf\b|\brack\b/],
  ['norma', 'TIA/EIA-568', /tia[\/ -]?(?:eia[- ]?)?568/],
  ['norma', 'ISO/IEC 11801', /iso[\/ ]?iec[ -]?11801|\b11801\b/],
  ['norma', 'ANSI/TIA-942', /tia[- ]?942/],
  ['tecnico', m => `Cableado Cat ${m[1].toUpperCase()}`, /\bcat(?:egoria)?\.? ?(5e|6a|6|7a?)\b/],
  ['tecnico', 'Fibra óptica', /fibra(?: optica)?|\bos2\b|\bom[3-5]\b|monomodo|multimodo/],
  ['tecnico', m => m[1] ? `Enlaces ${m[1].replace(',', '.')} Gbps` : 'Gigabit Ethernet', /\b(1|2[.,]5|5|10|25|40|100) ?(?:gbps|gb\/s|gbe)\b|gigabit/],
  ['tecnico', 'PoE', /\bpoe\b|\bpoe\+{1,2}|802\.3(?:af|at|bt)/],
  ['tecnico', m => `WiFi ${m[0].replace(/wi-?fi ?/, '').toUpperCase()}`, /wi-?fi ?[4567]e?\b|802\.11(?:ac|ax|be|n)\b/],
  ['restriccion', 'Restricción declarada', /\b(?:restriccion\w*|limitacion\w*|prohibid\w+|obligatori\w+|exclusivamente|unicamente|no +(?:se +)?(?:puede|permite|debe)\w*|sin +obra +civil|reutilizar|canalizacion(?:es)? +existente\w*)\b/],
]
/** Oración (original) que contiene la posición idx del texto interpretado. */
function oracion(l: Linea, idx: number): string {
  let ini = 0
  for (const m of l.n.slice(0, idx).matchAll(/[.;] /g)) ini = m.index! + 2
  const mf = /[.;](?: |$)/.exec(l.n.slice(idx)), fin = mf ? idx + mf.index! + 1 : l.n.length
  return l.orig.slice(l.conv.aOriginal(ini, 'ini'), l.conv.aOriginal(fin, 'fin')).replace(/\s+/g, ' ').trim().slice(0, 200)
}
function extraerDetalles(lineas: Linea[]): Detalle[] {
  const out = new Map<string, Detalle>()
  const anota = (tipo: TipoDetalle, etiqueta: string, fragmento: string, pagina?: number) => {
    const k = `${tipo}|${etiqueta}`, prev = out.get(k)
    if (prev) prev.menciones++; else out.set(k, { tipo, etiqueta, fragmento, pagina, menciones: 1 })
  }
  for (const l of lineas) {
    if (l.tabla) continue
    for (const [tipo, et, re] of DEFS) {
      if (tipo === 'restriccion') { // los títulos («4. Restricciones») no son restricciones: se exige una oración completa
        if (l.n.length < 40) continue
        for (const m of l.n.matchAll(new RegExp(re.source, 'g'))) if (!negado(l.n, m.index!) || /^no/.test(m[0])) { const o = oracion(l, m.index!); anota(tipo, o, o, l.pagina) }
        continue
      }
      const m = l.n.match(re); if (!m || m.index === undefined || negado(l.n, m.index)) continue
      anota(tipo, typeof et === 'function' ? et(m) : et, fragmento(l, m.index, m.index + m[0].length), l.pagina)
    }
  }
  return [...out.values()]
}
/** Bandera sí/no con negación: «sin telefonía IP» no activa el requerimiento. */
function bandera(lineas: Linea[], re: RegExp): { valor: boolean; ev?: Evidencia } {
  let neg: Evidencia | undefined, pos: Evidencia | undefined, n = 0
  for (const l of lineas) {
    if (l.tabla) continue
    for (const m of l.n.matchAll(new RegExp(re.source, 'g'))) {
      const e: Evidencia = { fragmento: fragmento(l, m.index!, m.index! + m[0].length), pagina: l.pagina }
      if (negado(l.n, m.index!)) neg ??= { ...e, nota: 'El texto indica que NO se requiere.' }
      else { pos ??= e; n++ }
    }
  }
  if (pos) return { valor: true, ev: { ...pos, menciones: n } }
  return { valor: false, ev: neg }
}

// ───────────────────────────── API pública ─────────────────────────────
const RE_INVITADOS = /invitad[oa]s?|\bguests?\b|red de visitas|visitantes/

const RE_TELIP = /telefonia +ip|\bvoip\b|\banexos?\b|telefonos? +ip|ip +(?:telephony|phones?)|central +telefonica +ip|\bpbx\b|centralita/

export function parseReq(texto: string): Req {
  const { lineas, paginas } = prepararLineas(texto)
  const cands: Record<string, Candidato[]> = {}, alertas: Alerta[] = []
  extraerTablas(lineas, cands)
  extraerCantidades(lineas, cands)
  extraerOtros(lineas, cands, alertas)

  const fuentes: Record<string, string> = {}, evidencia: Record<string, Evidencia> = {}, conflictos: Record<string, Candidato[]> = {}
  const val: Record<string, number | null> = {}
  for (const campo of [...CAMPOS_NUM, 'presupuestoCLP', 'crecimiento', 'areaM2', 'largoM', 'anchoM', 'alturaM', 'autonomiaUpsMin', 'vlans']) {
    const r = resolver(campo, cands[campo] ?? [])
    val[campo] = r.valor; alertas.push(...r.alertas)
    if (r.valor !== null) { fuentes[campo === 'presupuestoCLP' ? 'presupuesto' : campo] = r.interpretado!; evidencia[campo] = r.ev! }
    if (r.conflicto) conflictos[campo] = r.conflicto
  }
  const flags: Record<'invitados' | 'ups' | 'telefoniaIP', boolean> = { invitados: false, ups: false, telefoniaIP: false }
  for (const [k, re] of [['invitados', RE_INVITADOS], ['ups', RE_UPS], ['telefoniaIP', RE_TELIP]] as const) {
    const b = bandera(lineas, re); flags[k] = b.valor
    if (b.ev) { evidencia[k] = b.ev; fuentes[k] = b.ev.fragmento }
  }
  const n = (k: string) => val[k] ?? null
  return {
    usuarios: n('usuarios'), pcs: n('pcs'), camaras: n('camaras'), aps: n('aps'), impresoras: n('impresoras'), telefonos: n('telefonos'), pisos: n('pisos'),
    presupuestoCLP: n('presupuestoCLP'), crecimiento: n('crecimiento'),
    invitados: flags.invitados, ups: flags.ups, telefoniaIP: flags.telefoniaIP,
    fuentes,
    habitaciones: n('habitaciones'), puntosRed: n('puntosRed'), servidores: n('servidores'),
    areaM2: n('areaM2'), largoM: n('largoM'), anchoM: n('anchoM'), alturaM: n('alturaM'), autonomiaUpsMin: n('autonomiaUpsMin'), vlans: n('vlans'),
    evidencia, candidatos: conflictos, alertas, detalles: extraerDetalles(lineas), paginas,
  }
}

export interface Analisis { faltantes: string[]; advertencias: string[]; bloqueante: boolean; ambiguos: string[]; contradicciones: string[]; noModelados: string[] }
/** Detecta información faltante, ambigua e inconsistente antes de generar. No inventa datos: los supuestos se declaran en generar(). */
export function analizar(r: Req): Analisis {
  const faltantes: string[] = [], advertencias: string[] = [], ambiguos: string[] = [], contradicciones: string[] = [], noModelados: string[] = []
  if (r.usuarios === null && r.pcs === null) faltantes.push('Cantidad de usuarios o computadores (obligatorio)')
  if (r.pisos === null) faltantes.push('Cantidad de pisos (se asumirá 1)')
  if (r.crecimiento === null) faltantes.push('Crecimiento esperado (se asumirá 30 %)')
  if (r.presupuestoCLP === null) faltantes.push('Presupuesto del cliente (la comparación quedará pendiente)')
  faltantes.push('Dimensiones reales del edificio (se usa una planta tipo estimada de 24 × 14 m)')
  if (r.ups && r.autonomiaUpsMin == null) faltantes.push('Autonomía del respaldo energético (minutos): se aplica el factor de carga del perfil')
  if (r.usuarios !== null && r.pcs !== null && r.pcs > r.usuarios) advertencias.push('Hay más computadores que usuarios: confirmar.')
  if (r.telefoniaIP && r.telefonos === null) advertencias.push('Telefonía IP sin cantidad: se asumirá un teléfono por computador.')
  for (const a of r.alertas ?? []) {
    if (a.nivel === 'contradiccion') { if (a.campo && (r as unknown as Record<string, unknown>)[a.campo] == null) contradicciones.push(a.mensaje) }
    else if (a.nivel === 'ambiguo') ambiguos.push(a.mensaje)
  }
  const dec = (k: string, t: string) => { const v = (r as unknown as Record<string, unknown>)[k]; if (v != null) noModelados.push(t.replace('{v}', String(v))) }
  dec('servidores', 'Servidores declarados: {v} (el generador aún no dimensiona sala de servidores).')
  dec('habitaciones', 'Habitaciones declaradas: {v}.')
  dec('puntosRed', 'Puntos de red declarados: {v} (el generador cablea un punto por equipo final).')
  if (r.largoM != null && r.anchoM != null) noModelados.push(`Dimensiones indicadas: ${r.largoM} × ${r.anchoM} m (la planta tipo sigue siendo 24 × 14 m).`)
  else if (r.areaM2 != null) noModelados.push(`Superficie indicada: ${r.areaM2} m² (la planta tipo sigue siendo 24 × 14 m).`)
  dec('autonomiaUpsMin', 'Autonomía de UPS solicitada: {v} min (el dimensionamiento usa el factor de carga del perfil).')
  dec('vlans', 'VLAN solicitadas: {v} (el generador usa 5 VLAN fijas por función).')
  const TITULO: Partial<Record<TipoDetalle, string>> = { seguridad: 'Seguridad', redundancia: 'Redundancia', norma: 'Normas', tecnico: 'Requisitos técnicos', restriccion: 'Restricciones' }
  for (const [t, titulo] of Object.entries(TITULO)) {
    const ds = (r.detalles ?? []).filter(d => d.tipo === t)
    if (ds.length) noModelados.push(`${titulo} declaradas: ${ds.map(d => d.etiqueta).join('; ')}.`)
  }
  return { faltantes, advertencias, bloqueante: r.usuarios === null && r.pcs === null, ambiguos, contradicciones, noModelados }
}

/** Cuántos requerimientos se reconocieron (cantidades, requisitos sí/no y requerimientos cualitativos). */
export function contarDetectados(r: Req): number {
  const x = r as unknown as Record<string, unknown>
  const nums = ['usuarios', 'pcs', 'camaras', 'aps', 'impresoras', 'telefonos', 'pisos', 'presupuestoCLP', 'crecimiento', 'habitaciones', 'puntosRed', 'servidores', 'areaM2', 'autonomiaUpsMin', 'vlans'].filter(k => x[k] != null).length
  return nums + (r.largoM != null && r.anchoM != null ? 1 : 0) + [r.invitados, r.ups, r.telefoniaIP].filter(Boolean).length + (r.detalles?.length ?? 0)
}
