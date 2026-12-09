import { useRef, useState, type DragEvent, type KeyboardEvent } from 'react'
import { CloudUpload, FileText, LoaderCircle, TriangleAlert, X } from 'lucide-react'

export type FaseDoc = 'leyendo' | 'listo' | 'parcial' | 'sin_texto' | 'error'
export interface EstadoDoc { nombre: string; bytes: number; tipo: 'PDF' | 'TXT'; fase: FaseDoc; paginas?: number; progreso?: number; aviso?: string }
const PILL: Record<FaseDoc, [string, string]> = {
  leyendo: ['s-pendiente', 'Leyendo…'], listo: ['s-cumple', 'Texto extraído'], parcial: ['s-advertencia', 'Texto parcial'],
  sin_texto: ['s-no_cumple', 'Sin texto extraíble'], error: ['s-no_cumple', 'No se pudo leer'],
}
const tam = (b: number) => b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`

/** Zona de carga de documentos (TXT o PDF): arrastrar y soltar o elegir. Muestra nombre, páginas, estado de extracción y datos detectados. */
export default function ZonaDocumento({ doc, detectados, onArchivo, onQuitar }: { doc: EstadoDoc | null; detectados: number | null; onArchivo: (f: File, extra: number) => void; onQuitar: () => void }) {
  const entrada = useRef<HTMLInputElement>(null), prof = useRef(0)
  const [sobre, setSobre] = useState(false)
  const elegir = () => entrada.current?.click()
  const soltar = (e: DragEvent) => {
    e.preventDefault(); prof.current = 0; setSobre(false)
    const fs = [...e.dataTransfer.files]; if (fs.length) onArchivo(fs[0], fs.length - 1)
  }
  const teclado = (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); elegir() } }
  const arrastre = {
    onDragOver: (e: DragEvent) => e.preventDefault(),
    onDragEnter: (e: DragEvent) => { e.preventDefault(); prof.current++; setSobre(true) },
    onDragLeave: () => { if (--prof.current <= 0) { prof.current = 0; setSobre(false) } },
    onDrop: soltar,
  }
  const input = <input ref={entrada} type="file" hidden accept=".txt,.pdf,text/plain,application/pdf" onChange={e => { const f = e.target.files?.[0]; if (f) onArchivo(f, 0); e.target.value = '' }} />
  if (!doc) return <div className={'dz' + (sobre ? ' on' : '')} role="button" tabIndex={0} aria-label="Cargar un documento TXT o PDF" onClick={elegir} onKeyDown={teclado} {...arrastre}>
    <span className="ic"><CloudUpload size={22} /></span>
    <b>{sobre ? 'Suelta el documento aquí' : 'Arrastra un documento o haz clic para elegirlo'}</b>
    <small>TXT o PDF con texto · se lee en tu equipo, sin enviarlo a ningún servicio</small>{input}
  </div>
  const [clase, etiqueta] = PILL[doc.fase]
  return <div className={'doc' + (sobre ? ' on' : '')} {...arrastre}>
    <span className="ic"><FileText size={22} /></span>
    <div className="cu">
      <div className="nm" title={doc.nombre}>{doc.nombre}</div>
      <div className="meta" aria-live="polite">
        <span className={'pill ' + clase}>{doc.fase === 'leyendo' && <LoaderCircle size={12} className="giro" />}{(doc.fase === 'sin_texto' || doc.fase === 'parcial' || doc.fase === 'error') && <TriangleAlert size={12} />}{etiqueta}</span>
        <span className="chip">{doc.tipo}</span>
        {doc.paginas !== undefined && <span className="chip">{doc.paginas} {doc.paginas === 1 ? 'página' : 'páginas'}</span>}
        <span className="chip">{tam(doc.bytes)}</span>
        {doc.fase === 'leyendo' && doc.paginas !== undefined && doc.progreso !== undefined && <span className="chip">página {doc.progreso} de {doc.paginas}</span>}
        {detectados !== null && doc.fase !== 'leyendo' && doc.fase !== 'error' && doc.fase !== 'sin_texto' && <span className="chip dato">{detectados} {detectados === 1 ? 'requerimiento detectado' : 'requerimientos detectados'}</span>}
      </div>
      {doc.fase === 'leyendo' && <div className="bar" style={{ marginTop: 8 }}><i style={{ width: `${doc.paginas ? Math.round(((doc.progreso ?? 0) / doc.paginas) * 100) : 8}%` }} /></div>}
      {doc.aviso && <div className="warn" role="alert" style={{ marginTop: 8 }}>{doc.aviso}</div>}
    </div>
    <button className="btn" onClick={elegir} title="Cargar otro documento">Cambiar</button>
    <button className="btn x" onClick={onQuitar} aria-label="Quitar documento" title="Quitar documento"><X size={14} /></button>{input}
  </div>
}
