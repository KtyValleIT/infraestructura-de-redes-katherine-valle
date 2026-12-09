import { useEffect, useState, type ReactNode } from 'react'
import { altoInterior, losaDe, totalPisos, cambiarAlturaPiso } from '../engine/alturas'
import { Cable as IcoCable, Monitor, Phone, Video, Printer, Wifi, Server, BrickWall, DoorOpen, AppWindow, SquareDashed, Trash2, Pencil, Ruler, Armchair, RotateCw, RefreshCw } from 'lucide-react'
import { MUEBLES, TIPOS_MUEBLE, NIVELES, dimsDe, advertencias, type NivelMob } from '../engine/mobiliario'
import type { TipoMueble } from '../engine/types'
import { useStore, type Herramienta } from '../store'
import { huellaDe, HUELLA_TIPO } from '../engine/planta'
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
  { h: 'cable', t: 'Conectar cable', icon: <IcoCable size={ICO} />, tip: 'Origen, destino y puertos; vista previa antes de confirmar', arq: false },
  { h: 'rack', t: 'Rack', icon: <Server size={ICO} />, tip: 'Rack vacío de 24 U', arq: false },
  { h: 'muro', t: 'Muro', icon: <BrickWall size={ICO} />, tip: 'Dos clics: inicio y fin', arq: true },
  { h: 'puerta', t: 'Puerta', icon: <DoorOpen size={ICO} />, tip: 'Clic sobre un muro', arq: true },
  { h: 'ventana', t: 'Ventana', icon: <AppWindow size={ICO} />, tip: 'Clic sobre un muro', arq: true },
  { h: 'mobiliario', t: 'Mobiliario', icon: <Armchair size={ICO} />, tip: 'Muebles referenciales: elige uno de la biblioteca y haz clic en el piso', arq: false },
  { h: 'ambiente', t: 'Ambiente', icon: <SquareDashed size={ICO} />, tip: 'Dos clics: esquinas opuestas', arq: true },
]
export const NOMBRE_HERR = (h: Exclude<Herramienta, null>) => HERR.find(x => x.h === h)!.t
/** Panel lateral de herramientas (solo visible en modo edición) con pista contextual y atajos. */
export function PanelHerramientas({ arquitectura = false, pista }: { arquitectura?: boolean; pista?: string }) {
  const { editar, herramienta, setHerramienta, sel, p, quitar, mobTipo, setMobTipo, mobPrev, mobRot, rotarMob, quitarMob, regenerarMob, regenerarTodoMob } = useStore(); const mueble = sel ? p.mobiliario?.find(m => m.id === sel) : undefined
  const [min, setMin] = useState(() => { try { return localStorage.getItem('nexora.herr.min') === '1' } catch { return false } }) // panel compacto: deja más espacio al plano
  const alternar = () => setMin(v => { try { localStorage.setItem('nexora.herr.min', v ? '0' : '1') } catch {} return !v })
  useEffect(() => { if (!editar) return
    const k = (e: KeyboardEvent) => { if (/INPUT|SELECT|TEXTAREA/.test((e.target as Element).tagName)) return
      if ((e.key === 'Delete' || e.key === 'Backspace') && sel && (mueble || eliminable(p, sel))) (mueble ? quitarMob : quitar)(sel)
      if ((e.key === 'r' || e.key === 'R') && herramienta === 'mobiliario') rotarMob(mueble?.id ?? '')
    }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [editar, sel, p, quitar, setHerramienta, mueble, quitarMob, rotarMob, herramienta])
  if (!editar) return null
  const lista = (arq: boolean) => HERR.filter(x => x.arq === arq && x.h !== 'mobiliario').map(x => <button key={x.h} className={'hr' + (herramienta === x.h ? ' on' : '')} aria-pressed={herramienta === x.h} title={x.tip} onClick={() => setHerramienta(herramienta === x.h ? null : x.h)}>{x.icon}<span>{x.t}</span></button>)
  const puede = !!sel && (!!mueble || eliminable(p, sel)); const prevAv = herramienta === 'mobiliario' && mobPrev ? advertencias(p, { id: '__p', tipo: mobTipo, piso: mobPrev.piso, rot: mobRot, x: Math.round(mobPrev.x * 4) / 4, z: Math.round(mobPrev.z * 4) / 4 }) : []
  const avSel = mueble ? advertencias(p, mueble) : []; const grupos = [...new Set(TIPOS_MUEBLE.map(t => MUEBLES[t].g))]
  return <aside className={'panel noprint' + (min ? ' min' : '')} aria-label="Herramientas de edición">
    <button className="hr" aria-expanded={!min} title={min ? 'Expandir el panel de herramientas' : 'Compactar el panel de herramientas'} onClick={alternar}><span>{min ? '»' : '« Compactar'}</span>{min && <b aria-hidden>»</b>}</button>
    <div className="pista"><b>{herramienta === 'cable' ? 'Conectando cable' : herramienta ? `Colocando: ${NOMBRE_HERR(herramienta)}` : 'Modo edición'}</b><span>{pista ?? (herramienta === 'cable' ? 'Clic en el origen y luego en el destino; confirma en el panel.' : herramienta ? 'Clic en el piso para colocar.' : 'Arrastra equipos y racks para moverlos. Elige una herramienta para agregar.')}</span><small><kbd>Esc</kbd> cancela · <kbd>Supr</kbd> elimina</small></div>
    <h6>Equipos</h6><div className="hrs">{lista(false)}</div>
    {arquitectura && <><h6>Estructura</h6><div className="hrs">{lista(true)}</div></>}
    <h6>Mobiliario <small className="mut">(referencial)</small></h6>
    <div className="hrs"><button className={'hr' + (herramienta === 'mobiliario' ? ' on' : '')} aria-pressed={herramienta === 'mobiliario'} title="Muebles decorativos: no cuentan en presupuesto ni inventario" onClick={() => setHerramienta(herramienta === 'mobiliario' ? null : 'mobiliario')}><Armchair size={ICO} /><span>Mobiliario</span></button></div>
    {!min && <label className="note" style={{ display: 'block' }} title="Nivel de la ambientación automática; al cambiarlo puedes regenerar todo el edificio">Ambientación<br /><select aria-label="Nivel de ambientación" value={p.mobNivel ?? 'profesional'} onChange={e => { const n = e.target.value as NivelMob; if (window.confirm(`¿Regenerar la ambientación de todo el edificio con nivel ${NIVELES[n].n}? Se reemplaza la ambientación automática; los muebles colocados a mano se conservan. Equipos, cables y racks no se tocan.`)) regenerarTodoMob(n) }} style={{ width: '100%' }}>{(Object.keys(NIVELES) as NivelMob[]).map(k => <option key={k} value={k}>{NIVELES[k].n}</option>)}</select></label>}
    {herramienta === 'mobiliario' && !min && <>
      <select aria-label="Biblioteca de mobiliario" value={mobTipo} onChange={e => setMobTipo(e.target.value as TipoMueble)} style={{ width: '100%' }}>{grupos.map(g => <optgroup key={g} label={g}>{TIPOS_MUEBLE.filter(t => MUEBLES[t].g === g).map(t => <option key={t} value={t}>{MUEBLES[t].n}</option>)}</optgroup>)}</select>
      <small className="mut" style={{ display: 'block' }}>{MUEBLES[mobTipo].w.toFixed(2)} × {MUEBLES[mobTipo].d.toFixed(2)} × {MUEBLES[mobTipo].h.toFixed(2)} m · giro {mobRot}°</small>
      {prevAv.length > 0 && <small data-testid="mob-aviso" style={{ display: 'block', color: '#B91C1C' }}>⚠ {prevAv.join('; ')}</small>}
    </>}
    {mueble && !min && <div data-testid="mob-sel"><b>{MUEBLES[mueble.tipo].n}</b> <small className="mut">{mueble.id} · {mueble.auto ? 'automático' : 'manual'}</small>
      <small className="mut" style={{ display: 'block' }}>{dimsDe(mueble).w.toFixed(2)} × {dimsDe(mueble).d.toFixed(2)} × {dimsDe(mueble).h.toFixed(2)} m · giro {mueble.rot}°</small>
      {avSel.length > 0 && <small style={{ display: 'block', color: '#B91C1C' }}>⚠ {avSel.join('; ')}</small>}
      <div className="hrs"><button className="hr" onClick={() => rotarMob(mueble.id)} title="Gira 90° (tecla R con la herramienta activa)"><RotateCw size={ICO} /><span>Rotar</span></button>
        {mueble.ambId && <button className="hr" title="Vuelve a generar solo la ambientación de este ambiente; no toca equipos, cables ni racks" onClick={() => { if (window.confirm('¿Regenerar la ambientación de este ambiente? Se reemplazan sus muebles (también los editados a mano). Los equipos, cables y racks no se tocan.')) regenerarMob(mueble.ambId!) }}><RefreshCw size={ICO} /><span>Regenerar</span></button>}</div></div>}
    <button className="hr del" disabled={!puede} onClick={() => sel && (mueble ? quitarMob(sel) : quitar(sel))} title="Elimina la selección (tecla Supr)"><Trash2 size={ICO} /><span>{puede ? `Eliminar ${sel}` : 'Eliminar selección'}</span></button>
    {!puede && <small className="mut">Selecciona un equipo, rack, muro, abertura o ambiente. Los equipos dentro de un rack y el último rack no se eliminan aquí.</small>}
  </aside>
}
export { TIPOS_FINAL }
export type { TipoFinal }

const fm = (v: number) => v.toFixed(1).replace('.', ',')
const PRESETS: [string, number, number][] = [['17,5 m²', 5, 3.5], ['50 m²', 10, 5], [`Planta tipo ${HUELLA_TIPO.w * HUELLA_TIPO.d} m²`, HUELLA_TIPO.w, HUELLA_TIPO.d]]
/** Tamaño del lienzo (igual para todos los pisos): editar, ajustar al contenido o empezar un proyecto en blanco. */
export function Lienzo() {
  const { p, redimensionar, ajustarContenido, nuevoBlanco } = useStore(), h = huellaDe(p)
  const [ancla, setAncla] = useState<'centro' | 'esquina'>('centro'), [abierto, setAbierto] = useState(false), [w, setW] = useState(h.w), [d, setD] = useState(h.d), [msg, setMsg] = useState('')
  useEffect(() => { setW(h.w); setD(h.d) }, [h.w, h.d])
  const aplicar = (a = w, b = d) => { const e = redimensionar(a, b, ancla); setMsg(e ?? ''); if (!e) { setW(Math.round(a * 2) / 2); setD(Math.round(b * 2) / 2) } }
  return <div style={{ position: 'relative' }}>
    <Tgl on={abierto} onClick={() => setAbierto(!abierto)} icon={<Ruler size={14} />} t={`${fm(h.w)} × ${fm(h.d)} m`} tip="Tamaño del lienzo (ancho × fondo)" />
    {abierto && <div className="pop" role="dialog" aria-label="Tamaño del lienzo">
      <b>Lienzo · {fm(h.w * h.d)} m²</b>
      <div className="pop-r"><label>Ancho (m)<input type="number" min={3} step={0.5} value={w} onChange={e => setW(+e.target.value)} /></label><label>Fondo (m)<input type="number" min={3} step={0.5} value={d} onChange={e => setD(+e.target.value)} /></label></div>
      <small className="mut">{fm(w * d)} m² · se ajusta a 0,5 m · igual para todos los pisos</small>
      <div className="pop-r" style={{ alignItems: 'center' }}><small className="mut">El contenido queda:</small><Seg items={[{ k: 'centro' as const, t: 'En el centro' }, { k: 'esquina' as const, t: 'En la esquina' }]} activo={k => k === ancla} onPick={setAncla} /></div>
      <small className="mut">Como en un editor de imágenes: el contenido no cambia de tamaño, solo se agrega o quita espacio vacío.</small>
      <div className="pop-r"><button className="btn p" onClick={() => aplicar()}>Aplicar</button><button className="btn" onClick={() => { const e = ajustarContenido(); setMsg(e ?? '') }} title="Recorta el lienzo a lo que hay dibujado (sin cambiar su tamaño)">Recortar al contenido</button></div>
      <div className="pop-r">{PRESETS.map(([t, a, b]) => <button key={t} className="btn" onClick={() => { setW(a); setD(b); aplicar(a, b) }}>{t}</button>)}</div>
      {msg && <div className="warn">{msg}</div>}
      <hr />
      <AlturasPisos />
      <hr />
      <button className="btn" onClick={() => { if (confirm(`Empezar un proyecto en blanco de ${fm(w)} × ${fm(d)} m. Se reemplaza el proyecto actual (puedes deshacer con Ctrl+Z).`)) { nuevoBlanco(w, d); setAbierto(false) } }}>Nuevo proyecto en blanco con este tamaño</button>
      <small className="mut">Incluye un rack de arranque de 12 U con router, patch panel, organizador y un switch de referencia (supuesto). Sin UPS ni equipos finales.</small>
    </div>}
  </div>
}

/** Alturas de cada piso (propiedades del edificio). Todo cambio muestra primero sus consecuencias y se aplica solo con confirmación. */
function AlturasPisos() {
  const { p, cambiarAltura } = useStore(), n = totalPisos(p)
  const [pend, setPend] = useState<{ piso: number; alto: number; losa: number } | null>(null), [err, setErr] = useState(''), [ver, setVer] = useState(0) // ver: reinicia los campos al cancelar
  const imp = pend ? cambiarAlturaPiso(p, pend.piso, pend.alto, pend.losa) : null
  const fm1 = (v: number) => v.toFixed(2).replace('.', ',')
  const campo = (piso: number, k: 'alto' | 'losa', v: number) => <input type="number" step={0.05} defaultValue={v} key={`${piso}${k}${v}${ver}`} aria-label={`${k === 'alto' ? 'Altura interior' : 'Separación entre plantas'} del piso ${piso}`} style={{ width: 62 }}
    onBlur={e => { const x = +e.target.value; if (e.target.value === '' || Math.abs(x - v) < 1e-9) return; setErr(''); setPend({ piso, alto: k === 'alto' ? x : altoInterior(p, piso), losa: k === 'losa' ? x : losaDe(p, piso) }) }} />
  return <div>
    <b>Alturas de piso</b>
    <small className="mut" style={{ display: 'block' }}>Altura interior = suelo a cielo. Separación = losa y cielo falso hasta el piso siguiente.</small>
    {Array.from({ length: n }, (_, i) => i + 1).map(k => <div className="pop-r" key={k} style={{ alignItems: 'center' }}><span style={{ minWidth: 48 }}>Piso {k}</span><label>Altura (m){campo(k, 'alto', altoInterior(p, k))}</label><label>Separación (m){campo(k, 'losa', losaDe(p, k))}</label></div>)}
    {pend && imp && <div className="warn" role="alertdialog" aria-label="Confirmar cambio de altura">
      <b>Cambiar el piso {pend.piso} a {fm1(pend.alto)} m (separación {fm1(pend.losa)} m)</b>
      {imp.error ? <div>{imp.error}</div> : <>
        <div>Este cambio puede afectar:</div>
        <ul style={{ margin: '4px 0 4px 16px', padding: 0 }}><li>Recorridos verticales del cableado</li><li>Longitudes y costos de enlaces</li><li>Cobertura WiFi dentro del piso y entre pisos</li><li>Posición de AP y cámaras de techo</li><li>Auditoría técnica</li></ul>
        <div>Se recalcularán {imp.cablesAfectados} cable(s) ({imp.deltaM >= 0 ? '+' : ''}{fm1(imp.deltaM)} m de canal en total){imp.muros ? `; ${imp.muros} muro(s) se ajustan a la nueva altura` : ''}. Los pisos superiores suben o bajan con sus elementos y conservan su distribución horizontal.</div>
        {imp.excedidos.length > 0 && <div style={{ color: '#DC2626' }}>Atención: {imp.excedidos.length} enlace(s) de cobre superarían los límites de 90 m permanente o 100 m de canal ({imp.excedidos.slice(0, 4).join(', ')}{imp.excedidos.length > 4 ? '…' : ''}).</div>}</>}
      <div className="pop-r">{!imp.error && <button className="btn p" onClick={() => { const e = cambiarAltura(pend.piso, pend.alto, pend.losa); if (e) setErr(e); else { setErr(''); setPend(null) } }}>Aplicar y recalcular</button>}<button className="btn" onClick={() => { setPend(null); setErr(''); setVer(x => x + 1) }}>Cancelar</button></div>
    </div>}
    {err && <div className="warn">{err}</div>}
  </div>
}
