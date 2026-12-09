import { describe, it, expect } from 'vitest'
import { lineasDePagina, reflujo, ensamblar, textoDePagina, type ItemTexto } from './documento'
import { extraerPdf, ErrorLectura } from './pdfLector'
import { crearPdf } from './pdfPrueba'
import { parseReq } from './requerimientos'

const it_ = (str: string, x: number, y: number, w = str.length * 5.5, h = 11): ItemTexto => ({ str, x, y, w, h })

describe('reconstrucción de líneas', () => {
  it('ordena por posición y separa celdas de tabla con tabulación', () => {
    const l = lineasDePagina([it_('45', 300, 700), it_('Computadores', 72, 700), it_('Título', 72, 750)])
    expect(l).toEqual(['Título', 'Computadores\t45'])
  })
  it('une palabras cercanas con espacio y fragmentos pegados sin espacio', () => {
    expect(lineasDePagina([it_('45', 72, 700), it_('computadores', 72 + 11 + 3, 700)])).toEqual(['45 computadores'])
    expect(lineasDePagina([it_('Com', 72, 700, 16.5), it_('putadores', 88.5, 700)])).toEqual(['Computadores'])
  })
  it('tolera pequeñas diferencias de altura en la misma línea', () => expect(lineasDePagina([it_('a', 72, 700), it_('b', 90, 703)])).toEqual(['a b']))
})
describe('reflujo de párrafos', () => {
  it('une líneas cortadas, sin tocar listas, títulos ni filas de tabla', () => {
    expect(reflujo(['Se instalarán 45', 'computadores en total.', '• Cámaras IP: 8', 'Usuarios\t60', 'Computadores\t45'])).toEqual(['Se instalarán 45 computadores en total.', '• Cámaras IP: 8', 'Usuarios\t60', 'Computadores\t45'])
  })
  it('une un número que cae al inicio de la línea siguiente tras un conector', () => expect(reflujo(['Se espera un crecimiento del', '30 % en tres años.'])).toEqual(['Se espera un crecimiento del 30 % en tres años.']))
  it('no une un título con la fila de datos siguiente', () => expect(reflujo(['Usuarios', '60'])).toEqual(['Usuarios', '60']))
  it('recompone palabras cortadas con guion', () => expect(reflujo(['la conectivi-', 'dad del edificio'])).toEqual(['la conectividad del edificio']))
})
describe('diagnóstico de la extracción', () => {
  it('inserta marcadores de página y marca el texto como correcto', () => {
    const e = ensamblar(['Primera página con texto suficiente.', 'Segunda página con más texto.'])
    expect(e.estado).toBe('ok'); expect(e.paginas).toBe(2); expect(e.texto).toContain('--- Página 2 ---'); expect(e.aviso).toBeUndefined()
  })
  it('advierte cuando ninguna página tiene texto (PDF escaneado)', () => {
    const e = ensamblar(['', '  ', '3']); expect(e.estado).toBe('sin_texto'); expect(e.aviso).toMatch(/escaneado/); expect(e.paginasSinTexto).toEqual([1, 2, 3])
  })
  it('advierte de páginas sueltas sin texto sin descartar el resto', () => {
    const e = ensamblar(['Hay texto en esta página.', '', 'Y también aquí hay texto.']); expect(e.estado).toBe('parcial'); expect(e.paginasSinTexto).toEqual([2]); expect(e.aviso).toMatch(/página 2/)
  })
})

describe('PDF real (pdf.js, local)', () => {
  const leer = async (b: Uint8Array) => extraerPdf(b, await import('pdfjs-dist/legacy/build/pdf.mjs') as unknown as typeof import('pdfjs-dist'))
  const fila = (y: number, ...c: string[]) => c.map((t, i) => ({ x: 72 + i * 130, y, t }))
  const doc = () => crearPdf([  // pdf.js toma posesión del búfer al leerlo: cada lectura necesita el suyo
    [{ x: 72, y: 780, t: 'Bases del proyecto de red', tam: 16 },
     { x: 72, y: 750, t: 'La oficina tiene sesenta trabajadores y cuarenta y cinco computadores.' },
     { x: 72, y: 735, t: 'Se solicitan ocho cámaras IP y seis access points en dos pisos. Se espera un crecimiento del' },
     { x: 72, y: 722, t: '30 % en la capacidad.' },
     { x: 72, y: 700, t: '• Impresoras: 3' }],
    [...fila(780, 'Piso', 'Usuarios', 'Computadores'), ...fila(765, '1', '30', '22'), ...fila(750, '2', '30', '23'), ...fila(735, 'Total', '60', '45'),
     { x: 72, y: 700, t: 'Presupuesto máximo: $ 12.500.000 + IVA' }],
  ])
  it('extrae el texto de TODAS las páginas con sus marcadores', async () => {
    const e = await leer(doc())
    expect(e.paginas).toBe(2); expect(e.estado).toBe('ok')
    expect(e.texto).toContain('--- Página 1 ---'); expect(e.texto).toContain('--- Página 2 ---')
    expect(e.texto).toContain('sesenta trabajadores y cuarenta y cinco computadores'); expect(e.texto).toContain('Piso\tUsuarios\tComputadores')
  })
  it('de PDF a requerimientos: párrafos, lista, tabla, página y fragmento original', async () => {
    const r = parseReq((await leer(doc())).texto)
    expect([r.usuarios, r.pcs, r.camaras, r.aps, r.pisos, r.impresoras, r.presupuestoCLP, r.crecimiento]).toEqual([60, 45, 8, 6, 2, 3, 12_500_000, 0.3])
    expect(r.evidencia!.camaras.fragmento).toContain('ocho cámaras IP'); expect(r.evidencia!.camaras.pagina).toBe(1)
    expect(r.evidencia!.presupuestoCLP.pagina).toBe(2); expect(r.evidencia!.pcs.pagina).toBe(2) // el total de la tabla (p. 2) prevalece sobre la mención del párrafo
    expect(r.evidencia!.usuarios.menciones).toBeGreaterThan(1); expect(r.paginas).toBe(2)
  })
  it('PDF sin texto: avisa y no inventa requerimientos', async () => {
    const e = await leer(crearPdf([[], []]))
    expect(e.estado).toBe('sin_texto'); expect(e.aviso).toBeTruthy()
    const r = parseReq(e.texto); expect([r.usuarios, r.pcs, r.camaras]).toEqual([null, null, null])
  })
  it('PDF con una página sin texto: la señala', async () => {
    const e = await leer(crearPdf([[{ x: 72, y: 780, t: 'Se requieren 12 usuarios y 10 computadores.' }], []]))
    expect(e.estado).toBe('parcial'); expect(e.paginasSinTexto).toEqual([2]); expect(parseReq(e.texto).usuarios).toBe(12)
  })
  it('archivo que no es PDF: error claro', async () => {
    await expect(leer(new TextEncoder().encode('esto no es un pdf'))).rejects.toBeInstanceOf(ErrorLectura)
  })
  it('textoDePagina equivale al flujo usado por el lector', () => expect(textoDePagina([it_('Hola', 72, 700)])).toBe('Hola'))
})
