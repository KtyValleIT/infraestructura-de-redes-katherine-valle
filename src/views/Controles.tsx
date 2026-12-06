import { useEffect, type ReactNode } from 'react'
import { Monitor, Phone, Video, Printer, Wifi, Server, BrickWall, DoorOpen, AppWindow, SquareDashed, Trash2, Pencil } from 'lucide-react'
import { useStore, type Herramienta } from '../store'
import { TIPOS_FINAL, eliminable, type TipoFinal } from '../engine/edicion'

/** Barra flotante con grupos rotulados. */
export const Barra = ({ children }: { children: ReactNode }) => <div className="tb noprint">{children}</div>
export const Grupo = ({ t, children }: { t: string; children: ReactNode }) => <div className="tbg"><span className="tbc">{t}</span><div className="tbr">{children}</div></div>
/** Control segmentado. `activo(k)` decide qué segmentos aparecen marcados (permite selección múltiple). */
export function Seg<K extends string | number>({ items, activo, onPick }: { items: { k: K; t: string; tip?: string }[]; activo: (k: K) => boolean; onPick: (k: K) => void }) {
  return <div className="seg" role="group">{items.map(i => <button key={String(i.k)} className={activo(i.k) ? 'on' : ''} aria-pressed={activo(i.k)} title={i.tip} onClick={() => onPick(i.k)}>{i.t}</button>)}</div>
}
export const Tgl = ({ on, onClick, icon, t, tip, off }: { on: boolean; onClick: () => void; icon?: ReactNode; t: string; tip?: string; off?: boolean }) =>
  <button className={'tgl' + (on ? ' on' : '')} aria-pressed={on} title={tip} onClick={onClick} disabled={off}>{icon}{t}</button>
export const Desliz = ({ icon, t, tip, value, min, max, step, onChange, off }: { icon?: ReactNode; t: string; tip?: string; value: number; min: number; max: number; step: number; onChange: (n: number) => void; off?: boolean }) =>
  <label className={'dsl' + (off ? ' off' : '')} title={tip}>{icon}{t}<input type="range" min={min} max={max} step={step} value={value} disabled={off} onChange={e => onChange(+e.target.value)} /></label>
export function BotonEditar() {
  const { editar, setEditar } = useStore()
  return <Tgl on={editar} onClick={() => setEditar(!editar)} icon={<Pencil size={14} />} t={editar ? 'Editando' : 'Editar'} tip="Agregar, mover y quitar equipos, racks y estructura" />
}

const ICO = 15
const HERR: { h: Exclude<Herramienta, null>; t: string; icon: ReactNode; tip: string; arq: boolean }[] = [
  { h: 'pc', t: 'Computador', icon: <Monitor size={ICO} />, tip: 'Clic en el plano para colocar', arq: false },
  { h: 'telefono', t: 'Teléfono IP', icon: <Phone size={ICO} />, tip: 'Clic en el plano para colocar', arq: false },
  { h: 'camara', t: 'Cámara IP', icon: <Video size={ICO} />, tip: 'Clic en el plano para colocar', arq: false },
  { h: 'impresora', t: 'Impresora', icon: <Printer size={ICO} />, tip: 'Clic en el plano para colocar', arq: false },
  { h: 'ap', t: 'Access point', icon: <Wifi size={ICO} />, tip: 'Clic en el plano para colocar', arq: false },
  { h: 'rack', t: 'Rack', icon: <Server size={ICO} />, tip: 'Rack vacío de 24 U', arq: false },
  { h: 'muro', t: 'Muro', icon: <BrickWall size={ICO} />, tip: 'Dos clics: inicio y fin', arq: true },
  { h: 'puerta', t: 'Puerta', icon: <DoorOpen size={ICO} />, tip: 'Clic sobre un muro', arq: true },
  { h: 'ventana', t: 'Ventana', icon: <AppWindow size={ICO} />, tip: 'Clic sobre un muro', arq: true },
  { h: 'ambiente', t: 'Ambiente', icon: <SquareDashed size={ICO} />, tip: 'Dos clics: esquinas opuestas', arq: true },
]
export const NOMBRE_HERR = (h: Exclude<Herramienta, null>) => HERR.find(x => x.h === h)!.t
/** Panel lateral de herramientas (solo visible en modo edición) con pista contextual y atajos. */
export function PanelHerramientas({ arquitectura = false, pista }: { arquitectura?: boolean; pista?: string }) {
  const { editar, herramienta, setHerramienta, sel, p, quitar } = useStore()
  useEffect(() => { if (!editar) return
    const k = (e: KeyboardEvent) => { if (/INPUT|SELECT|TEXTAREA/.test((e.target as Element).tagName)) return
      if ((e.key === 'Delete' || e.key === 'Backspace') && sel && eliminable(p, sel)) quitar(sel)
      if (e.key === 'Escape') setHerramienta(null) }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [editar, sel, p, quitar, setHerramienta])
  if (!editar) return null
  const lista = (arq: boolean) => HERR.filter(x => x.arq === arq).map(x => <button key={x.h} className={'hr' + (herramienta === x.h ? ' on' : '')} aria-pressed={herramienta === x.h} title={x.tip} onClick={() => setHerramienta(herramienta === x.h ? null : x.h)}>{x.icon}<span>{x.t}</span></button>)
  const puede = !!sel && eliminable(p, sel)
  return <aside className="panel noprint" aria-label="Herramientas de edición">
    <div className="pista"><b>{herramienta ? `Colocando: ${NOMBRE_HERR(herramienta)}` : 'Modo edición'}</b><span>{pista ?? (herramienta ? 'Clic en el piso para colocar.' : 'Arrastra equipos y racks para moverlos. Elige una herramienta para agregar.')}</span><small><kbd>Esc</kbd> cancela · <kbd>Supr</kbd> elimina</small></div>
    <h6>Equipos</h6><div className="hrs">{lista(false)}</div>
    {arquitectura && <><h6>Estructura</h6><div className="hrs">{lista(true)}</div></>}
    <button className="hr del" disabled={!puede} onClick={() => sel && quitar(sel)} title="Elimina la selección (tecla Supr)"><Trash2 size={ICO} /><span>{puede ? `Eliminar ${sel}` : 'Eliminar selección'}</span></button>
    {!puede && <small className="mut">Selecciona un equipo, rack, muro, abertura o ambiente. Los equipos dentro de un rack y el último rack no se eliminan aquí.</small>}
  </aside>
}
export { TIPOS_FINAL }
export type { TipoFinal }
