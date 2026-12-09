import { ensamblar, textoDePagina, type Extraccion, type ItemTexto } from './documento'

/** pdf.js se inyecta (en el navegador se carga bajo demanda; en las pruebas, la versión legacy para Node). */
type Lib = typeof import('pdfjs-dist')

export class ErrorLectura extends Error {}

/** Lee TODAS las páginas de un PDF y devuelve su texto, con marcadores de página. Todo ocurre localmente.
 *  Nota: pdf.js toma posesión del búfer `datos` (queda inutilizable tras la lectura). */
export async function extraerPdf(datos: Uint8Array, lib: Lib, progreso?: (pagina: number, total: number) => void): Promise<Extraccion> {
  const tarea = lib.getDocument({ data: datos })
  let doc
  try { doc = await tarea.promise }
  catch (e) {
    const n = (e as { name?: string }).name
    if (n === 'PasswordException') throw new ErrorLectura('El PDF está protegido con contraseña. Quita la protección y vuelve a cargarlo.')
    if (n === 'InvalidPDFException') throw new ErrorLectura('El archivo no es un PDF válido o está dañado.')
    throw new ErrorLectura('No se pudo abrir el PDF.')
  }
  try {
    const textos: string[] = []
    for (let p = 1; p <= doc.numPages; p++) {
      progreso?.(p, doc.numPages)
      const pagina = await doc.getPage(p), contenido = await pagina.getTextContent()
      const items: ItemTexto[] = []
      for (const it of contenido.items) if ('str' in it) items.push({ str: it.str, x: it.transform[4], y: it.transform[5], w: it.width, h: it.height || Math.abs(it.transform[3]) })
      textos.push(textoDePagina(items)); pagina.cleanup()
    }
    return ensamblar(textos)
  } finally { await tarea.destroy() }
}
