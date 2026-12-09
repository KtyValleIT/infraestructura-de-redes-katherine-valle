import { useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from '../store'
import { ping, claveRes, NOTA_MODELO, type Resultado } from '../engine/conectividad'
import { modelo } from '../engine/catalog'
import { Pill } from './Paginas'
import type { Medio } from '../engine/types'

const MS_SALTO = 800 // velocidad de la animación (no representa tiempos de red reales)
export const usePing = () => {
  const p = useStore(s => s.p), f = useStore(s => s.fallas), pg = useStore(s => s.ping)
  const r = useMemo(() => ping(p, f, pg.o, pg.d), [p, f, pg.o, pg.d]), clave = claveRes(r)
  return { r, clave, activo: !!r && pg.sent === clave, invalidado: !!r && pg.sent !== null && pg.sent !== clave }
}
export const ESTILO: Record<'cobre' | 'fibra' | 'power', { color: string; dash?: string; nombre: string }> = {
  cobre: { color: '#B5714B', nombre: 'Cobre (UTP)' }, fibra: { color: '#2C8C99', dash: '9 3', nombre: 'Fibra óptica' }, power: { color: '#8A8578', dash: '2 4', nombre: 'Alimentación eléctrica (no transporta datos)' } }
export const claseMedio = (m: Medio) => (m === 'smf' || m === 'mmf' ? 'fibra' : m === 'power' ? 'power' : 'cobre') as 'cobre' | 'fibra' | 'power'
const RES: Record<Resultado, { e: 'cumple' | 'no_cumple' | 'advertencia'; t: string }> = { entregado: { e: 'cumple', t: 'Entregado' }, descartado: { e: 'no_cumple', t: 'Descartado' }, no_comprobable: { e: 'advertencia', t: 'Conectividad no comprobable' } }

export function PanelPing() {
  const { p, ping: pg, setPing } = useStore(), { r, clave, activo, invalidado } = usePing()
  const lista = p.dispositivos.filter(d => !['ups', 'pdu', 'patch', 'organizador', 'bateria'].includes(d.modeloId ? modelo(d.modeloId).categoria : 'final')).sort((a, b) => a.id.localeCompare(b.id))
  const [t, setT] = useState(0), [play, setPlay] = useState(false), raf = useRef(0), ult = useRef(0)
  const N = r ? r.recorridos + (r.resultado === 'entregado' ? r.saltos.length : 0) : 0
  useEffect(() => { // invalidación: si cambió la infraestructura o el par, se detiene y se descarta el recorrido anterior
    setPlay(false); setT(0) }, [clave])
  useEffect(() => {
    if (!play) return; ult.current = performance.now()
    const paso = (now: number) => { const dt = now - ult.current; ult.current = now
      setT(x => { const n = x + dt / MS_SALTO; if (n >= N) { setPlay(false); return N } return n }); raf.current = requestAnimationFrame(paso) }
    raf.current = requestAnimationFrame(paso); return () => cancelAnimationFrame(raf.current)
  }, [play, N])
  const enviar = () => { if (!r) return; setPing({ sent: clave }); setT(0); setPlay(N > 0) }
  const limpiar = () => { setPing({ o: '', d: '', sent: null, pick: '' }); setPlay(false); setT(0) }
  const Sel = ({ k, label }: { k: 'o' | 'd'; label: string }) => <label className="note" style={{ marginRight: 12 }}>{label}{' '}
    <select value={pg[k]} onChange={e => setPing({ [k]: e.target.value, sent: null })}><option value="">—</option>{lista.map(d => <option key={d.id} value={d.id}>{d.id}{d.ip ? ` · ${d.ip}` : ''}</option>)}</select>{' '}
    <button className={'btn' + (pg.pick === k ? ' p' : '')} title="Luego haz clic en un equipo de la topología" onClick={() => setPing({ pick: pg.pick === k ? '' : k })}>{pg.pick === k ? 'Haz clic en la topología…' : 'Elegir en topología'}</button></label>
  const usar = (k: 'o' | 'd') => () => useStore.getState().sel && setPing({ [k]: useStore.getState().sel!, sent: null })
  return <div style={{ border: '1px solid var(--piedra, #d8d3c8)', borderRadius: 8, padding: 12, margin: '12px 0', background: '#fff' }}>
    <h3 style={{ marginTop: 0 }}>Ping ICMP simulado</h3>
    <p className="warn" style={{ margin: '4px 0 8px' }}>Paquetes y resultados simulados: sin latencias, tiempos ni tráfico real. Estimación lógica, no configuración de red validada.</p>
    <div><Sel k="o" label="Origen" /><Sel k="d" label="Destino" />
      <button className="btn" onClick={usar('o')} title="Usa el equipo seleccionado como origen">Selección → origen</button>{' '}<button className="btn" onClick={usar('d')}>Selección → destino</button></div>
    <div style={{ margin: '8px 0' }}>
      <button className="btn p" disabled={!r} onClick={enviar}>▶ Enviar ping</button>{' '}
      <button className="btn" disabled={!activo || N === 0 || t >= N} onClick={() => setPlay(x => !x)}>{play ? '⏸ Pausar' : '⏯ Reanudar'}</button>{' '}
      <button className="btn" disabled={!activo} onClick={enviar}>↻ Repetir</button>{' '}
      <button className="btn" disabled={!activo} onClick={() => { setPlay(false); setT(0) }}>⏮ Reiniciar</button>{' '}
      <button className="btn" onClick={limpiar}>✕ Limpiar</button></div>
    {!r && <p className="note">Elige un origen y un destino distintos para enviar un ping.</p>}
    {invalidado && <p className="warn">La infraestructura o la selección cambió: el resultado anterior quedó invalidado. Vuelve a enviar el ping.</p>}
    {r && activo && <Recorrido r={r} t={t} />}
    {r && activo && t >= N && <Resultados r={r} />}
    {r && !activo && !invalidado && <p className="note">Listo para enviar {r.origen} → {r.destino}.</p>}
    <Leyenda />
  </div>
}
function Leyenda() {
  return <p className="note" style={{ marginBottom: 0 }}>Leyenda (colores y trazos propios de esta aplicación, no una norma universal):{' '}
    {(['cobre', 'fibra', 'power'] as const).map(k => <span key={k} style={{ marginRight: 12, whiteSpace: 'nowrap' }}><svg width={34} height={8}><line x1={0} y1={4} x2={34} y2={4} stroke={ESTILO[k].color} strokeWidth={3} strokeDasharray={ESTILO[k].dash} /></svg> {ESTILO[k].nombre}</span>)}
    <span style={{ whiteSpace: 'nowrap', marginRight: 12 }}><b style={{ color: '#1F6FB2' }}>●</b> Echo Request</span><span style={{ whiteSpace: 'nowrap' }}><b style={{ color: '#3C7A39' }}>●</b> Echo Reply</span></p>
}
function Recorrido({ r, t }: { r: NonNullable<ReturnType<typeof ping>>; t: number }) {
  const p = useStore(s => s.p), f = useStore(s => s.fallas), n = r.nodos.length, gap = n > 1 ? Math.min(190, 1000 / (n - 1)) : 0, W = 120 + Math.max(0, n - 1) * gap, y = 70
  const X = (i: number) => 60 + i * gap, ok = r.resultado === 'entregado', S = r.saltos.length
  const pos = (() => { // posición del paquete a lo largo de la franja
    if (t <= r.recorridos) return { x: X(0) + t * gap, req: true }
    return { x: X(S) - (t - r.recorridos) * gap, req: false } })()
  const listo = t >= r.recorridos + (ok ? S : 0), fin = listo && !ok
  const i = r.interrupcion, xm = !i ? null : i.tipo === 'cable' ? (() => { const k = r.saltos.findIndex(s => s.cableId === i.cableId); return k < 0 ? X(0) : (X(k) + X(k + 1)) / 2 })() : X(Math.max(0, r.nodos.indexOf(i.en)))
  return <div style={{ overflowX: 'auto', maxWidth: '100%' }}><svg width={W} height={160} style={{ background: '#FAF9F6', borderRadius: 8, display: 'block' }}>
    {r.saltos.map((s, k) => { const e = ESTILO[claseMedio(s.medio)], corte = r.interrupcion?.cableId === s.cableId, hecho = ok || k < r.recorridos
      return <g key={s.cableId}><line x1={X(k)} y1={y} x2={X(k + 1)} y2={y} stroke={corte ? '#B3321F' : hecho ? e.color : '#A39E94'} strokeWidth={hecho ? 5 : 2} strokeDasharray={corte ? '6 4' : hecho ? e.dash : '3 5'} opacity={hecho || corte ? 1 : 0.6} />
        <text x={(X(k) + X(k + 1)) / 2} y={y - 12} textAnchor="middle" fontSize={10} fill="#6b665c">{s.medio} · p{s.pDe ?? '·'}→p{s.pA ?? '·'}</text>
        <text x={(X(k) + X(k + 1)) / 2} y={y + 24} textAnchor="middle" fontSize={9} fill="#8a8578"><title>{s.cableId}</title>{s.cableId.length > 17 ? s.cableId.slice(0, 16) + '…' : s.cableId}</text></g> })}
    {r.nodos.map((id, k) => { const d = p.dispositivos.find(x => x.id === id), apag = f.off.includes(id), esO = k === 0, esD = id === r.destino, noAlc = !ok && k > r.recorridos
      return <g key={id + k} opacity={noAlc ? 0.4 : 1}><rect x={X(k) - 46} y={y - 20} width={92} height={40} rx={6} fill={esO || esD ? '#252923' : '#E6D7C8'} stroke={apag || (i?.tipo === 'equipo' && i.en === id) ? '#B3321F' : '#252923'} strokeWidth={apag ? 3 : 1} />
        <text x={X(k)} y={y - 4} textAnchor="middle" fontSize={11} fill={esO || esD ? '#F5F2EB' : '#252923'}>{id}</text>
        <text x={X(k)} y={y + 11} textAnchor="middle" fontSize={9} fill={esO || esD ? '#F5F2EB' : '#252923'}>{d?.ip ?? ''}{d?.vlan !== undefined ? ` · V${d.vlan}` : ''}</text>
        <text x={X(k)} y={y - 26} textAnchor="middle" fontSize={10} fill="#6b665c">{esO ? 'ORIGEN' : esD ? 'DESTINO' : ''}{apag ? ' · apagado' : ''}{noAlc ? ' · no alcanzado' : ''}</text></g> })}
    {!listo && <g><circle cx={pos.x} cy={y} r={9} fill={pos.req ? '#1F6FB2' : '#3C7A39'} stroke="#fff" strokeWidth={2} /><text x={pos.x} y={y + 52} textAnchor="middle" fontSize={11} fontWeight={700} fill={pos.req ? '#1F6FB2' : '#3C7A39'}>{pos.req ? 'Echo Request' : 'Echo Reply'}</text></g>}
    {listo && ok && <text x={X(0)} y={140} fontSize={12} fill="#3C7A39">✓ Echo Request ida y Echo Reply vuelta completados (simulado)</text>}
    {fin && xm !== null && <g><text x={xm} y={y + 6} textAnchor="middle" fontSize={26} fontWeight={700} fill={r.resultado === 'no_comprobable' ? '#7a5200' : '#B3321F'}>{r.resultado === 'no_comprobable' ? '?' : '✕'}</text><text x={xm} y={140} textAnchor="middle" fontSize={11} fill={r.resultado === 'no_comprobable' ? '#7a5200' : '#B3321F'}>{r.resultado === 'no_comprobable' ? 'No comprobable aquí' : 'Interrupción'}</text></g>}
  </svg></div>
}
function Resultados({ r }: { r: NonNullable<ReturnType<typeof ping>> }) {
  const e = RES[r.resultado], tramo = (a: number, b: number) => r.nodos.slice(a, b + 1).map((n, j) => (a + j === 0 ? n : `[p${r.saltos[a + j - 1].pDe ?? '·'}→p${r.saltos[a + j - 1].pA ?? '·'}] ${n}`)).join(' → '), ok = r.resultado === 'entregado', hecho = Math.min(r.recorridos, r.saltos.length)
  return <div style={{ margin: '8px 0' }}><p><Pill e={e.e} /> <b>{e.t}</b> · {r.origen} → {r.destino} · {r.clase ?? (r.alcance === 'otra_red' ? 'comunicación hacia otra red' : 'sin clasificar')}</p>
    <p>{r.motivo}</p>
    {r.saltos.length > 0 && <p className="note"><b>Recorrido realizado ({hecho} de {r.saltos.length} enlaces):</b> {tramo(0, hecho)}</p>}
    {!ok && hecho < r.saltos.length && <p className="note"><b>Recorrido previsto, no realizado:</b> {tramo(hecho, r.saltos.length)}</p>}
    {r.interrupcion && r.resultado !== 'entregado' && <p className="note"><b>Punto de interrupción (✕ en la franja):</b> {r.interrupcion.tipo === 'cable' ? 'cable' : r.interrupcion.tipo === 'equipo' ? 'equipo' : 'configuración lógica de'} {r.interrupcion.en}</p>}
    {r.notas.filter(x => x !== NOTA_MODELO).map(x => <p key={x} className="note">{x}</p>)}<p className="note">{NOTA_MODELO}</p></div>
}
