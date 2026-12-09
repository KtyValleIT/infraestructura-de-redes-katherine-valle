import { useStore } from '../store'
import { useSim } from './useSim'
import { impacto, puntosUnicosFallo, redundanciaFisica, esInfra, type EstadoDisp } from '../engine/simulacion'
import { modelo } from '../engine/catalog'
import { perdidas } from '../engine/conectividad'
import { PanelPing } from './Ping'
const ET: Record<EstadoDisp, string> = { ok: 'Operativo', apagado: 'Apagado', sin_enlace: 'Sin enlace', sin_salida: 'Sin salida' }
export default function Simulacion() {
  const { p, fallas: f, toggleOff, toggleCut, setApagon, limpiarFallas, select, setVista, setNivel } = useStore(); const sim = useSim(), imp = impacto(p, sim)
  const spof = puntosUnicosFallo(p), red = redundanciaFisica(p)
  const elementos = p.dispositivos.filter(d => esInfra(d) || modelo(d.modeloId || 'x' as any)?.categoria === 'ups' || modelo(d.modeloId || 'x' as any)?.categoria === 'ap')
  const Btn = ({ id }: { id: string }) => <button className={'btn' + (f.off.includes(id) ? ' p' : '')} style={{ margin: 3 }} onClick={() => toggleOff(id)}>{f.off.includes(id) ? '⏻ Encender ' : '⏻ Apagar '}{id}</button>
  return <div className="pad" style={{ maxWidth: 1250 }}><h1>Simulación de fallos</h1>
    <p className="warn">Simulación lógica por grafos y reglas (energía, enlace, PoE, salida). No emula protocolos ni mide tráfico real. La autonomía de la UPS no se calcula: se asume que cubre el evento.</p>
    <h3>Provocar fallos</h3>
    <div>{elementos.map(d => <Btn key={d.id} id={d.id} />)}</div>
    <p><label><input type="checkbox" checked={f.apagon} onChange={e => setApagon(e.target.checked)} /> Corte eléctrico general</label>{' '}
      <select value="" onChange={e => e.target.value && toggleCut(e.target.value)}><option value="">Desconectar cable…</option>{p.cables.map(c => <option key={c.id} value={c.id}>{f.cut.includes(c.id) ? '✕ ' : ''}{c.id}</option>)}</select>{' '}
      <button className="btn" onClick={limpiarFallas}>Restablecer todo</button></p>
    {f.cut.length > 0 && <p className="note">Cables desconectados: {f.cut.join(', ')} (clic en el selector para reconectar)</p>}
    <div className="kpis"><div><b style={{ color: imp.dispositivos ? '#DC2626' : '#166534' }}>{imp.dispositivos}</b><span>Dispositivos afectados</span></div><div><b>{imp.usuarios}</b><span>Puestos de usuario</span></div>
      <div><b>{imp.internet ? 'Sí' : 'No'}</b><span>Salida operativa</span></div></div>
    <p className="note">Pérdida de conectividad local (sin enlace o apagados): <b>{perdidas(sim).local}</b> · pérdida de salida hacia otras redes: <b>{perdidas(sim).salida}</b> · el tráfico local entre equipos que conservan un camino sigue disponible aunque falle el router.</p>
    {Object.keys(imp.porServicio).length > 0 && <p>Servicios afectados: {Object.entries(imp.porServicio).map(([k, v]) => `${k} (${v})`).join(' · ')}</p>}
    {sim.afectados.length > 0 && <table><thead><tr><th>Dispositivo</th><th>Estado</th><th>Causa</th><th></th></tr></thead><tbody>
      {sim.afectados.slice(0, 40).map(id => <tr key={id}><td>{id}</td><td><span className="pill s-no_cumple">✕ {ET[sim.estado[id]]}</span></td><td>{sim.causa[id]}</td><td><button className="btn" onClick={() => { select(id); setVista('plano') }}>Ver</button></td></tr>)}</tbody></table>}
    {sim.afectados.length > 40 && <p className="note">…y {sim.afectados.length - 40} más.</p>}
    <PanelPing />
    <h3>Puntos únicos de fallo</h3>
    {spof.length === 0 ? <p><span className="pill s-cumple">✓ Ninguno detectado</span> con la redundancia modelada.</p> :
      <table><thead><tr><th>Elemento</th><th>Equipos que perderían servicio</th><th>Motivo</th></tr></thead><tbody>{spof.map(x => <tr key={x.id}><td>{x.id}</td><td>{x.afectados}</td><td>{x.motivo}</td></tr>)}</tbody></table>}
    {red.length > 0 && <p><b>Redundancia física potencial:</b> {red.map(x => `${x.id} (${x.caminos} caminos independientes)`).join(' · ')}. Existen caminos alternos entre enlaces, pero no se modelan STP, VRRP ni routing: la conmutación operativa no está garantizada (dos caminos entre switches sin STP pueden formar bucles).</p>}
    <p className="note">Cada falla individual se simula por separado. Los LED del modelo 3D y los equipos del plano 2D reflejan este estado.</p></div>
}
