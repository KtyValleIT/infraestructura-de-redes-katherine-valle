import { MUEBLES, dimsDe } from './engine/mobiliario'
import { Armchair, Home, Map, Box, ShieldCheck, Wallet, Package, Network, Scale, Camera, QrCode, CalendarRange, Undo2, Redo2, Zap, ClipboardList, FileText, Pause, Play, ChevronLeft, ChevronRight, PanelLeft, PanelRight, Presentation, Server, Wifi, Cable, Tag, Layers, ScanEye, PanelTop } from 'lucide-react'
import { inspeccionaRack } from './views/foco'
import { Component, useEffect, useRef, useState, type ReactNode } from 'react'
import { useStore, type Vista } from './store'
import { validar, resumen } from './engine/validate'
import { modelo, CATALOGO, COSTO_CABLE_M } from './engine/catalog'
import { trazarConexion } from './engine/simulacion'
import { useSim } from './views/useSim'
import { redDe, interfacesRouter } from './engine/direccionamiento'
import type { Muro } from './engine/types'
import { FRECUENCIA_ETQ, esAP, estadoAP, materialDe, espesorVisual, paramsDe, MATERIALES, MATERIAL_ETQ, type Material } from './engine/wifi'
import { volumenAP, alcanceMedio } from './engine/volumenWifi'
import { esEnlaceInfra } from './engine/enlaces'
import { usoPuerto, patchCordDe } from './engine/patchcords'
import { recorridoFisico, puertosLibres, conPuertos, problemasPuertos } from './engine/puertos'
import type { Cable as CableT } from './engine/types'
import { presupuesto, largoPermanente, largoCanal, metricasRack, poeDemandaSwitch, autonomiaUPS } from './engine/calc'
import { eliminable } from './engine/edicion'
import { plantaDe, areaAmbiente, largoMuro, murosCruzados, huellaDe } from './engine/planta'
import { altoInterior, altoMuro, esMediaAltura } from './engine/alturas'
import { capacidadRack } from './engine/rack'
import { BotonEditarRack, PanelRack, EditarU } from './views/PanelRack'
import { Barra, Grupo, Seg, Tgl, Desliz, BotonEditar, Lienzo, PanelHerramientas } from './views/Controles'
import Scene3D from './views/Scene3D'
import { CambiarConexion, Trazabilidad, BannerRastreo } from './views/CambiarCx'
import { tipoEnlace } from './engine/reconexion'
import { BotonRecorrer, RecorridoHUD, VolverRecorrido } from './views/RecorridoUI'
import Plano2D from './views/Plano2D'
import { Topologia, Comparador, PASOS } from './views/Extra'
import Requerimientos from './views/Requerimientos'
import Simulacion from './views/Simulacion'
import { Etiquetas, Plan } from './views/Extra2'
import Informes from './views/Informes'
import { LeyendaWifi } from './views/PanelWifi'
import { nombreDe, nombreRack, nombreBase } from './views/nombres'
import { NOMBRE_HERR } from './views/Controles'
import { PanelConexion } from './views/Conexion'
import { Marca } from './views/Marca'
import { candidatosConexion, desconectados } from './engine/conexion'
import { sugerirVia } from './engine/recorrido'
import { Resumen, Auditoria, Presupuesto, Inventario, Pill } from './views/Paginas'

class Aislar extends Component<{ children: ReactNode }, { err: Error | null }> {
  state: { err: Error | null } = { err: null }
  static getDerivedStateFromError(err: Error) { return { err } }
  componentDidCatch(err: Error) { console.error('Visor 3D:', err) }
  render() {
    const e = this.state.err; if (!e) return this.props.children
    const ctx = /webgl|context/i.test(e.message)
    return <div className="pad"><h3>El visor 3D no pudo iniciar</h3>
      <p>{ctx ? 'El navegador no pudo crear el contexto WebGL (no está disponible o se agotaron los contextos activos). Recarga la página (F5) o cierra otras pestañas con 3D.' : 'Ocurrió un error al dibujar la escena 3D.'} Los módulos de ingeniería, auditoría, presupuesto e inventario siguen operativos; el plano 2D es la vista alternativa.</p>
      <p className="note"><b>Detalle técnico:</b> {e.message}</p>
      <button className="btn p" onClick={() => this.setState({ err: null })}>Reintentar</button>{' '}<a className="btn" href={location.pathname + '?vista=3d&liviano=1'}>Abrir en modo liviano</a></div>
  }
}
const NAV: [string, [Vista, string, any][]][] = [
  ['Proyecto', [['resumen', 'Resumen', Home], ['requerimientos', 'Requerimientos', ClipboardList]]],
  ['Diseño', [['plano', 'Plano 2D', Map], ['3d', 'Entorno 3D', Box], ['rack', 'Racks', Server], ['topologia', 'Topología lógica', Network]]],
  ['Ingeniería', [['comparador', 'Comparar equipos', Scale], ['simulacion', 'Simulación de fallos', Zap], ['auditoria', 'Normativas y auditoría', ShieldCheck]]],
  ['Gestión', [['presupuesto', 'Presupuesto', Wallet], ['inventario', 'Inventario', Package], ['etiquetas', 'Etiquetas QR', QrCode], ['plan', 'Plan y Gantt', CalendarRange], ['informes', 'Informes PDF', FileText]]],
]
function MoverRack({ id, x, z, mover, w, d }: { id: string; x: number; z: number; mover: (id: string, x: number, z: number) => void; w: number; d: number }) {
  const [nx, setX] = useState(x), [nz, setZ] = useState(z)
  return <div className="note" style={{ marginTop: 8 }}><b>Reubicar rack (m, lienzo {w} × {d})</b><br />x <input type="number" step={0.5} value={nx} onChange={e => setX(+e.target.value)} style={{ width: 60 }} /> z <input type="number" step={0.5} value={nz} onChange={e => setZ(+e.target.value)} style={{ width: 60 }} /> <button className="btn" onClick={() => mover(id, Math.min(w - 0.5, Math.max(0.5, nx)), Math.min(d - 0.5, Math.max(0.5, nz)))}>Mover y recalcular cables</button></div>
}
function Direccion({ id }: { id: string }) {
  const p = useStore(s => s.p), edit = useStore(s => s.editarDireccion), d = p.dispositivos.find(x => x.id === id)!, r = redDe(p, d.vlan)
  const av = validar(p).filter(h => h.elemento === id && h.estado !== 'cumple' && /^(IP|GW)-/.test(h.codigo))
  const F = ({ k, label, v, ph, w, num }: { k: 'ip' | 'prefijo' | 'gateway' | 'vlan'; label: string; v: string | number | undefined; ph?: string; w: number; num?: boolean }) =>
    <label className="note" style={{ display: 'inline-block', marginRight: 8 }}>{label}<br /><input defaultValue={v ?? ''} placeholder={ph} type={num ? 'number' : 'text'} style={{ width: w }}
      onKeyDown={e => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} onBlur={e => { const t = e.target.value.trim(); if (t !== String(v ?? '')) edit(id, { [k]: num ? +t : t }) }} /></label>
  return <div style={{ margin: '6px 0' }}><b className="note">Direccionamiento IPv4</b><br />
    <F k="ip" label="IP" v={d.ip} w={110} /><F k="prefijo" label="/prefijo" v={d.prefijo} w={50} num /><F k="gateway" label={d.gateway === undefined ? 'Gateway (heredado de la VLAN)' : 'Gateway (personalizado)'} v={d.gateway ?? r?.gateway} w={110} />{d.gateway !== undefined && <button className="btn" onClick={() => edit(id, { gateway: '' })}>Usar el de la VLAN</button>} <F k="vlan" label="VLAN" v={d.vlan} w={56} num />
    <div className="note">Subred de la VLAN: {r ? `${r.red}/${r.prefijo} · gateway ${r.gateway}` : '—'}</div>
    {av.map(h => <div key={h.codigo} className="note" style={{ color: '#DC2626' }}><Pill e={h.estado} /> {h.explicacion} {h.recomendacion}</div>)}</div>
}
/** Material del muro y su atenuación estimada (editable en el panel WiFi del plano). */
function MaterialMuro({ muro }: { muro: Muro }) {
  const p = useStore(s => s.p), set = useStore(s => s.setMaterialMuro), prm = paramsDe(p), m = materialDe(muro)
  return <div style={{ margin: '6px 0' }}><label className="note">Material (afecta la cobertura WiFi)<br /><select value={m} onChange={e => set(muro.id, e.target.value as Material)}>{MATERIALES.map(k => <option key={k} value={k}>{MATERIAL_ETQ[k]}{!muro.material && k === m ? ' (según el tipo)' : ''}</option>)}</select></label>
    <div className="note">Atenuación estimada por cruce: {prm.atenuacion[m]['2.4']} dB a 2,4 GHz · {prm.atenuacion[m]['5']} dB a 5 GHz (valores asumidos, editables).</div></div>
}
const K = ({ a, b }: { a: string; b: any }) => <div className="k" title="Valor calculado (no editable)"><span>{a}</span><span>{b}</span></div>
/** Resumen plegable de la instalación de red en las vistas de diseño: reutiliza presupuesto, longitudes y auditoría ya calculados. No ocupa espacio del plano (se abre desde el encabezado). */
function ResumenDiseno({ r }: { r: ReturnType<typeof resumen> }) {
  const p = useStore(s => s.p), [abierto, setAbierto] = useState(false)
  const pm: Record<string, number> = {}; for (const c of p.cables) pm[c.medio] = (pm[c.medio] ?? 0) + largoCanal(c)
  const total = Object.values(pm).reduce((s, v) => s + v, 0), equipos = p.dispositivos.filter(d => d.modeloId).length, pr = presupuesto(p)
  const clp = (v: number) => '$' + Math.round(v).toLocaleString('es-CL'), ET: Record<string, string> = { cat5e: 'Cat 5e', cat6: 'Cat 6', cat6a: 'Cat 6A', smf: 'Fibra SM', mmf: 'Fibra MM', power: 'Energía' }
  return <div style={{ position: 'relative' }} className="noprint">
    <button className="btn" aria-expanded={abierto} title="Resumen de la instalación (se actualiza al editar)" onClick={() => setAbierto(v => !v)}>Resumen · {total.toFixed(0)} m · {clp(pr.total)} {abierto ? '▴' : '▾'}</button>
    {abierto && <div className="pop" role="region" aria-label="Resumen de la instalación" style={{ left: 'auto', right: 0, width: 280 }}>
      <b>Instalación de red</b>
      <div className="k"><span>Cableado total (canal)</span><span>{total.toFixed(1)} m</span></div>
      {Object.entries(pm).sort().map(([m, v]) => <div className="k" key={m} style={{ paddingLeft: 10 }}><span>{ET[m] ?? m}</span><span>{v.toFixed(1)} m</span></div>)}
      <div className="k"><span>Equipos de red</span><span>{equipos}</span></div>
      <div className="k"><span>Presupuesto total (IVA incl.)</span><span>{clp(pr.total)}</span></div>
      <div className="k"><span>Incumplimientos / advertencias</span><span>{r.no} / {r.adv}</span></div>
      <small className="mut">Solo equipos y cables de la instalación. Muros, puertas, ventanas y mobiliario no se presupuestan.</small></div>}
  </div>
}
/** Datos del AP seleccionado: identificación, banda y umbrales del modelo, alcance efectivo y estado de emisión. */
function InfoAP() {
  const { p, sel, fallas, wifiUI } = useStore(), ap = sel ? p.dispositivos.find(d => d.id === sel && esAP(d)) : undefined
  if (!ap) return null
  const prm = paramsDe(p), v = volumenAP(p, ap, prm, wifiUI.banda), e = estadoAP(p, fallas, ap), mx = (r: number[]) => Math.max(...r)
  return <div className="note" data-testid="info-ap" style={{ borderLeft: '3px solid #2E9E5B', paddingLeft: 6 }}><b>{ap.id}</b> · piso {ap.piso} · {FRECUENCIA_ETQ[wifiUI.banda]} · fuerte ≥ {prm.umbrales.fuerte} dBm · aceptable ≥ {prm.umbrales.aceptable} dBm · alcance efectivo medio {alcanceMedio(v.fuerte).toFixed(1)} m (fuerte) / {alcanceMedio(v.aceptable).toFixed(1)} m (aceptable), máx. {mx(v.aceptable).toFixed(0)} m · {e.emite ? 'emitiendo' : `sin señal: ${e.motivoSenal}`}</div>
}
const PALETA = ['#FFFFFF', '#F3EFE6', '#E4D9C3', '#D7DEE6', '#A9BCCF', '#B7C9A8', '#E3B7A0', '#6C7A89']
/** Acabado visual (color) de muros: independiente del material constructivo, por lo que no altera atenuación WiFi, medidas ni propiedades técnicas. */
function AcabadoMuro({ muro }: { muro: Muro }) {
  const colorMuros = useStore(s => s.colorMuros), [c, setC] = useState(muro.color ?? '#FFFFFF'), [hex, setHex] = useState(muro.color ?? ''), [alc, setAlc] = useState<'muro' | 'ambiente' | 'piso' | 'edificio'>('muro')
  useEffect(() => { setC(muro.color ?? '#FFFFFF'); setHex(muro.color ?? '') }, [muro.id, muro.color])
  const val = (v: string) => /^#[0-9a-f]{6}$/i.test(v)
  const elegir = (v: string) => { setC(v); setHex(v) }
  return <div data-testid="acabado-muro" style={{ margin: '8px 0', paddingTop: 6, borderTop: '1px solid #E5E7EB' }}>
    <b>Acabado visual</b> <small className="mut">(solo color; el material {muro.material ?? muro.tipo} no cambia)</small>
    <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', margin: '5px 0' }}>{PALETA.map(k => <button key={k} aria-label={`Color ${k}`} title={k} onClick={() => elegir(k)} style={{ width: 22, height: 22, borderRadius: 4, background: k, border: c.toUpperCase() === k ? '2px solid #EA580C' : '1px solid #9CA3AF', cursor: 'pointer' }} />)}</div>
    <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
      <input type="color" aria-label="Color personalizado" value={val(c) ? c : '#FFFFFF'} onChange={e => elegir(e.target.value.toUpperCase())} />
      <input aria-label="Color hexadecimal" placeholder="#RRGGBB" value={hex} onChange={e => { setHex(e.target.value); if (val(e.target.value)) setC(e.target.value.toUpperCase()) }} style={{ width: 84 }} />
      <span data-testid="vista-acabado" title="Vista previa del acabado" style={{ width: 54, height: 22, borderRadius: 4, border: '1px solid #9CA3AF', background: `linear-gradient(135deg, ${val(c) ? c : '#FFFFFF'} 0%, ${val(c) ? c : '#FFFFFF'}E6 60%, #00000014 100%)` }} /></div>
    {hex && !val(hex) && <small style={{ color: '#B91C1C', display: 'block' }}>Usa el formato #RRGGBB.</small>}
    <label className="note" style={{ display: 'block', margin: '4px 0' }}>Aplicar a <select value={alc} onChange={e => setAlc(e.target.value as typeof alc)}><option value="muro">Este muro</option><option value="ambiente">Todo el ambiente</option><option value="piso">Todo el piso</option><option value="edificio">Todo el edificio</option></select></label>
    <div style={{ display: 'flex', gap: 6 }}><button className="btn" disabled={!val(c)} onClick={() => colorMuros(muro.id, c, alc)}>Aplicar color</button><button className="btn" onClick={() => { colorMuros(muro.id, null, alc); setHex(''); setC('#FFFFFF') }} title="Vuelve al acabado original del material">Restablecer</button></div>
  </div>
}
/** Edición estructural de un muro: posición, largo, orientación y altura (media altura = división). Cada cambio se valida y entra en deshacer/rehacer. */
function EditorMuro({ muro, piso }: { muro: Muro; piso: number }) {
  const p = useStore(s => s.p), edit = useStore(s => s.editarMuro), [err, setErr] = useState(''), [k, setK] = useState(0)
  const alt = altoInterior(p, piso), ah = altoMuro(p, piso, muro), horiz = Math.abs(muro.z2 - muro.z1) < 1e-9, media = esMediaAltura(p, piso, muro)
  const ok = (c: Parameters<typeof edit>[1]) => { const e = edit(muro.id, c); setErr(e ?? ''); if (e) setK(x => x + 1) }
  const num = (t: string, v: number, on: (n: number) => void) => <label className="note" style={{ display: 'block', margin: '4px 0' }}>{t}<br /><input type="number" step={0.1} defaultValue={+v.toFixed(2)} key={`${t}${v}${k}`} style={{ width: 90 }} onBlur={e => { const x = +e.target.value; if (e.target.value !== '' && Math.abs(x - v) > 1e-9) on(x); else if (e.target.value === '') setK(y => y + 1) }} /></label>
  return <div>
    <K a="Tipo" b={muro.tipo} /><K a="Altura del piso" b={`${alt.toFixed(2)} m`} />
    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>{num('Largo (m)', largoMuro(muro), x => ok({ largo: x }))}{num('Altura del muro (m)', ah, x => ok({ alto: x }))}</div>
    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>{num('Posición X inicial (m)', muro.x1, x => ok({ x1: x }))}{num('Posición Z inicial (m)', muro.z1, x => ok({ z1: x }))}</div>
    <label className="note">Orientación<br /><select value={horiz ? 'h' : 'v'} onChange={e => ok({ orient: e.target.value as 'h' | 'v' })}><option value="h">Horizontal (eje X)</option><option value="v">Vertical (eje Z)</option></select></label>
    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', margin: '6px 0' }}>
      <button className="btn" disabled={media} title="Divisoria que no llega al cielo: la señal WiFi puede pasar por encima" onClick={() => ok({ alto: Math.round((alt / 2) * 20) / 20 })}>Media altura</button>
      <button className="btn" disabled={!media} onClick={() => ok({ alto: null })}>Altura del piso</button></div>
    <AcabadoMuro muro={muro} />
    {media && <div className="note">División de media altura ({ah.toFixed(2)} de {alt.toFixed(2)} m): atenúa la señal solo si la trayectoria pasa por debajo de su altura.</div>}
    {err && <div className="insp-adv no" role="alert">{err}</div>}
    <div className="note">Espesor visual según el material (no editable): {(espesorVisual(muro) * 100).toFixed(0)} cm.</div>
  </div>
}
/** Estado inalámbrico de un AP: señal, alimentación y conectividad de red son cosas distintas. */
function EstadoWifi({ id }: { id: string }) {
  const p = useStore(s => s.p), f = useStore(s => s.fallas), a = p.dispositivos.find(d => d.id === id)!, e = estadoAP(p, f, a)
  return <div className="note" style={{ margin: '6px 0' }}><b>Estado inalámbrico (simulado)</b>
    <div>Señal de radio: <b>{e.emite ? 'emitiendo' : 'sin emisión'}</b> · {e.motivoSenal}</div><div>Alimentación: <b>{e.alimentacion}</b></div><div>Acceso a la red cableada: <b>{e.red ? 'sí' : 'no'}</b> · {e.motivoRed}</div></div>
}
/** Estado operativo del cable: distingue operativo, con incumplimientos, no operativo (puertos), sin servicio por equipo apagado y desconectado por falla simulada. */
function EstadoCable({ id }: { id: string }) {
  const p = useStore(s => s.p), f = useStore(s => s.fallas), c = p.cables.find(x => x.id === id)
  if (!c) return null
  const inv = problemasPuertos(p).invalidos[id], n = validar(p, f).filter(h => h.elemento === id && h.estado === 'no_cumple').length
  const [t, col] = f.cut.includes(id) ? ['Desconectado (falla simulada)', '#DC2626'] : f.off.includes(c.origen) || f.off.includes(c.destino) ? ['Sin servicio: un extremo está apagado (simulado)', '#DC2626'] : inv ? ['No operativo: puertos inválidos', '#DC2626'] : n ? [`Operativo con ${n} incumplimiento(s)`, '#854D0E'] : ['Operativo', '#2F6B3E']
  return <b style={{ color: col }} title={inv}>{t}</b>
}
/** Puntos intermedios del recorrido: la ruta es ortogonal y es la misma que se dibuja y se mide. */
function EditorRecorrido({ cab }: { cab: CableT }) {
  const fijar = useStore(s => s.fijarVias), p = useStore(s => s.p), [err, setErr] = useState('')
  const via = cab.via ?? [], apl = (n: [number, number][]) => setErr(fijar(cab.id, n) ?? '')
  let h = 0, v = 0; cab.ruta.forEach((q, i) => { if (i) { h += Math.hypot(q[0] - cab.ruta[i - 1][0], q[2] - cab.ruta[i - 1][2]); v += Math.abs(q[1] - cab.ruta[i - 1][1]) } })
  const num = (val: number, onC: (n: number) => void, et: string) => <input type="number" step={0.5} aria-label={et} key={`${cab.id}${et}${val}`} defaultValue={val} style={{ width: 62 }} onBlur={e => { if (+e.target.value !== val) onC(+e.target.value) }} onKeyDown={e => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
  return <div className="note" style={{ margin: '6px 0' }}>
    <div data-testid="resumen-ruta">Recorrido ortogonal: horizontal <b>{h.toFixed(1)} m</b> + vertical <b>{v.toFixed(1)} m</b> = <b>{(h + v).toFixed(1)} m</b> (+ reserva {cab.reservaM} m). Es el mismo trazado que se dibuja y se mide.</div>
    {via.map(([x, z], i) => <div key={i} style={{ display: 'flex', gap: 4, alignItems: 'center', margin: '3px 0' }}>Punto {i + 1}: X {num(x, n => apl(via.map((q, k) => (k === i ? [n, z] : q) as [number, number])), `Punto ${i + 1} X`)} Z {num(z, n => apl(via.map((q, k) => (k === i ? [x, n] : q) as [number, number])), `Punto ${i + 1} Z`)}
      <button className="btn" title="Quitar este punto intermedio" aria-label={`Quitar punto ${i + 1}`} onClick={() => apl(via.filter((_, k) => k !== i))}>✕</button></div>)}
    <button className="btn" onClick={() => apl([...via, sugerirVia(p, cab)])} title="Agrega un desvío; edita sus coordenadas (m) para moverlo">+ Punto intermedio</button>
    {via.length > 0 && <button className="btn" data-testid="restaurar-auto" style={{ marginLeft: 4 }} title="Elimina los puntos manuales y vuelve a la ruta automática" onClick={() => apl([])}>Restaurar ruta automática</button>}
    <div className="note" style={{ margin: '4px 0 0' }}>Edición gráfica: en 2D y en 3D (horizontal). La altura (Y) no se edita: la fija el piso y la bandeja.</div>
    {err && <div role="alert" style={{ color: '#DC2626' }}>{err}</div>}</div>
}
function Recorrido({ id }: { id: string }) {
  const p = useStore(s => s.p), sim = useSim(), c = p.cables.find(x => x.id === id), t = recorridoFisico(p, id)
  const o = c && p.dispositivos.find(d => d.id === c.origen), est = c && !o?.rackId ? sim.estado[c.origen] : undefined
  return <div className="note" style={{ margin: '6px 0' }}><b>Recorrido físico</b>{est && <> · estado: {est}{sim.causa[c!.origen] ? ` (${sim.causa[c!.origen]})` : ''}</>}
    <ol style={{ margin: '4px 0 0 16px', padding: 0 }}>{t.map((x, i) => <li key={i}><b>{x.tipo}</b> {x.etiqueta}<br /><span style={{ color: '#71717A' }}>{x.detalle}</span></li>)}</ol></div>
}
/** Sección desplegable del inspector; el estado abierto/cerrado se recuerda por tipo de elemento. */
function Sec({ k, t, def = true, children }: { k: string; t: string; def?: boolean; children: ReactNode }) {
  const open = useStore(s => s.secs[k] ?? def), tg = useStore(s => s.toggleSec)
  return <details className="insp-sec" open={open} onToggle={e => { const o = (e.currentTarget as HTMLDetailsElement).open; if (o !== open) tg(k, o) }}><summary>{t}</summary>{children}</details>
}
function Inspector() {
  const { moverRack, sel, p, select, setTraza, traza, cambiarModelo, corregirRecorrido, localizar, quitar, quitarCable, editarCable, editarPoe, asignarPuerto, fallas, toggleOff, toggleCut, renombrar, piso, setVista, setPiso, inspUI, setInspUI, iniciarConexion, rutaEd, setRutaEd, cambioCx, setCambioCx, cambiarConexion, renombrarCable } = useStore()
  const sim = useSim(), [errMedio, setErrMedio] = useState(''), [errId, setErrId] = useState('')
  if (!sel) return null
  if (inspUI.cerrado) return <aside className="insp cer"><button className="btn insp-abrir" title="Mostrar el inspector (la selección se mantiene)" onClick={() => setInspUI({ cerrado: false })}><PanelRight size={16} /></button></aside>
  const hs = validar(p, fallas)
  const rack = p.racks.find(r => r.id === sel), cab = p.cables.find(c => c.id === sel), dev = p.dispositivos.find(d => d.id === sel)
  const pl = plantaDe(p, [...Array(9).keys()].map(i => i + 1).find(n => { const q = plantaDe(p, n); return [...q.muros, ...q.aberturas, ...q.ambientes].some(e => e.id === sel) }) ?? piso)
  const muro = pl.muros.find(m => m.id === sel), aber = pl.aberturas.find(a => a.id === sel), amb = pl.ambientes.find(a => a.id === sel)
  const portM = sel.match(/^(.*)-p(\d+)$/), uso = portM ? usoPuerto(p, portM[1], Number(portM[2])) : undefined, pc = uso?.cable, cord = patchCordDe(p, sel), cordCab = cord ? p.cables.find(c => c.id === cord.cableId) : undefined
  const esPP = uso?.cara === 'patch', cordPuerto = uso?.cord
  const pOtro = pc && portM ? p.dispositivos.find(d => d.id === (esPP ? pc.destino : pc.destino === portM[1] ? pc.origen : pc.destino)) : undefined
  const tipo = cord ? 'patchcord' : portM ? 'puerto' : dev ? (dev.rackId ? 'equipoRack' : 'equipo') : cab ? 'cable' : rack ? 'rack' : muro ? 'muro' : aber ? 'abertura' : amb ? 'ambiente' : 'otro'
  const S = (n: string, t: string, c: ReactNode, def = true) => <Sec k={`${tipo}:${n}`} t={t} def={def}>{c}</Sec>
  const propios = hs.filter(h => h.elemento === sel), graves = propios.filter(h => h.estado === 'no_cumple' || h.estado === 'advertencia')
  const pisoDe = dev ? dev.piso : rack ? rack.piso : cab ? (p.dispositivos.find(d => d.id === cab.origen)?.piso ?? piso) : null
  const ir = (v: 'plano' | 'topologia') => { if (v === 'plano' && pisoDe) setPiso(pisoDe); select(sel); setVista(v) }
  const nav = (rack || dev || cab) && !portM ? <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', margin: '6px 0' }}>
    <span className="note" style={{ margin: 0, alignSelf: 'center' }}>Ver en:</span>
    {!(dev?.rackId) && <button className="btn" title="Abrir el plano 2D en el piso del elemento" onClick={() => ir('plano')}>Plano 2D</button>}
    <button className="btn" title="Enfocar el elemento en el entorno 3D" onClick={() => localizar(sel)}>Localizar en 3D</button>
    {(dev || cab) && <button className="btn" title="Mostrar en la topología lógica (expande su VLAN si hace falta)" onClick={() => ir('topologia')}>Topología</button>}</div> : null
  const acciones = <div style={{ margin: '8px 0', display: 'flex', gap: 6, flexWrap: 'wrap' }}>
    {dev && candidatosConexion(p).some(d => d.id === dev.id) && <button className="btn p" title="Activa la herramienta Conectar cable con este equipo como origen" onClick={() => iniciarConexion(dev.id)}>{desconectados(p).some(d => d.id === dev.id) ? 'Conectar a la red…' : 'Conectar cable…'}</button>}
    {dev && <button className="btn" onClick={() => toggleOff(dev.id)} title="Falla simulada: no se guarda en el proyecto">{fallas.off.includes(dev.id) ? 'Encender' : 'Apagar (simular falla)'}</button>}
    {cab && <button className="btn" data-testid="cx-abrir" title="Cambia equipo, puerto o medio sin eliminar el cable" onClick={() => setCambioCx(cambioCx === cab.id ? null : cab.id)}>Cambiar conexión…</button>}
    {cab && <button className="btn" onClick={() => toggleCut(cab.id)} title="Falla simulada: no se guarda en el proyecto ni elimina el cable">{fallas.cut.includes(cab.id) ? 'Restaurar cable (quitar falla)' : 'Cortar cable (simular)'}</button>}
    {cab && <button className={'btn' + (rutaEd ? ' p' : '')} aria-pressed={rutaEd} title="Arrastra los puntos de control en el plano 2D; doble clic en un tramo crea un punto" onClick={() => { if (rutaEd) setRutaEd(false); else { if (pisoDe) setPiso(pisoDe); if (useStore.getState().vista !== '3d') useStore.setState({ vista: 'plano' }); else { const r = cab.ruta, xs = r.map(q => q[0]), zs = r.map(q => q[2]), y = Math.max(...r.map(q => q[1])), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2, sp = Math.max(6, Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)); useStore.setState({ foco: { tgt: [cx, y, cz], pos: [cx, y + sp * 1.8 + 4, cz + sp * 1.1] } }) } setRutaEd(true) } }}>{rutaEd ? 'Terminar edición del recorrido' : 'Editar recorrido'}</button>}
    {cab && <button className="btn" title="Recalcula la ruta del cable y revalida" onClick={() => corregirRecorrido(cab.id)}>Optimizar recorrido y revalidar</button>}
    {cab && <button className="btn" title="Elimina el cable; se puede deshacer" onClick={() => { if (confirm(`Eliminar el cable ${cab.id}: ${cab.origen} quedará desconectado. Se puede deshacer (Ctrl+Z).`)) quitarCable(cab.id) }}>Desconectar (eliminar cable)</button>}
    {(dev && p.cables.some(c => c.origen === dev.id) || cab) && <button className="btn" title="Resalta la cadena física hasta el rack" onClick={() => setTraza(cab ? (traza === cab.id ? null : cab.id) : (traza === dev!.id ? null : dev!.id))}>Rastrear conexión</button>}
    {eliminable(p, sel) && <button className="btn" title="Elimina el elemento (Supr); se puede deshacer" onClick={() => { if (!rack || confirm(`Eliminar ${sel} con sus equipos y cables. Se puede deshacer (Ctrl+Z).`)) quitar(sel) }}>Eliminar</button>}</div>
  const m = dev?.modeloId ? modelo(dev.modeloId) : null, rm = rack ? metricasRack(p, rack) : null
  const conPort = dev?.rackId ? conPuertos(p).cables.filter(c => c.origen === dev.id || c.destino === dev.id) : []
  const mue = p.mobiliario?.find(k => k.id === sel)
  if (mue) return <aside className="insp"><button className="btn" style={{ float: 'right' }} title="Deseleccionar" onClick={() => select(null)}>×</button><h3>{MUEBLES[mue.tipo].n}</h3><div className="insp-id">ID: <b>{mue.id}</b> · {mue.auto ? 'ambientación automática' : 'colocado a mano'}</div><K a="Dimensiones" b={`${dimsDe(mue).w.toFixed(2)} × ${dimsDe(mue).d.toFixed(2)} × ${dimsDe(mue).h.toFixed(2)} m`} /><K a="Posición" b={`${mue.x.toFixed(2)}, ${mue.z.toFixed(2)} m · piso ${mue.piso} · giro ${mue.rot}°`} /><div className="note">Mobiliario referencial: es solo decorativo y no entra en presupuesto, inventario, cobertura WiFi ni auditoría. Edítalo con la herramienta «Mobiliario».</div></aside>
  return <aside className="insp"><button className="btn" style={{ float: 'right' }} title="Deseleccionar" onClick={() => select(null)}>×</button>
    <button className="btn" style={{ float: 'right', marginRight: 4 }} title="Ocultar el inspector (la selección se mantiene)" onClick={() => setInspUI({ cerrado: true })}><PanelRight size={14} /></button>
    <h3>{cord ? `Patch cord ${cord.id}` : portM ? `Puerto ${portM[2]} · ${nombreDe(p, portM[1])}` : muro ? `Muro ${muro.id}` : aber ? `${aber.tipo === 'puerta' ? 'Puerta' : 'Ventana'} ${aber.id}` : amb ? `Ambiente ${amb.nombre}` : nombreDe(p, sel)}</h3>
    <div className="insp-id">ID técnico: <b>{sel}</b></div>
    <div className="leyenda-ed">Los campos con borde azul se editan; el resto son valores calculados.</div>
    {cambioCx && p.cables.some(c => c.id === cambioCx) && <CambiarConexion key={cambioCx} id={cambioCx} />}
    {graves.map(h => <div key={h.codigo} className={'insp-adv' + (h.estado === 'no_cumple' ? ' no' : '')}><Pill e={h.estado} /> <b>{h.codigo}</b> {h.explicacion}</div>)}
    {cord && cordCab && S('g', 'Patch cord interno del rack', <><K a="Identificador" b={cord.id} /><K a="Cable (enlace horizontal)" b={nombreBase(p, cordCab.id)} /><K a="Medio" b={cordCab.medio} /><K a="Estado" b={fallas.cut.includes(cordCab.id) ? 'Sin enlace (cable cortado, simulado)' : 'Activo'} />
      <K a="Origen" b={`${nombreDe(p, cord.ppId)} · puerto ${cord.ppPuerto} (frontal)`} /><K a="Destino" b={`${nombreDe(p, cord.swId)} · puerto ${cord.swPuerto}`} />
      <K a="Distancia geométrica" b={`${cord.geom.toFixed(2)} m (línea recta entre puertos)`} /><K a="Longitud del recorrido" b={`${cord.recorrido.toFixed(2)} m (por el organizador frontal del rack)`} /><K a="Longitud comercial presupuestada" b={`${cord.comercial.toFixed(1)} m`} />
      <div className="note" style={{ margin: 0 }}>Es un patch cord frontal dentro del mismo rack: no sube a la bandeja del cielo. Se deriva del enlace horizontal; no es un cable adicional (no se cuenta dos veces). La longitud del canal del enlace usa una holgura convencional de {cordCab.patchM} m para todos los patch cords del canal.</div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', margin: '6px 0' }}><button className="btn" onClick={() => select(cordCab.id)}>Ir al cable</button><button className="btn" onClick={() => select(`${cord.ppId}-p${cord.ppPuerto}`)}>Ir al puerto del patch panel</button><button className="btn" onClick={() => select(`${cord.swId}-p${cord.swPuerto}`)}>Ir al puerto del switch</button></div>
      <Trazabilidad cableId={cordCab.id} desde={cord.swId} /></>)}
    {portM && S('g', 'Información general', <><K a="Equipo" b={nombreDe(p, portM[1])} /><K a="Equipo conectado" b={esPP && pc ? `${nombreDe(p, pc.origen)} (cara posterior) · ${pOtro ? nombreDe(p, pOtro.id) : '—'} p${pc.pDestino ?? '—'} (cara frontal)` : pOtro ? nombreDe(p, pOtro.id) : '—'} />{pOtro?.vlan !== undefined && <K a="VLAN" b={pOtro.vlan} />}<K a="Estado" b={!pc ? 'Libre (sin cable)' : fallas.cut.includes(pc.id) ? 'Sin enlace (cable cortado, simulado)' : pOtro && fallas.off.includes(pOtro.id) ? 'Sin enlace (equipo apagado, simulado)' : 'Activo'} /><K a="Medio" b={pc?.medio ?? '—'} /><K a="Cable" b={pc ? nombreBase(p, pc.id) : '—'} />{esPP && pc && <><K a="Cara posterior" b={`Terminación del enlace permanente ${nombreBase(p, pc.id)} (${largoPermanente(pc).toFixed(1)} m)`} /><K a="Cara frontal" b={cordPuerto ? `Patch cord ${cordPuerto.id} hacia ${nombreDe(p, cordPuerto.swId)} puerto ${cordPuerto.swPuerto}` : 'sin patch cord a switch'} /></>}{!esPP && cordPuerto && <K a="Patch cord" b={`${cordPuerto.id} desde ${nombreDe(p, cordPuerto.ppId)} puerto ${cordPuerto.ppPuerto}`} />}{cordPuerto && <div className="note" style={{ margin: 0 }}><button className="btn" onClick={() => select(cordPuerto.id)}>Ir al patch cord</button></div>}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', margin: '6px 0' }}>{pc && <button className="btn" title="Seleccionar el cable de este puerto" onClick={() => select(pc.id)}>Ir al cable</button>}{pOtro && <button className="btn" title="Seleccionar el equipo conectado a este puerto" onClick={() => select(pOtro.id)}>Ir al equipo conectado</button>}<button className="btn" title="Seleccionar el equipo de este puerto" onClick={() => select(portM[1])}>Ir al equipo</button>{!pc && candidatosConexion(p).some(d => d.id === portM[1]) && <button className="btn p" data-testid="conectar-puerto" title="Conecta un equipo a este switch con la herramienta Conectar cable" onClick={() => iniciarConexion(portM[1])}>Conectar un equipo…</button>}</div>
      {pc && <Trazabilidad cableId={pc.id} desde={portM[1]} />}</>)}
    {muro && <>{S('g', 'Dimensiones y posición', <EditorMuro muro={muro} piso={pl.piso} />)}{S('f', 'Propiedades físicas', <><MaterialMuro muro={muro} /><div className="note">Geometría de la planta tipo estimada; no altera el largo de los cables.</div></>)}{S('a', 'Acciones', acciones)}</>}
    {aber && <>{S('g', 'Información general', <><K a="Muro" b={aber.muroId} /><K a="Ancho" b={aber.ancho + ' m'} /></>)}{S('a', 'Acciones', acciones)}</>}
    {amb && <>{S('g', 'Información general', <><label className="note">Nombre<br /><input value={amb.nombre} onChange={e => renombrar(amb.id, e.target.value)} style={{ width: '100%' }} /></label><K a="Área estimada" b={areaAmbiente(pl, amb).toFixed(1) + ' m²'} /></>)}{S('a', 'Acciones', acciones)}</>}
    {rack && rm && <>{S('g', 'Información general', <><K a="Ocupación" b={`${rm.uOcupadas}/${rack.uTotal} U (${(rm.ocupacion * 100).toFixed(0)}%)`} /><K a="Puertos" b={`${rm.usados}/${rm.puertos}`} /><K a="Mayor bloque libre" b={`${capacidadRack(p, rack).mayorBloque} U`} />{nav}</>)}
      {S('a', 'Acciones', acciones)}
      {S('e', 'Alimentación y consumo', <><K a="Consumo (propio+PoE)" b={`${rm.consumoW.toFixed(0)} W`} /><K a="Disipación" b={`${rm.btuh.toFixed(0)} BTU/h`} />{p.upsId && <K a="Autonomía UPS (estim.)" b={`${autonomiaUPS(p).toFixed(0)} min`} />}</>, false)}
      {S('f', 'Propiedades físicas', <><K a="Peso" b={`${rm.pesoKg.toFixed(1)} / ${rack.maxKg} kg`} /><MoverRack id={rack.id} x={rack.x} z={rack.z} mover={moverRack} w={huellaDe(p).w} d={huellaDe(p).d} /><div className="note">Valores calculados desde el inventario del proyecto.</div></>, false)}</>}
    {cab && <>{S('g', 'Información general', <><K a="Medio" b={cab.medio} /><K a="Estado" b={<EstadoCable id={cab.id} />} /><K a="Origen" b={<button className="btn" style={{ padding: '0 6px' }} title={`Seleccionar ${cab.origen}`} onClick={() => select(cab.origen)}>{nombreDe(p, cab.origen)}</button>} /><K a="Destino" b={<button className="btn" style={{ padding: '0 6px' }} title={`Seleccionar ${cab.destino}`} onClick={() => select(cab.destino)}>{nombreDe(p, cab.destino)}</button>} />{nav}</>)}
      {S('a', 'Acciones', acciones)}
      {S('r', 'Recorrido y puntos intermedios', <EditorRecorrido cab={cab} />)}
      {S('c', 'Conectividad y puertos', <>{puertosLibres(p, cab.destino, cab).length + (cab.pDestino ? 1 : 0) > 0 && cab.medio !== 'power' && <label className="note" style={{ display: 'block', margin: '6px 0' }}>Puerto en {cab.destino}: <select value={cab.pDestino ?? ''} onChange={e => asignarPuerto(cab.id, +e.target.value)}>{cab.pDestino === undefined && <option value="">—</option>}{[...new Set([...(cab.pDestino ? [cab.pDestino] : []), ...puertosLibres(p, cab.destino, cab)])].sort((a, b) => a - b).map(n => <option key={n} value={n}>{n}</option>)}</select></label>}<Trazabilidad cableId={cab.id} desde={cab.origen} /></>)}
      {S('f', 'Propiedades físicas', <>{esEnlaceInfra(p, cab) ? <K a="Longitud (uplink)" b={largoCanal(cab).toFixed(1) + ' m'} /> : <><K a="Enlace permanente" b={largoPermanente(cab).toFixed(1) + ' m (≤90)'} /><K a="Canal" b={largoCanal(cab).toFixed(1) + ' m (≤100)'} /></>}<K a="Muros que cruza" b={murosCruzados(p, cab)} />
        <K a="Tipo de enlace" b={tipoEnlace(p, cab)} /><K a="Recorrido" b={cab.via?.length ? `Manual (${cab.via.length} punto${cab.via.length > 1 ? 's' : ''})` : 'Automático'} />
        <label className="note" style={{ display: 'block', margin: '4px 0' }}>Identificación <input aria-label="Identificación del cable" data-testid="cable-id" key={cab.id} defaultValue={cab.id} style={{ width: 150 }} onBlur={e => { if (e.target.value !== cab.id) setErrId(renombrarCable(cab.id, e.target.value) ?? '') }} onKeyDown={e => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} /></label>{errId && <div role="alert" style={{ color: '#DC2626' }}>{errId}</div>}
        <div className="note" style={{ margin: '6px 0' }}>Reserva <input type="number" min={0} step={0.5} value={cab.reservaM} onChange={e => editarCable(cab.id, { reservaM: +e.target.value })} style={{ width: 56 }} /> m · patch <input type="number" min={0} step={0.5} value={cab.patchM} onChange={e => editarCable(cab.id, { patchM: +e.target.value })} style={{ width: 56 }} /> m · medio <select data-testid="medio-cable" value={cab.medio} onChange={e => setErrMedio(cambiarConexion(cab.id, { medio: e.target.value as typeof cab.medio }) ?? '')}>{(cab.medio === 'power' ? ['power'] : ['cat5e', 'cat6', 'cat6a', 'smf', 'mmf']).map(m => <option key={m}>{m}</option>)}</select>{errMedio && <div role="alert" data-testid="err-medio" style={{ color: '#DC2626' }}>{errMedio}</div>}</div>
        <div className="note">Colores = convención gráfica del programa, no estándar. Pulsos = simulación del modelo, no tráfico real.</div></>, false)}
      {S('s', 'Estado y advertencias', propios.length ? propios.map(h => <div key={h.codigo} style={{ margin: '8px 0' }}><Pill e={h.estado} /> <small>{h.explicacion}</small></div>) : <div className="note">Sin hallazgos para este cable.</div>)}</>}
    {dev && <>{S('g', 'Información general', <><K a="Tipo" b={m ? `${m.fabricante} ${m.modelo}` : 'Equipo final'} />{dev.rackId && <K a="Ubicación" b={`${nombreRack(p, dev.rackId)} · U${dev.uPos ?? '—'}`} />}{dev.rackId && <EditarU id={dev.id} />}
        {m?.categoria === 'switch' && <label className="note">Sustituir modelo:<br /><select onChange={e => cambiarModelo(dev.id, e.target.value)} value={dev.modeloId}>{CATALOGO.filter(x => x.categoria === 'switch').map(x => <option key={x.id} value={x.id}>{x.fabricante} {x.modelo}</option>)}</select></label>}{nav}</>)}
      {S('a', 'Acciones', acciones)}
      {S('c', 'Conectividad y puertos', <>
        {!dev.rackId && p.cables.filter(c => c.origen === dev.id).map(c => <div key={c.id} style={{ margin: '4px 0' }}><button className="btn" onClick={() => select(c.id)} title="Abrir el inspector del cable">Ver cable {c.id}</button>{' '}<button className="btn" title="Falla simulada" onClick={() => toggleCut(c.id)}>{fallas.cut.includes(c.id) ? 'Reconectar' : 'Desconectar (simular)'}</button>{' '}
          <button className="btn" title="Ir al switch y puerto en el rack (entorno 3D)" onClick={() => { const pid = c.pDestino ? `${c.destino}-p${c.pDestino}` : ''; if (!(pid && localizar(pid))) localizar(c.destino) }}>Puerto en {c.destino}{c.pDestino ? ` p${c.pDestino}` : ''}</button><Trazabilidad cableId={c.id} desde={dev.id} /></div>)}
        {conPort.length > 0 && <details className="note"><summary>Puertos y enlaces ({conPort.length})</summary>{conPort.slice(0, 40).map(c => <div key={c.id}><button className="btn" style={{ padding: '0 6px', marginRight: 4 }} onClick={() => select(c.id)} title="Abrir el inspector del cable">{c.id}</button> {c.origen === dev.id ? `p${c.pOrigen ?? '—'} → ${c.destino}` : `p${c.pDestino ?? '—'} ← ${c.origen}`} · {c.medio}{c.ppId ? ` · ${c.ppId}/${c.ppPuerto}` : ''}</div>)}{conPort.length > 40 && <div>… {conPort.length - 40} más</div>}</details>}
        {(() => { const t = trazarConexion(p, dev.id); return t && <div className="note"><b>Cadena:</b> {t.pasos.join(' → ')}<br />Canal {t.canal.toFixed(1)} m · estado: {sim.estado[dev.id] ?? '—'}</div> })()}</>)}
      {dev.rackId && dev.modeloId && modelo(dev.modeloId).categoria === 'router' && S('d', 'Interfaces lógicas (gateways de VLAN)', <div className="note" style={{ margin: '6px 0' }}>{interfacesRouter(p).map(i => <div key={i.vlan} data-testid="ifaz-router">VLAN {i.vlan}{i.nombre ? ` · ${i.nombre}` : ''}: <b>{i.ip}/{i.prefijo}</b> <span style={{ opacity: .7 }}>(red {i.red})</span></div>)}<div style={{ marginTop: 4 }}>Direcciones derivadas del gateway de cada VLAN; son una estimación. El modelo no guarda la configuración de interfaces del router ni simula enrutamiento entre VLAN (respuestas ICMP solo hacia el gateway de la VLAN del equipo que origina el ping).</div></div>)}
      {dev.vlan !== undefined && S('d', 'Direccionamiento y VLAN', <Direccion key={`${dev.id}|${dev.ip}|${dev.prefijo}|${dev.gateway}|${dev.vlan}`} id={dev.id} />)}
      {S('e', 'Alimentación y consumo', <>{!dev.rackId && <label className="note">Consumo PoE (W)<br /><input type="number" min={0} max={100} step={0.5} value={dev.cargaPoeW ?? 0} onChange={e => editarPoe(dev.id, +e.target.value)} style={{ width: 70 }} /></label>}
        {m?.categoria === 'switch' && <K a="PoE" b={`${poeDemandaSwitch(p, dev.id)} / ${m.poeBudgetW} W`} />}{dev.rackId && !m?.poeBudgetW && <div className="note">Sin demanda PoE propia.</div>}</>, !!dev.cargaPoeW || m?.categoria === 'switch')}
      {S('f', 'Propiedades físicas', <>{m && <><K a="U / peso" b={`${m.u} U · ${m.pesoKg} kg`} /><K a="Precio" b={`$${m.precioCLPNeto.toLocaleString('es-CL')} (${m.precioOrigen})`} /><K a="Verificado" b={m.verificado ? 'sí' : 'No — pendiente'} /></>}{!dev.rackId && <K a="Ubicación" b={`Piso ${dev.piso} · (${dev.x.toFixed(1)}; ${dev.z.toFixed(1)}) m`} />}</>, false)}
      {S('s', 'Estado y advertencias', <><K a="Estado simulado" b={sim.estado[dev.id] ?? '—'} />{esAP(dev) && <EstadoWifi id={dev.id} />}{propios.filter(h => !graves.includes(h)).map(h => <div key={h.codigo} style={{ margin: '6px 0' }}><Pill e={h.estado} /> <small>{h.criterio}</small></div>)}{!propios.length && <div className="note">Sin hallazgos para este equipo.</div>}</>)}</>}
  </aside>
}
/** Selector contextual: varios cables comparten el punto donde se hizo clic. Resalta (hover) solo el cable bajo el puntero. */
function Candidatos() {
  const { candidatos: c, setCandidatos, select, setHover, p } = useStore()
  useEffect(() => { if (!c) return; const k = (e: KeyboardEvent) => e.key === 'Escape' && setCandidatos(null), m = (e: PointerEvent) => { if (!(e.target as Element).closest?.('.cand')) setCandidatos(null) }
    window.addEventListener('keydown', k); window.addEventListener('pointerdown', m, true); return () => { window.removeEventListener('keydown', k); window.removeEventListener('pointerdown', m, true); setHover(null) } }, [c])
  if (!c) return null
  return <div className="cand" style={{ position: 'fixed', left: Math.min(c.x + 8, window.innerWidth - 300), top: Math.min(c.y + 8, window.innerHeight - 40 - c.ids.length * 58), zIndex: 50, background: '#fff', border: '1px solid #EA580C', borderRadius: 8, boxShadow: '0 6px 24px #0003', padding: 6, maxHeight: '60vh', overflow: 'auto', width: 280 }}>
    <div className="note" style={{ margin: '0 4px 4px' }}>{c.ids.length} cables comparten este punto. Elige uno:</div>
    {c.ids.map(id => { const k = p.cables.find(x => x.id === id); return <button key={id} className="btn" style={{ display: 'block', width: '100%', textAlign: 'left', marginBottom: 3, fontSize: 12 }} onPointerEnter={() => setHover(id)} onPointerLeave={() => setHover(null)} onClick={() => { select(id); setCandidatos(null) }}><b>{id}</b><br /><span>{nombreBase(p, id)}</span><br /><span style={{ color: '#71717A' }}>{k ? `${k.origen} → ${k.destino}` : ''}</span></button> })}</div>
}
function Presentacion() {
  const st = useStore(); const [pausa, setPausa] = useState(false)
  const ir = (n: number) => { const i = Math.max(0, Math.min(PASOS.length - 1, n)); const s = PASOS[i]; st.setPaso(i); st.setVista(s.vista)
    if (s.nivel) st.setNivel(s.nivel); if (s.ex !== undefined) st.setExplosion(s.ex)
    if (s.capas) for (const [k, v] of Object.entries(s.capas)) if ((st.capas as any)[k] !== v) st.capa(k as any) }
  useEffect(() => { ir(0) }, [])
  useEffect(() => { if (pausa) return; const t = setTimeout(() => st.paso < PASOS.length - 1 && ir(st.paso + 1), 7000); return () => clearTimeout(t) }, [st.paso, pausa])
  const s = PASOS[st.paso]
  return <div style={{ position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 60, background: '#292D32', color: '#F4F5F7', padding: '14px 24px', display: 'flex', gap: 16, alignItems: 'center' }}>
    <button className="btn" onClick={() => ir(st.paso - 1)}><ChevronLeft size={14} /></button>
    <button className="btn" onClick={() => setPausa(!pausa)}>{pausa ? <Play size={14} /> : <Pause size={14} />}</button>
    <button className="btn" onClick={() => ir(st.paso + 1)}><ChevronRight size={14} /></button>
    <div style={{ flex: 1 }}><b>{st.paso + 1}/{PASOS.length} · {s.t}</b><div style={{ fontSize: 12, opacity: .8 }}>{s.d}</div></div>
    <button className="btn" onClick={() => { st.togglePresent(); document.fullscreenElement && document.exitFullscreen() }}>Salir</button></div>
}
/** Herramienta activa: siempre indica qué modo de interacción está en uso y cómo cancelarlo (Esc). */
function HerramientaActiva() {
  const { editar, herramienta, wifiUI, ping, fallas, vista, setHerramienta, setWifiUI, setPing, limpiarFallas, setEditar, rutaEd, setRutaEd } = useStore()
  if (!['plano', '3d', 'rack', 'topologia'].includes(vista)) return null
  let t = 'Seleccionar', d = 'Clic en un elemento para ver sus propiedades · arrastra y usa la rueda para navegar', x: (() => void) | null = null
  if (wifiUI.consulta) { t = 'Consultar cobertura'; d = 'Clic en un punto del plano · Esc cancela'; x = () => setWifiUI({ consulta: false }) }
  else if (ping.pick) { t = 'Elegir equipo para el ping'; d = `Elige el ${ping.pick === 'o' ? 'origen' : 'destino'} · Esc cancela`; x = () => setPing({ pick: '' }) }
  else if (rutaEd && (vista === 'plano' || vista === '3d')) { t = 'Editar recorrido'; d = (vista === '3d' ? 'En 3D se edita en horizontal (la altura la fija el piso) · ' : '') + 'Arrastra un punto · doble clic en un tramo crea un punto · doble clic en un punto lo elimina · Esc sale'; x = () => setRutaEd(false) }
  else if (editar && herramienta === 'cable') { t = 'Conectar cable'; d = 'Clic en origen y destino, elige puertos y confirma · Esc cancela la conexión'; x = () => setHerramienta(null) }
  else if (editar && herramienta) { t = `Agregar: ${NOMBRE_HERR(herramienta)}`; d = 'Clic en el plano para colocar · Esc cancela'; x = () => setHerramienta(null) }
  else if (editar) { t = 'Editar elementos'; d = 'Arrastra equipos y racks · Supr elimina la selección'; x = () => setEditar(false) }
  const nf = fallas.off.length + fallas.cut.length + (fallas.apagon ? 1 : 0)
  return <div className="herr-act noprint" role="status" aria-live="polite"><span title={d}>Herramienta: <b>{t}</b></span>{x && <button title="Cancelar la herramienta (Esc)" onClick={x}>Cancelar</button>}
    {nf > 0 && <><span>· Fallas simuladas: <b>{nf}</b></span><button title="Restablece todas las fallas simuladas" onClick={limpiarFallas}>Restablecer</button></>}</div>
}
/** Aviso breve y discreto (se cierra solo). */
function Aviso() {
  const a = useStore(s => s.aviso), [ver, setVer] = useState(false)
  useEffect(() => { if (!a) return; setVer(true); const t = setTimeout(() => setVer(false), 3200); return () => clearTimeout(t) }, [a?.n])
  return a && ver ? <div className={'toast' + (a.k === 'warn' ? ' warn' : '')} role="status" aria-live="polite">{a.t}</div> : null
}
/** Borde para ajustar el ancho del inspector. */
function AsaInspector() {
  const { sel, inspUI, setInspUI } = useStore(), [on, setOn] = useState(false)
  if (!sel || inspUI.cerrado) return null
  return <div className={'insp-h' + (on ? ' on' : '')} role="separator" aria-orientation="vertical" title="Arrastra para ajustar el ancho del inspector" onPointerDown={e => { (e.target as Element).setPointerCapture(e.pointerId); setOn(true) }}
    onPointerMove={e => { if (on) setInspUI({ ancho: window.innerWidth - e.clientX }) }} onPointerUp={() => setOn(false)} onPointerCancel={() => setOn(false)} />
}
export default function App() {
  const { ver3d, setVer3d, wifiOp, setWifiOp, capturar, capturas, undo, redo, past, future, vista, setVista, p, capas, capa, sel, setNivel, nivel, explosion, setExplosion, presentacion, togglePresent, wifiUI, fallas, inspUI, editar, herramienta, modoMuros, setModoMuros, rec } = useStore()
  const caminando = rec.on && !rec.rack
  const [col, setCol] = useState(false), [msgCap, setMsgCap] = useState('')
  const [barra, setBarraE] = useState<'completa' | 'compacta' | 'min'>(() => { try { const v = localStorage.getItem('nexora.barra3d'); return v === 'compacta' || v === 'min' ? v : 'completa' } catch { return 'completa' } })
  const barraEf = rec.on && rec.rack && barra === 'completa' ? 'compacta' : barra // al inspeccionar un rack desde el recorrido la barra no tapa el rack (la preferencia guardada no cambia)
  const setBarra = (v: 'completa' | 'compacta' | 'min') => { setBarraE(v); try { localStorage.setItem('nexora.barra3d', v) } catch { /* sin almacenamiento */ } }
  useEffect(() => { const k = (e: KeyboardEvent) => { if (!(e.ctrlKey || e.metaKey) || (e.target as HTMLElement).tagName === 'INPUT' || (e.target as HTMLElement).tagName === 'TEXTAREA') return
    if (e.key === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo() } else if (e.key === 'y') { e.preventDefault(); redo() } }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [])
  useEffect(() => { // Escape cancela, en orden: consulta de cobertura, ping, herramienta de colocación
    const k = (e: KeyboardEvent) => { if (e.key !== 'Escape') return; const st = useStore.getState()
      if (st.rutaDrag) return; if (st.wifiUI.consulta) st.setWifiUI({ consulta: false }); else if (st.ping.pick) st.setPing({ pick: '' }); else if (st.rutaEd) st.setRutaEd(false); else if (st.herramienta === 'cable' && (st.conexion.origen || st.conexion.destino)) st.setConexion({ origen: null, destino: null, pOrigen: undefined, pDestino: undefined, rack: null }); else if (st.herramienta) st.setHerramienta(null); }
    window.addEventListener('keydown', k, true); return () => window.removeEventListener('keydown', k, true) }, [])
  useEffect(() => useStore.subscribe((s, pr) => { // avisos breves por cambios en el proyecto (sin duplicar estados ni motores)
    if (s.p === pr.p) return
    if (s.past.length < pr.past.length) return s.avisar('Acción deshecha')
    if (s.future.length < pr.future.length) return s.avisar('Acción rehecha')
    if (s.past.length === pr.past.length) return
    const a = s.p, b = pr.p, nuevo = a.dispositivos.find(d => !b.dispositivos.some(x => x.id === d.id)), quitado = b.dispositivos.find(d => !a.dispositivos.some(x => x.id === d.id))
    let m = nuevo ? `Agregado: ${nombreDe(a, nuevo.id)}` : quitado ? `Eliminado: ${nombreDe(b, quitado.id)}` : a.racks.length > b.racks.length ? 'Rack agregado' : a.racks.length < b.racks.length ? 'Rack eliminado'
      : a.cables.length > b.cables.length ? 'Cable agregado' : a.cables.length < b.cables.length ? 'Cable eliminado: la conexión quedó desconectada' : a.dispositivos.some((d, i) => b.dispositivos[i] && d.modeloId !== b.dispositivos[i].modeloId) ? 'Modelo cambiado'
      : a.cables !== b.cables ? 'Conexión modificada' : 'Cambio aplicado'
    const antes = resumen(validar(b, pr.fallas)).no, ahora = resumen(validar(a, s.fallas)).no
    if (ahora > antes) s.avisar(`${m}. Atención: genera ${ahora - antes} incumplimiento(s) nuevo(s); revisa la auditoría.`, 'warn'); else s.avisar(m) }), [])
  const r = resumen(validar(p, fallas))
  const es3d = vista === '3d' || vista === 'rack'
  useEffect(() => { if (!es3d) return
    const k = (e: KeyboardEvent) => { if (/INPUT|SELECT|TEXTAREA/.test((e.target as Element).tagName) || e.ctrlKey || e.metaKey || e.altKey) return; if (/^[1-5]$/.test(e.key) && !(useStore.getState().rec.on && !useStore.getState().rec.rack)) setNivel(+e.key) }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [es3d, setNivel])
  const vv = vista === 'rack' ? '3d' : vista
  const ampBtn = ['plano', '3d', 'rack', 'topologia'].includes(vista)
  return <div className={'app' + (sel ? '' : ' nosel') + (caminando ? ' inm' : '')} style={{ '--iw': inspUI.cerrado ? '48px' : `${inspUI.ancho}px` } as React.CSSProperties}>
    <header className="top"><Marca tono="claro" size={26} /><span>{p.nombre}</span>{ampBtn && <HerramientaActiva />}<span className="sp" />
      {["plano", "3d", "rack", "topologia"].includes(vista) && <ResumenDiseno r={r} />}<span className="tag">{r.criticos ? `${r.criticos} críticos` : 'Sin críticos'} · {r.no} no cumplen · {r.adv} adv.</span>
      <button className="btn" title="Deshacer (Ctrl+Z)" disabled={!past.length} onClick={undo}><Undo2 size={14} /></button><button className="btn" title="Rehacer (Ctrl+Y)" disabled={!future.length} onClick={redo}><Redo2 size={14} /></button>
      <button className="btn" onClick={() => setVista('informes')}>Exportar PDF</button>
      <button className="btn p" onClick={() => { togglePresent(); document.documentElement.requestFullscreen?.().catch(() => {}) }}><Presentation size={14} /> Presentar</button></header>
    <nav className={'side' + (col ? ' c' : '')}><button className="nav" title={col ? 'Expandir la barra lateral' : 'Contraer la barra lateral'} aria-expanded={!col} onClick={() => setCol(!col)}><PanelLeft size={18} />{!col && 'Contraer'}</button>
      {NAV.map(([g, items]) => <div key={g}><h6>{col ? '' : g}</h6>{items.map(([id, t, I]) => <button key={id} className={'nav' + (vista === id ? ' on' : '')} onClick={() => { setVista(id); if (id === 'rack') setNivel(4) }}><I size={18} />{!col && t}</button>)}</div>)}</nav>
    <main className="main">
      {vv === 'resumen' && <Resumen />}{vv === 'etiquetas' && <Etiquetas />}{vv === 'plan' && <Plan />}{vv === 'simulacion' && <Simulacion />}{vv === 'requerimientos' && <Requerimientos />}{vv === 'informes' && <Informes />}{vv === 'topologia' && <Topologia />}{vv === 'comparador' && <Comparador />}{vv === 'plano' && <Plano2D />}{vv === 'auditoria' && <Auditoria />}{vv === 'presupuesto' && <Presupuesto />}{vv === 'inventario' && <Inventario />}
      {es3d && <>
        {vista === '3d' && !caminando && capas.wifi && !inspeccionaRack(p, sel, nivel) && <div style={{ position: 'absolute', left: 12, bottom: 12, zIndex: 5, background: '#fffe', borderRadius: 8, padding: '6px 10px', maxWidth: 520 }}><LeyendaWifi compacta /><InfoAP /><div className="note">Cobertura WiFi estimada y simulada; no es un estudio de RF. El volumen usa el alcance horizontal del modelo (con muros a 1 m de altura); su altura es solo referencial. Vista: {(['mapa', 'volumen', 'ambos'] as const).map(v => <button key={v} className={'btn' + (wifiUI.vol === v ? ' p' : '')} style={{ marginLeft: 4, padding: '0 8px' }} onClick={() => useStore.getState().setWifiUI({ vol: v })}>{v === 'mapa' ? 'Mapa' : v === 'volumen' ? 'Volumen' : 'Ambos'}</button>)} · Relleno <input type="range" aria-label="Relleno del volumen" min={0.03} max={0.4} step={0.01} value={wifiUI.opVol} onChange={e => useStore.getState().setWifiUI({ opVol: +e.target.value })} style={{ verticalAlign: 'middle', width: 70 }} /> Contorno <input type="range" aria-label="Contorno del volumen" min={0.1} max={1} step={0.05} value={wifiUI.opLinea} onChange={e => useStore.getState().setWifiUI({ opLinea: +e.target.value })} style={{ verticalAlign: 'middle', width: 70 }} /> · Banda: {(['2.4', '5'] as const).map(b => <button key={b} className={'btn' + (wifiUI.banda === b ? ' p' : '')} style={{ marginLeft: 4, padding: '0 8px' }} onClick={() => useStore.getState().setWifiUI({ banda: b })}>{b === '5' ? '5 GHz' : '2,4 GHz'}</button>)}</div></div>}
        {!caminando && <div className={'ctrl' + (barraEf === 'compacta' ? ' cmp' : '')} data-barra={barraEf}>
          {barraEf === 'min' ? <button className="btn bar-restaurar" data-testid="barra-restaurar" title="Mostrar la barra de herramientas 3D" onClick={() => setBarra('completa')}><PanelTop size={14} /> Herramientas</button> : <Barra>
            <div className="tbg bar-estado"><div className="seg" role="group" aria-label="Tamaño de la barra"><button data-testid="barra-completa" className={barra === 'completa' ? 'on' : ''} title="Barra completa" onClick={() => setBarra('completa')}>Completa</button><button data-testid="barra-compacta" className={barra === 'compacta' ? 'on' : ''} title="Una sola línea" onClick={() => setBarra('compacta')}>Compacta</button><button data-testid="barra-min" title="Minimizar a un botón flotante" onClick={() => setBarra('min')}>Minimizar</button></div></div>
            <Grupo t="Zoom"><Seg items={[{ k: 1, t: 'Edificio' }, { k: 2, t: 'Piso' }, { k: 3, t: 'Sala' }, { k: 4, t: 'Rack' }, { k: 5, t: 'Puerto' }].map(i => ({ ...i, tip: `${i.t} · tecla ${i.k}` }))} activo={k => nivel === k} onPick={setNivel} /><button className="btn" data-testid="centrar-sel" style={{ marginLeft: 6 }} disabled={!sel} title="Encuadra el elemento seleccionado completo y centrado (equivale a «Localizar en 3D»)" onClick={() => { if (sel) useStore.getState().localizar(sel) }}>Centrar selección</button></Grupo>
            {(() => { const N = Math.max(...p.dispositivos.map(d => d.piso), 1), todos = Array.from({ length: N }, (_, i) => i + 1), sel3 = ver3d.length ? ver3d : todos
              const pick = (k: number) => { if (k === 0) return setVer3d([]); if (!ver3d.length) return setVer3d([k]); const x = sel3.includes(k) ? sel3.filter(v => v !== k) : [...sel3, k].sort(); setVer3d(x.length === 0 || x.length === N ? [] : x) }
              return <Grupo t="Pisos"><Seg items={[{ k: 0, t: 'Todos', tip: 'Todo el edificio' }, ...todos.map(n => ({ k: n, t: `P${n}`, tip: `Piso ${n} (puedes combinar pisos)` }))]} activo={k => (k === 0 ? !ver3d.length : ver3d.includes(k))} onPick={pick} /></Grupo> })()}
            <Grupo t="Muros"><Seg items={[{ k: 'solidos' as const, t: 'Sólidos', tip: 'Muros completos con sus materiales' }, { k: 'corte' as const, t: 'Corte', tip: 'Corte arquitectónico: se ve el interior' }, { k: 'transparentes' as const, t: 'Transparentes', tip: 'Inspección técnica de equipos y cableado' }]} activo={k => modoMuros === k} onPick={setModoMuros} /></Grupo>
            <Grupo t="Capas">
              <Tgl on={capas.cables} onClick={() => capa('cables')} icon={<Cable size={14} />} t="Cables" />
              <Tgl on={capas.wifi} onClick={() => capa('wifi')} icon={<Wifi size={14} />} t="WiFi" />
              <Tgl on={capas.etiquetas} onClick={() => capa('etiquetas')} icon={<Tag size={14} />} t="Etiquetas" />
              <Tgl on={capas.cielo} onClick={() => capa('cielo')} icon={<PanelTop size={14} />} t="Cielo raso" tip="Cielo modular y luminarias; ocúltalo para ver la infraestructura desde arriba" />
              <Tgl on={capas.mobiliario} onClick={() => capa('mobiliario')} icon={<Armchair size={14} />} t="Mobiliario" tip="Mobiliario referencial; ocultarlo no borra ni modifica datos" />
              <Tgl on={capas.xray} onClick={() => capa('xray')} icon={<ScanEye size={14} />} t="Rayos X" tip="Muros translúcidos" />
              <Tgl on={capas.auditoria} onClick={() => capa('auditoria')} icon={<ShieldCheck size={14} />} t="Auditoría" tip="Solo elementos con hallazgos" />
            </Grupo>
            <Grupo t="Ajustes">
              <Desliz icon={<Wifi size={13} />} t="Intensidad" tip="Intensidad visual de la cobertura WiFi estimada" value={wifiOp} min={0.1} max={2} step={0.1} onChange={setWifiOp} off={!capas.wifi} />
              <Desliz icon={<Layers size={13} />} t="Explosión" tip="Separa los pisos" value={explosion} min={0} max={1} step={0.05} onChange={setExplosion} />
              <Tgl on={false} onClick={() => setMsgCap(capturar() ? `Captura guardada (${capturas.length + 1}) · va al informe` : 'No se pudo capturar')} icon={<Camera size={14} />} t="Capturar" tip="Guarda una imagen del 3D para el informe" />{msgCap && <span style={{ fontSize: 11 }}>{msgCap}</span>}
            </Grupo>
            <Grupo t="Recorrido"><BotonRecorrer /></Grupo>
            <Grupo t="Lienzo"><Lienzo /></Grupo>
            <Grupo t="Edición"><BotonEditar /><BotonEditarRack /></Grupo>
          </Barra>}
          <PanelHerramientas />
        </div>}
        {caminando && <RecorridoHUD />}{rec.on && rec.rack && <VolverRecorrido />}
        {vista === '3d' && !caminando && <PanelRack />}
        <div className="sin-sel" style={{ position: 'absolute', inset: 0 }}><Aislar><Scene3D /></Aislar></div></>}
      {editar && herramienta === 'cable' && (vista === 'plano' || vista === '3d') && <PanelConexion />}
      {!caminando && ['plano', '3d', 'rack', 'topologia'].includes(vista) && <BannerRastreo />}
      {presentacion && <Presentacion />}
    </main>
    <AsaInspector /><Inspector /><Candidatos /><Aviso />
  </div>
}
