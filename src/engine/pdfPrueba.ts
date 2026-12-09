/** Generador mínimo de PDF para pruebas: texto Helvetica posicionado, páginas sin texto (para simular escaneos) y nada más.
 *  Evita guardar archivos binarios en el repositorio. Codificación Latin-1 (WinAnsi), suficiente para texto en español. */
export interface TextoPdf { x: number; y: number; t: string; tam?: number }
const esc = (s: string) => s.replace(/[\\()]/g, m => '\\' + m)

export function crearPdf(paginas: TextoPdf[][]): Uint8Array {
  const o: string[] = []
  o[0] = '<< /Type /Catalog /Pages 2 0 R >>'
  o[1] = `<< /Type /Pages /Kids [${paginas.map((_, i) => `${4 + i * 2} 0 R`).join(' ')}] /Count ${paginas.length} >>`
  o[2] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'
  paginas.forEach((items, i) => {
    const flujo = items.length ? items.map(t => `BT /F1 ${t.tam ?? 11} Tf ${t.x} ${t.y} Td (${esc(t.t)}) Tj ET`).join('\n') : '0.8 g 50 50 400 600 re f' // sin texto: solo un rectángulo
    o[3 + i * 2] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + i * 2} 0 R >>`
    o[4 + i * 2] = `<< /Length ${flujo.length} >>\nstream\n${flujo}\nendstream`
  })
  let s = '%PDF-1.4\n'
  const off = o.map((cuerpo, i) => { const p = s.length; s += `${i + 1} 0 obj\n${cuerpo}\nendobj\n`; return p })
  const xref = s.length
  s += `xref\n0 ${o.length + 1}\n0000000000 65535 f \n` + off.map(p => String(p).padStart(10, '0') + ' 00000 n \n').join('')
  s += `trailer\n<< /Size ${o.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`
  return Uint8Array.from(s, c => c.charCodeAt(0) & 0xff)
}
