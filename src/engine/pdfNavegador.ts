import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { extraerPdf } from './pdfLector'
import type { Extraccion } from './documento'

/** Lector de PDF para el navegador. pdf.js y su worker se empaquetan con la aplicación (sin CDN ni red) y se cargan solo al abrir un PDF. */
export async function leerPdfNavegador(archivo: File, progreso?: (pagina: number, total: number) => void): Promise<Extraccion> {
  const lib = await import('pdfjs-dist')
  lib.GlobalWorkerOptions.workerSrc = workerUrl
  return extraerPdf(new Uint8Array(await archivo.arrayBuffer()), lib, progreso)
}
