import { Home, Map, Box, ShieldCheck, Wallet, Package, Network, Scale, Camera, QrCode, CalendarRange, Undo2, Redo2, Zap, ClipboardList, FileText, Pause, Play, ChevronLeft, ChevronRight, PanelLeft, Presentation, Server, Wifi, Cable, Tag, Layers, ScanEye } from 'lucide-react'
import { Component, useEffect, useState, type ReactNode } from 'react'
import { useStore, type Vista } from './store'
import { validar, resumen } from './engine/validate'
import { modelo, CATALOGO, COSTO_CABLE_M } from './engine/catalog'
import { trazarConexion } from './engine/simulacion'
import { useSim } from './views/useSim'
import { redDe } from './engine/direccionamiento'
import { esEnlaceInfra } from './engine/enlaces'
import { recorridoFisico, puertosLibres, conPuertos } from './engine/puertos'
import { largoPermanente, largoCanal, metricasRack, poeDemandaSwitch, autonomiaUPS } from './engine/calc'
import { eliminable } from './engine/edicion'
import { plantaDe, areaAmbiente, largoMuro, murosCruzados, huellaDe } from './engine/planta'
import { Barra, Grupo, Seg, Tgl, Desliz, BotonEditar, Lienzo, PanelHerramientas } from './views/Controles'
import Scene3D from './views/Scene3D'
import Plano2D from './views/Plano2D'
import { Topologia, Comparador, PASOS } from './views/Extra'
import Requerimientos from './views/Requerimientos'
import Simulacion from './views/Simulacion'
import { Etiquetas, Plan } from './views/Extra2'
import Informes from './views/Informes'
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
    {av.map(h => <div key={h.codigo} className="note" style={{ color: '#B3321F' }}><Pill e={h.estado} /> {h.explicacion} {h.recomendacion}</div>)}</div>
}
function Recorrido({ id }: { id: string }) {
  const p = useStore(s => s.p), sim = useSim(), c = p.cables.find(x => x.id === id), t = recorridoFisico(p, id)
  const o = c && p.dispositivos.find(d => d.id === c.origen), est = c && !o?.rackId ? sim.estado[c.origen] : undefined
  return <div className="note" style={{ margin: '6px 0' }}><b>Recorrido físico</b>{est && <> · estado: {est}{sim.causa[c!.origen] ? ` (${sim.causa[c!.origen]})` : ''}</>}
    <ol style={{ margin: '4px 0 0 16px', padding: 0 }}>{t.map((x, i) => <li key={i}><b>{x.tipo}</b> {x.etiqueta}<br /><span style={{ color: '#6b665c' }}>{x.detalle}</span></li>)}</ol></div>
}
function Inspector() {
  const { moverRack, sel, p, select, setTraza, traza, cambiarModelo, corregirRecorrido, localizar, quitar, quitarCable, editarCable, editarPoe, asignarPuerto, fallas, toggleOff, toggleCut, renombrar, piso } = useStore()
  const sim = useSim()
  if (!sel) return null
  const hs = validar(p)
  const rack = p.racks.find(r => r.id === sel), cab = p.cables.find(c => c.id === sel), dev = p.dispositivos.find(d => d.id === sel)
  const pl = plantaDe(p, [...Array(9).keys()].map(i => i + 1).find(n => { const q = plantaDe(p, n); return [...q.muros, ...q.aberturas, ...q.ambientes].some(e => e.id === sel) }) ?? piso)
  const muro = pl.muros.find(m => m.id === sel), aber = pl.aberturas.find(a => a.id === sel), amb = pl.ambientes.find(a => a.id === sel)
  const portM = sel.match(/^(.*)-p(\d+)$/), pc = portM ? conPuertos(p).cables.find(c => c.destino === portM[1] && c.medio !== 'power' && c.medio !== 'smf' && c.medio !== 'mmf' && c.pDestino === Number(portM[2])) : undefined
  const K = ({ a, b }: { a: string; b: any }) => <div className="k"><span>{a}</span><span>{b}</span></div>
  const acciones = <div style={{ margin: '8px 0', display: 'flex', gap: 6, flexWrap: 'wrap' }}>
    {dev && <button className="btn" onClick={() => toggleOff(dev.id)} title="Falla simulada: no se guarda en el proyecto">{fallas.off.includes(dev.id) ? 'Encender' : 'Apagar (simular falla)'}</button>}
    {cab && <button className="btn" onClick={() => toggleCut(cab.id)} title="Falla simulada: no se guarda en el proyecto">{fallas.cut.includes(cab.id) ? 'Reconectar cable' : 'Cortar cable (simular)'}</button>}
    {eliminable(p, sel) && <button className="btn" onClick={() => { if (!rack || confirm(`Eliminar ${sel} con sus equipos y cables. Se puede deshacer (Ctrl+Z).`)) quitar(sel) }}>Eliminar</button>}</div>
  return <aside className="insp"><button className="btn" style={{ float: 'right' }} onClick={() => select(null)}>×</button>
    {portM && <><h3>Puerto {sel}</h3><K a="Dispositivo" b={portM[1]} /><K a="Estado de enlace" b={pc ? 'Activo (simulado)' : 'Sin conexión'} /><K a="Cable" b={pc?.id ?? '—'} /><K a="VLAN / modo" b="access (según dispositivo final)" /></>}
    {(rack || dev || cab || muro || aber || amb) && !portM && acciones}
    {muro && <><h3>Muro {muro.id}</h3><K a="Tipo" b={muro.tipo} /><K a="Largo" b={largoMuro(muro).toFixed(1) + ' m'} /><div className="note">Geometría de la planta tipo estimada; no altera el largo de los cables.</div></>}
    {aber && <><h3>{aber.tipo === 'puerta' ? 'Puerta' : 'Ventana'} {aber.id}</h3><K a="Muro" b={aber.muroId} /><K a="Ancho" b={aber.ancho + ' m'} /></>}
    {amb && <><h3>Ambiente {amb.id}</h3><label className="note">Nombre<br /><input value={amb.nombre} onChange={e => renombrar(amb.id, e.target.value)} style={{ width: '100%' }} /></label><K a="Área estimada" b={areaAmbiente(pl, amb).toFixed(1) + ' m²'} /></>}
    {(rack || dev) && !cab && <button className="btn" style={{ marginBottom: 8 }} onClick={() => localizar(sel)}>Localizar en 3D</button>}
    {rack && (() => { const m = metricasRack(p, rack); return <><h3>{rack.id}</h3><K a="Ocupación" b={`${m.uOcupadas}/${rack.uTotal} U (${(m.ocupacion * 100).toFixed(0)}%)`} /><K a="Peso" b={`${m.pesoKg.toFixed(1)} / ${rack.maxKg} kg`} /><K a="Consumo (propio+PoE)" b={`${m.consumoW.toFixed(0)} W`} /><K a="Disipación" b={`${m.btuh.toFixed(0)} BTU/h`} /><K a="Puertos" b={`${m.usados}/${m.puertos}`} />{p.upsId && <K a="Autonomía UPS (estim.)" b={`${autonomiaUPS(p).toFixed(0)} min`} />}<MoverRack id={rack.id} x={rack.x} z={rack.z} mover={moverRack} w={huellaDe(p).w} d={huellaDe(p).d} /><div className="note">Valores calculados desde el inventario del proyecto.</div></> })()}
    {cab && <><h3>{cab.id}</h3><K a="Medio" b={cab.medio} /><K a="Origen → destino" b={`${cab.origen} → ${cab.destino}`} />{esEnlaceInfra(p, cab) ? <K a="Longitud (uplink)" b={largoCanal(cab).toFixed(1) + ' m'} /> : <><K a="Enlace permanente" b={largoPermanente(cab).toFixed(1) + ' m (≤90)'} /><K a="Canal" b={largoCanal(cab).toFixed(1) + ' m (≤100)'} /></>}<K a="Muros que cruza" b={murosCruzados(p, cab)} />
      <Recorrido id={cab.id} />
      {puertosLibres(p, cab.destino, cab).length + (cab.pDestino ? 1 : 0) > 0 && cab.medio !== 'power' && <label className="note" style={{ display: 'block', margin: '6px 0' }}>Puerto en {cab.destino}: <select value={cab.pDestino ?? ''} onChange={e => asignarPuerto(cab.id, +e.target.value)}>{cab.pDestino === undefined && <option value="">—</option>}{[...new Set([...(cab.pDestino ? [cab.pDestino] : []), ...puertosLibres(p, cab.destino, cab)])].sort((a, b) => a - b).map(n => <option key={n} value={n}>{n}</option>)}</select></label>}
      {hs.filter(h => h.elemento === cab.id).map(h => <div key={h.codigo} style={{ margin: '8px 0' }}><Pill e={h.estado} /> <small>{h.explicacion}</small></div>)}
      <button className="btn" onClick={() => localizar(sel)}>Localizar en 3D</button>{' '}
      <div className="note" style={{ margin: '6px 0' }}>Reserva <input type="number" min={0} step={0.5} value={cab.reservaM} onChange={e => editarCable(cab.id, { reservaM: +e.target.value })} style={{ width: 56 }} /> m · patch <input type="number" min={0} step={0.5} value={cab.patchM} onChange={e => editarCable(cab.id, { patchM: +e.target.value })} style={{ width: 56 }} /> m · medio <select value={cab.medio} onChange={e => editarCable(cab.id, { medio: e.target.value as typeof cab.medio })}>{Object.keys(COSTO_CABLE_M).map(m => <option key={m}>{m}</option>)}</select></div>
      <button className="btn p" onClick={() => corregirRecorrido(cab.id)}>Optimizar recorrido y revalidar</button>{' '}
      <button className="btn" onClick={() => { if (confirm(`Eliminar el cable ${cab.id}: ${cab.origen} quedará desconectado. Se puede deshacer (Ctrl+Z).`)) quitarCable(cab.id) }}>Desconectar (eliminar cable)</button>{' '}
      <button className="btn" onClick={() => setTraza(traza === cab.origen ? null : cab.origen)}>Rastrear conexión</button>
      <div className="note">Colores = convención gráfica del programa, no estándar. Pulsos = simulación del modelo, no tráfico real.</div></>}
    {dev && (() => { const m = dev.modeloId ? modelo(dev.modeloId) : null; return <><h3>{dev.id}</h3><K a="Modelo" b={m ? `${m.fabricante} ${m.modelo}` : 'Equipo final'} />
      {m && <><K a="U / peso" b={`${m.u} U · ${m.pesoKg} kg`} /><K a="Precio" b={`$${m.precioCLPNeto.toLocaleString('es-CL')} (${m.precioOrigen})`} /><K a="Verificado" b={m.verificado ? 'sí' : 'No — pendiente'} />
        {m.categoria === 'switch' && <><K a="PoE" b={`${poeDemandaSwitch(p, dev.id)} / ${m.poeBudgetW} W`} /><label className="note">Sustituir modelo:<br /><select onChange={e => cambiarModelo(dev.id, e.target.value)} value={dev.modeloId}>{CATALOGO.filter(x => x.categoria === 'switch').map(x => <option key={x.id} value={x.id}>{x.fabricante} {x.modelo}</option>)}</select></label></>}</>}
      {!dev.rackId && <label className="note">Consumo PoE (W)<br /><input type="number" min={0} max={100} step={0.5} value={dev.cargaPoeW ?? 0} onChange={e => editarPoe(dev.id, +e.target.value)} style={{ width: 70 }} /></label>}
      {dev.vlan !== undefined && <Direccion key={`${dev.id}|${dev.ip}|${dev.prefijo}|${dev.gateway}|${dev.vlan}`} id={dev.id} />}
      {!dev.rackId && p.cables.filter(c => c.origen === dev.id).map(c => <div key={c.id} style={{ margin: '4px 0' }}><button className="btn" onClick={() => select(c.id)} title="Abrir el inspector del cable">Ver cable {c.id}</button>{' '}<button className="btn" onClick={() => toggleCut(c.id)}>{fallas.cut.includes(c.id) ? 'Reconectar' : 'Desconectar (simular)'}</button><Recorrido id={c.id} /></div>)}
      {dev.rackId && (() => { const cs = conPuertos(p).cables.filter(c => c.origen === dev.id || c.destino === dev.id); return cs.length > 0 && <details className="note"><summary>Puertos y enlaces ({cs.length})</summary>{cs.slice(0, 40).map(c => <div key={c.id}><button className="btn" style={{ padding: '0 6px', marginRight: 4 }} onClick={() => select(c.id)} title="Abrir el inspector del cable">{c.id}</button> {c.origen === dev.id ? `p${c.pOrigen ?? '—'} → ${c.destino}` : `p${c.pDestino ?? '—'} ← ${c.origen}`} · {c.medio}{c.ppId ? ` · ${c.ppId}/${c.ppPuerto}` : ''}</div>)}{cs.length > 40 && <div>… {cs.length - 40} más</div>}</details> })()}
      {(() => { const t = trazarConexion(p, dev.id); return t && <div className="note"><b>Cadena:</b> {t.pasos.join(' → ')}<br />Canal {t.canal.toFixed(1)} m · estado: {sim.estado[dev.id] ?? '—'}</div> })()}
      {p.cables.some(c => c.origen === dev.id) && <button className="btn" onClick={() => setTraza(traza === dev.id ? null : dev.id)}>Rastrear conexión</button>}</> })()}
  </aside>
}
/** Selector contextual: varios cables comparten el punto donde se hizo clic. Resalta (hover) solo el cable bajo el puntero. */
function Candidatos() {
  const { candidatos: c, setCandidatos, select, setHover, p } = useStore()
  useEffect(() => { if (!c) return; const k = (e: KeyboardEvent) => e.key === 'Escape' && setCandidatos(null), m = (e: PointerEvent) => { if (!(e.target as Element).closest?.('.cand')) setCandidatos(null) }
    window.addEventListener('keydown', k); window.addEventListener('pointerdown', m, true); return () => { window.removeEventListener('keydown', k); window.removeEventListener('pointerdown', m, true); setHover(null) } }, [c])
  if (!c) return null
  return <div className="cand" style={{ position: 'fixed', left: Math.min(c.x + 8, window.innerWidth - 300), top: Math.min(c.y + 8, window.innerHeight - 40 - c.ids.length * 30), zIndex: 50, background: '#fff', border: '1px solid #C46B49', borderRadius: 8, boxShadow: '0 6px 24px #0003', padding: 6, maxHeight: '60vh', overflow: 'auto', width: 280 }}>
    <div className="note" style={{ margin: '0 4px 4px' }}>{c.ids.length} cables comparten este punto. Elige uno:</div>
    {c.ids.map(id => { const k = p.cables.find(x => x.id === id); return <button key={id} className="btn" style={{ display: 'block', width: '100%', textAlign: 'left', marginBottom: 3, fontSize: 12 }} onPointerEnter={() => setHover(id)} onPointerLeave={() => setHover(null)} onClick={() => { select(id); setCandidatos(null) }}><b>{id}</b><br /><span style={{ color: '#6b665c' }}>{k ? `${k.origen} → ${k.destino}` : ''}</span></button> })}</div>
}
function Presentacion() {
  const st = useStore(); const [pausa, setPausa] = useState(false)
  const ir = (n: number) => { const i = Math.max(0, Math.min(PASOS.length - 1, n)); const s = PASOS[i]; st.setPaso(i); st.setVista(s.vista)
    if (s.nivel) st.setNivel(s.nivel); if (s.ex !== undefined) st.setExplosion(s.ex)
    if (s.capas) for (const [k, v] of Object.entries(s.capas)) if ((st.capas as any)[k] !== v) st.capa(k as any) }
  useEffect(() => { ir(0) }, [])
  useEffect(() => { if (pausa) return; const t = setTimeout(() => st.paso < PASOS.length - 1 && ir(st.paso + 1), 7000); return () => clearTimeout(t) }, [st.paso, pausa])
  const s = PASOS[st.paso]
  return <div style={{ position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 60, background: '#252923', color: '#F5F2EB', padding: '14px 24px', display: 'flex', gap: 16, alignItems: 'center' }}>
    <button className="btn" onClick={() => ir(st.paso - 1)}><ChevronLeft size={14} /></button>
    <button className="btn" onClick={() => setPausa(!pausa)}>{pausa ? <Play size={14} /> : <Pause size={14} />}</button>
    <button className="btn" onClick={() => ir(st.paso + 1)}><ChevronRight size={14} /></button>
    <div style={{ flex: 1 }}><b>{st.paso + 1}/{PASOS.length} · {s.t}</b><div style={{ fontSize: 12, opacity: .8 }}>{s.d}</div></div>
    <button className="btn" onClick={() => { st.togglePresent(); document.fullscreenElement && document.exitFullscreen() }}>Salir</button></div>
}
export default function App() {
  const { ver3d, setVer3d, wifiOp, setWifiOp, capturar, capturas, undo, redo, past, future, vista, setVista, p, capas, capa, sel, setNivel, nivel, explosion, setExplosion, presentacion, togglePresent } = useStore()
  const [col, setCol] = useState(false), [msgCap, setMsgCap] = useState('')
  useEffect(() => { const k = (e: KeyboardEvent) => { if (!(e.ctrlKey || e.metaKey) || (e.target as HTMLElement).tagName === 'INPUT' || (e.target as HTMLElement).tagName === 'TEXTAREA') return
    if (e.key === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo() } else if (e.key === 'y') { e.preventDefault(); redo() } }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [])
  const r = resumen(validar(p))
  const es3d = vista === '3d' || vista === 'rack'
  useEffect(() => { if (!es3d) return
    const k = (e: KeyboardEvent) => { if (/INPUT|SELECT|TEXTAREA/.test((e.target as Element).tagName) || e.ctrlKey || e.metaKey || e.altKey) return; if (/^[1-5]$/.test(e.key)) setNivel(+e.key) }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [es3d, setNivel])
  const vv = vista === 'rack' ? '3d' : vista
  return <div className={'app' + (sel ? '' : ' nosel')}>
    <header className="top"><div className="logo"><Box size={20} color="#C46B49" />NEXORA</div><span>{p.nombre}</span><span className="sp" />
      <span className="tag">{r.criticos ? `${r.criticos} críticos` : 'Sin críticos'} · {r.no} no cumplen · {r.adv} adv.</span>
      <button className="btn" title="Deshacer (Ctrl+Z)" disabled={!past.length} onClick={undo}><Undo2 size={14} /></button><button className="btn" title="Rehacer (Ctrl+Y)" disabled={!future.length} onClick={redo}><Redo2 size={14} /></button>
      <button className="btn" onClick={() => setVista('informes')}>Exportar PDF</button>
      <button className="btn p" onClick={() => { togglePresent(); document.documentElement.requestFullscreen?.().catch(() => {}) }}><Presentation size={14} /> Presentar</button></header>
    <nav className={'side' + (col ? ' c' : '')}><button className="nav" onClick={() => setCol(!col)}><PanelLeft size={18} />{!col && 'Contraer'}</button>
      {NAV.map(([g, items]) => <div key={g}><h6>{col ? '' : g}</h6>{items.map(([id, t, I]) => <button key={id} className={'nav' + (vista === id ? ' on' : '')} onClick={() => { setVista(id); if (id === 'rack') setNivel(4) }}><I size={18} />{!col && t}</button>)}</div>)}</nav>
    <main className="main">
      {vv === 'resumen' && <Resumen />}{vv === 'etiquetas' && <Etiquetas />}{vv === 'plan' && <Plan />}{vv === 'simulacion' && <Simulacion />}{vv === 'requerimientos' && <Requerimientos />}{vv === 'informes' && <Informes />}{vv === 'topologia' && <Topologia />}{vv === 'comparador' && <Comparador />}{vv === 'plano' && <Plano2D />}{vv === 'auditoria' && <Auditoria />}{vv === 'presupuesto' && <Presupuesto />}{vv === 'inventario' && <Inventario />}
      {es3d && <>
        <div className="ctrl">
          <Barra>
            <Grupo t="Zoom"><Seg items={[{ k: 1, t: 'Edificio' }, { k: 2, t: 'Piso' }, { k: 3, t: 'Sala' }, { k: 4, t: 'Rack' }, { k: 5, t: 'Puerto' }].map(i => ({ ...i, tip: `${i.t} · tecla ${i.k}` }))} activo={k => nivel === k} onPick={setNivel} /></Grupo>
            {(() => { const N = Math.max(...p.dispositivos.map(d => d.piso), 1), todos = Array.from({ length: N }, (_, i) => i + 1), sel3 = ver3d.length ? ver3d : todos
              const pick = (k: number) => { if (k === 0) return setVer3d([]); if (!ver3d.length) return setVer3d([k]); const x = sel3.includes(k) ? sel3.filter(v => v !== k) : [...sel3, k].sort(); setVer3d(x.length === 0 || x.length === N ? [] : x) }
              return <Grupo t="Pisos"><Seg items={[{ k: 0, t: 'Todos', tip: 'Todo el edificio' }, ...todos.map(n => ({ k: n, t: `P${n}`, tip: `Piso ${n} (puedes combinar pisos)` }))]} activo={k => (k === 0 ? !ver3d.length : ver3d.includes(k))} onPick={pick} /></Grupo> })()}
            <Grupo t="Capas">
              <Tgl on={capas.cables} onClick={() => capa('cables')} icon={<Cable size={14} />} t="Cables" />
              <Tgl on={capas.wifi} onClick={() => capa('wifi')} icon={<Wifi size={14} />} t="WiFi" />
              <Tgl on={capas.etiquetas} onClick={() => capa('etiquetas')} icon={<Tag size={14} />} t="Etiquetas" />
              <Tgl on={capas.xray} onClick={() => capa('xray')} icon={<ScanEye size={14} />} t="Rayos X" tip="Muros translúcidos" />
              <Tgl on={capas.auditoria} onClick={() => capa('auditoria')} icon={<ShieldCheck size={14} />} t="Auditoría" tip="Solo elementos con hallazgos" />
            </Grupo>
            <Grupo t="Ajustes">
              <Desliz icon={<Wifi size={13} />} t="Intensidad" tip="Intensidad visual de la cobertura WiFi estimada" value={wifiOp} min={0.1} max={2} step={0.1} onChange={setWifiOp} off={!capas.wifi} />
              <Desliz icon={<Layers size={13} />} t="Explosión" tip="Separa los pisos" value={explosion} min={0} max={1} step={0.05} onChange={setExplosion} />
              <Tgl on={false} onClick={() => setMsgCap(capturar() ? `Captura guardada (${capturas.length + 1}) · va al informe` : 'No se pudo capturar')} icon={<Camera size={14} />} t="Capturar" tip="Guarda una imagen del 3D para el informe" />{msgCap && <span style={{ fontSize: 11 }}>{msgCap}</span>}
            </Grupo>
            <Grupo t="Lienzo"><Lienzo /></Grupo>
            <Grupo t="Edición"><BotonEditar /></Grupo>
          </Barra>
          <PanelHerramientas />
        </div>
        <div className="sin-sel" style={{ position: 'absolute', inset: 0 }}><Aislar><Scene3D /></Aislar></div></>}
      {presentacion && <Presentacion />}
    </main>
    <Inspector /><Candidatos />
  </div>
}
