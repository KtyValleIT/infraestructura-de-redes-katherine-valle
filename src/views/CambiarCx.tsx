import { useMemo, useState } from 'react'
import { Route, Replace, Crosshair, Map as MapaI, Box, Network, Server, X } from 'lucide-react'
import { useStore } from '../store'
import { candidatosConexion, MEDIOS_CONEXION } from '../engine/conexion'
import { evaluarCambio, cadenaDesde, type CambioCx } from '../engine/reconexion'
import { largoCanal } from '../engine/calc'
import { conPuertos } from '../engine/puertos'
import { pisoDeAltura } from '../engine/vistaPiso'
import { nombreDe } from './nombres'
import { useSim } from './useSim'
import type { Medio } from '../engine/types'

const sel: React.CSSProperties = { border: '1px solid #2563EB', borderRadius: 6, background: '#fff', maxWidth: '100%' }
/** Panel «Cambiar conexión»: muestra la conexión actual y la propuesta antes de confirmar. No aplica nada hasta pulsar «Confirmar cambio». */
export function CambiarConexion({ id }: { id: string }) {
  const p = useStore(s => s.p), setCx = useStore(s => s.setCambioCx), cambiar = useStore(s => s.cambiarConexion), c = p.cables.find(x => x.id === id)
  const [ch, setCh] = useState<CambioCx>({}), [err, setErr] = useState('')
  const v = useMemo(() => evaluarCambio(p, id, ch), [p, id, ch])
  if (!c) return null
  const origen = ch.origen ?? c.origen, destino = ch.destino ?? c.destino, medio = ch.medio ?? c.medio, equipos = candidatosConexion(p)
  const puerto = (lado: 'O' | 'D') => {
    const k = lado === 'O' ? 'pOrigen' : 'pDestino', e = lado === 'O' ? origen : destino, mismo = e === (lado === 'O' ? c.origen : c.destino), libres = lado === 'O' ? v.libresO : v.libresD, d = p.dispositivos.find(x => x.id === e)
    const actual = lado === 'O' ? c.pOrigen : c.pDestino, val = ch[k] === undefined ? (mismo ? 'cur' : 'auto') : ch[k] === null ? 'auto' : String(ch[k])
    if (d && !d.modeloId) return <span className="note">interfaz única (equipo final)</span>
    return <select aria-label={`Puerto de ${lado === 'O' ? 'origen' : 'destino'}`} data-testid={`cx-p${lado}`} style={sel} value={val} onChange={e => { const x = e.target.value; setCh({ ...ch, [k]: x === 'cur' ? undefined : x === 'auto' ? null : +x }) }}>
      {mismo && actual && <option value="cur">Actual (p{actual})</option>}<option value="auto">Automático (primer libre)</option>
      {libres.filter(n => !(mismo && n === actual)).map(n => <option key={n} value={n}>Puerto {n}</option>)}</select>
  }
  return <div className="note" data-testid="cambiar-cx" style={{ border: '2px solid #EA580C', borderRadius: 8, padding: 8, margin: '8px 0', background: '#FFF7ED' }}>
    <b>Cambiar conexión · {id}</b> <button className="btn" style={{ float: 'right', padding: '0 6px' }} aria-label="Cancelar cambio" onClick={() => setCx(null)}><X size={12} /></button>
    <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '4px 8px', alignItems: 'center', margin: '6px 0' }}>
      <span>Origen</span><span><select aria-label="Equipo de origen" data-testid="cx-origen" style={sel} value={origen} onChange={e => setCh({ ...ch, origen: e.target.value, pOrigen: undefined })}>{equipos.map(d => <option key={d.id} value={d.id}>{nombreDe(p, d.id)}</option>)}</select> {puerto('O')}</span>
      <span>Destino</span><span><select aria-label="Equipo de destino" data-testid="cx-destino" style={sel} value={destino} onChange={e => setCh({ ...ch, destino: e.target.value, pDestino: undefined })}>{equipos.map(d => <option key={d.id} value={d.id}>{nombreDe(p, d.id)}</option>)}</select> {puerto('D')}</span>
      <span>Medio</span><select aria-label="Medio de transmisión" data-testid="cx-medio" style={sel} value={medio} onChange={e => setCh({ ...ch, medio: e.target.value as Medio, pOrigen: undefined, pDestino: undefined })}>{MEDIOS_CONEXION.map(m => <option key={m.m} value={m.m}>{m.t}</option>)}</select></div>
    <div data-testid="cx-actual"><b>Actual:</b> {v.antes}</div>
    {v.ok ? <div data-testid="cx-propuesta" style={{ color: '#166534' }}><b>Propuesta:</b> {v.despues}</div> : <div data-testid="cx-error" role="alert" style={{ color: '#B91C1C' }}><b>No se puede aplicar:</b> {v.motivo}</div>}
    {v.avisos.map((a, i) => <div key={i} data-testid="cx-aviso" style={{ color: '#92400E' }}>▲ Advertencia técnica (no impide el diseño): {a}</div>)}
    {err && <div role="alert" style={{ color: '#B91C1C' }}>{err}</div>}
    <div style={{ display: 'flex', gap: 6, marginTop: 6 }}><button className="btn p" data-testid="cx-confirmar" disabled={!v.ok || (!v.despues || v.despues === v.antes)} title={v.ok ? 'Aplica el cambio completo (se deshace con una sola acción)' : v.motivo} onClick={() => setErr(cambiar(id, ch) ?? '')}>Confirmar cambio</button><button className="btn" onClick={() => setCx(null)}>Cancelar</button></div>
    <div className="note" style={{ margin: '4px 0 0' }}>No modifica IP, VLAN ni gateway. Si algo falla, la conexión original queda intacta.</div></div>
}
/** Pisos por los que pasa un cable (en orden), para seguir un rastreo por segmentos. */
export const pisosDeCable = (p: ReturnType<typeof useStore.getState>['p'], id: string) => { const c = p.cables.find(x => x.id === id); return c ? [...new Set(c.ruta.map(q => pisoDeAltura(q[1], p)))] : [] }
const Acc = ({ t, tip, onClick, icon, on, testid }: { t: string; tip: string; onClick: () => void; icon?: React.ReactNode; on?: boolean; testid?: string }) => <button className={'btn' + (on ? ' p' : '')} data-testid={testid} title={tip} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '3px 8px', fontSize: 12 }} onClick={onClick}>{icon}{t}</button>

/** Trazabilidad física en ambos sentidos y acciones de localización. `desde`: equipo (o equipo del puerto) por el que se empieza a leer la cadena. */
export function Trazabilidad({ cableId, desde }: { cableId: string; desde: string }) {
  const p = useStore(s => s.p), st = useStore.getState, traza = useStore(s => s.traza), fallas = useStore(s => s.fallas), puertoRes = useStore(s => s.puertoRes), sim = useSim(), c = conPuertos(p).cables.find(x => x.id === cableId)
  if (!c) return null
  const cadena = cadenaDesde(p, cableId, desde), fin = p.dispositivos.find(d => !d.rackId && (d.id === c.origen || d.id === c.destino)), otro = p.dispositivos.find(d => d.id === (desde === c.origen ? c.destino : c.origen))
  const estado = fallas.cut.includes(c.id) ? 'Cable cortado (falla simulada)' : fallas.off.includes(c.origen) || fallas.off.includes(c.destino) ? 'Equipo apagado (simulado)' : (fin && sim.estado[fin.id]) ? `Operativo: ${sim.estado[fin.id]}` : 'Operativo'
  const pisoDe = (id: string) => p.dispositivos.find(d => d.id === id)?.piso ?? p.racks.find(r => r.id === p.dispositivos.find(d => d.id === id)?.rackId)?.piso ?? st().piso
  const loc = (id: string, puerto?: string) => { const s = st(); s.setPiso(pisoDe(id)); const dv = p.dispositivos.find(d => d.id === id)
    if (puerto && dv?.rackId) { s.select(c.id); if (s.localizarPuerto(puerto)) { s.setTraza(c.id); return } }
    if (s.vista === 'plano' && !dv?.rackId) s.select(id); else if (s.vista === 'topologia') s.select(id); else if (!s.localizar(id)) s.select(id)
    if (dv?.rackId || s.vista === '3d') { s.select(c.id); s.setTraza(c.id) } }
  const puertoDe = (lado: 'O' | 'D') => { const n = lado === 'O' ? c.pOrigen : c.pDestino, e = lado === 'O' ? c.origen : c.destino; return n && p.dispositivos.find(d => d.id === e)?.rackId ? `${e}-p${n}` : undefined }
  const vista = (v: 'plano' | 'topologia') => { const s = st(); s.setPiso(pisoDe(c.origen)); s.select(c.id); s.setVista(v) }
  const rastreando = traza === c.id
  const pisos = pisosDeCable(p, c.id)
  return <div className="note" data-testid="trazabilidad" style={{ margin: '6px 0' }}>
    <div><b>Trazabilidad</b> · {c.id} · {c.medio} · {largoCanal(c).toFixed(1)} m{fin?.vlan !== undefined ? ` · VLAN ${fin.vlan}` : ''}</div>
    <div data-testid="traza-estado">Estado: {estado}{otro && !otro.rackId ? '' : otro ? ` · vecino: ${nombreDe(p, otro.id)}` : ''}</div>
    {puertoRes && <div data-testid="puerto-resaltado" style={{ color: '#0E7490' }}>Puerto resaltado: <b>{puertoRes.replace(/-p(\d+)$/, ' · puerto $1')}</b></div>}
    <ol style={{ margin: '4px 0 6px 16px', padding: 0 }}>{cadena.map((x, i) => <li key={i}><b>{x.tipo}</b> {x.etiqueta}<br /><span style={{ color: '#71717A' }}>{x.detalle}</span></li>)}</ol>
    <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
      <Acc testid="acc-rastrear" on={rastreando} icon={<Route size={12} />} t={rastreando ? 'Salir del rastreo' : 'Rastrear conexión'} tip="Resalta el recorrido completo y atenúa los demás cables" onClick={() => st().setTraza(rastreando ? null : c.id)} />
      <Acc testid="acc-origen" icon={<Crosshair size={12} />} t="Localizar origen" tip={`Ir a ${c.origen}`} onClick={() => loc(c.origen, puertoDe('O'))} />
      <Acc testid="acc-destino" icon={<Crosshair size={12} />} t="Localizar destino" tip={`Ir a ${c.destino}`} onClick={() => loc(c.destino, puertoDe('D'))} />
      <Acc testid="acc-2d" icon={<MapaI size={12} />} t="Ver en plano 2D" tip="Abre el plano 2D en el piso del cable" onClick={() => vista('plano')} />
      <Acc testid="acc-3d" icon={<Box size={12} />} t="Ver en entorno 3D" tip="Enfoca el cable en el entorno 3D" onClick={() => { const s = st(); s.setPiso(pisoDe(c.origen)); if (!s.localizar(c.id)) s.localizar(c.origen); s.select(c.id) }} />
      <Acc testid="acc-topologia" icon={<Network size={12} />} t="Ver en topología" tip="Muestra el cable en la topología lógica" onClick={() => vista('topologia')} />
      {(puertoDe('D') || puertoDe('O')) && <Acc testid="acc-rack" icon={<Server size={12} />} t="Ver puerto en rack" tip={`Puerto ${c.pDestino} de ${c.destino}`} onClick={() => loc(c.pDestino && puertoDe('D') ? c.destino : c.origen, puertoDe('D') ?? puertoDe('O'))} />}
      <Acc testid="acc-cambiar" icon={<Replace size={12} />} t="Cambiar conexión…" tip="Cambia equipo, puerto o medio sin reconstruir el cable" onClick={() => st().setCambioCx(c.id)} />
      {rastreando && pisos.length > 1 && pisos.map(n => <Acc key={n} t={`Piso ${n}`} tip="Seguir el rastreo en este piso" onClick={() => { st().setPiso(n); if (st().vista === '3d') st().localizar(c.id) }} />)}
    </div></div>
}
/** Aviso persistente mientras hay un rastreo activo: identifica el cable, permite seguirlo por pisos y salir. */
export function BannerRastreo() {
  const traza = useStore(s => s.traza), p = useStore(s => s.p), setTraza = useStore(s => s.setTraza)
  const c = traza ? p.cables.find(x => x.id === traza || (x.origen === traza)) : undefined
  if (!traza || !c) return null
  const pisos = pisosDeCable(p, c.id)
  return <div data-testid="banner-rastreo" style={{ position: 'absolute', left: '50%', bottom: 14, transform: 'translateX(-50%)', zIndex: 9, background: '#FFFFFFEE', border: '1px solid #EA580C', borderRadius: 8, padding: '5px 10px', fontSize: 12, display: 'flex', gap: 8, alignItems: 'center', boxShadow: '0 4px 14px #0002' }}>
    <Route size={14} color="#EA580C" /><span>Rastreo: <b>{c.id}</b> · <span style={{ color: '#16A34A' }}>● origen {c.origen}</span> → <span style={{ color: '#2563EB' }}>● destino {c.destino}</span></span>
    {pisos.length > 1 && pisos.map(n => <button key={n} className="btn" style={{ padding: '0 6px' }} onClick={() => { const s = useStore.getState(); s.setPiso(n); if (s.vista === '3d') s.localizar(c.id) }}>Piso {n}</button>)}
    <button className="btn p" data-testid="salir-rastreo" style={{ padding: '2px 8px' }} onClick={() => setTraza(null)}>Salir del rastreo</button></div>
}
