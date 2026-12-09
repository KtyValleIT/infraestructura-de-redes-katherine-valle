import { useMemo } from 'react'
import { useStore } from '../store'
import { MEDIOS_CONEXION, candidatosConexion, evaluarConexion, puertosLibresDe } from '../engine/conexion'
import { nombreDe } from './nombres'
import type { Medio } from '../engine/types'

/** Evaluación en vivo de la conexión en curso (la misma que se aplica al confirmar). */
export function useConexionPrevia() {
  const p = useStore(s => s.p), herr = useStore(s => s.herramienta), c = useStore(s => s.conexion)
  return useMemo(() => (herr === 'cable' && c.origen && c.destino ? evaluarConexion(p, { medio: c.medio, origen: c.origen, destino: c.destino, pOrigen: c.pOrigen, pDestino: c.pDestino }) : null), [p, herr, c])
}
/** Panel de la herramienta «Conectar cable»: medio → origen → destino → puertos → vista previa → Conectar / Cancelar (Esc). */
export function PanelConexion() {
  const { p, conexion: c, setConexion, confirmarConexion, setHerramienta, avisar, piso } = useStore(), prev = useConexionPrevia()
  const cands = candidatosConexion(p), enRack = c.rack ? cands.filter(d => d.rackId === c.rack) : []
  const opt = (sel: string | null, otro: string | null) => <>{!sel && <option value="">— elegir —</option>}{cands.filter(d => d.id !== otro).map(d => <option key={d.id} value={d.id}>{nombreDe(p, d.id)}{d.rackId ? ` · ${d.rackId}` : ` · piso ${d.piso}`}</option>)}</>
  const puerto = (id: string | null, n: number | undefined, set: (v: number | undefined) => void, et: string) => {
    if (!id || !p.dispositivos.find(d => d.id === id)?.modeloId) return null
    const libres = puertosLibresDe(p, id, c.medio)
    return <label className="note" style={{ display: 'block' }}>Puerto {et}: <select aria-label={`Puerto ${et}`} value={n ?? ''} onChange={e => set(e.target.value ? +e.target.value : undefined)}><option value="">Automático (menor libre)</option>{libres.map(k => <option key={k} value={k}>{k}</option>)}</select>{!libres.length && <b style={{ color: '#B3321F' }}> sin puertos libres</b>}</label>
  }
  const ir = () => { const m = confirmarConexion(); if (m) avisar(m, 'warn') }
  return <div className="panel-con noprint" role="group" aria-label="Conectar cable" style={{ position: 'absolute', right: 12, top: 96, zIndex: 6, width: 300, background: '#FBF9F4f2', border: '1px solid #D9D2C3', borderRadius: 10, padding: 10, boxShadow: '0 4px 14px #0002', fontSize: 12.5 }}>
    <b>Conectar cable</b> <span className="note">· piso {piso}</span>
    <div style={{ margin: '6px 0' }}><span className="note">1. Medio</span><div className="seg" role="group">{MEDIOS_CONEXION.map(m => <button key={m.m} className={c.medio === m.m ? 'on' : ''} aria-pressed={c.medio === m.m} onClick={() => setConexion({ medio: m.m as Medio, pOrigen: undefined, pDestino: undefined })}>{m.t}</button>)}</div></div>
    <label className="note" style={{ display: 'block' }}>2. Origen <select aria-label="Origen" value={c.origen ?? ''} onChange={e => setConexion({ origen: e.target.value || null, pOrigen: undefined })}>{opt(c.origen, c.destino)}</select></label>
    <label className="note" style={{ display: 'block' }}>3. Destino <select aria-label="Destino" value={c.destino ?? ''} onChange={e => setConexion({ destino: e.target.value || null, pDestino: undefined })}>{opt(c.destino, c.origen)}</select></label>
    {c.rack && <label className="note" style={{ display: 'block' }}>Equipo del rack {c.rack}: <select aria-label="Equipo del rack" value="" onChange={e => e.target.value && useStore.getState().elegirConexion(e.target.value)}><option value="">— elegir —</option>{enRack.map(d => <option key={d.id} value={d.id}>{d.id}</option>)}</select></label>}
    {puerto(c.origen, c.pOrigen, v => setConexion({ pOrigen: v }), 'origen')}{puerto(c.destino, c.pDestino, v => setConexion({ pDestino: v }), 'destino')}
    <div role="status" aria-live="polite" data-testid="previa-conexion" style={{ margin: '6px 0', padding: 6, borderRadius: 6, background: prev ? (prev.ok ? '#EEF3EC' : '#FBECE8') : '#F0ECE2' }}>
      {!c.origen && <span>Clic en el equipo de origen (o elígelo arriba).</span>}{c.origen && !c.destino && <span>Origen: <b>{c.origen}</b>. Ahora el equipo de destino.</span>}
      {prev && !prev.ok && <span style={{ color: '#B3321F' }}><b>No se puede conectar.</b> {prev.motivo}</span>}
      {prev?.ok && prev.cable && <span><b>{prev.cable.origen} → {prev.cable.destino}</b> · {MEDIOS_CONEXION.find(m => m.m === prev.cable!.medio)?.t}<br />Puertos: {prev.cable.pOrigen ?? 'NIC'} → {prev.cable.pDestino ?? 'NIC'}{prev.cable.ppId ? ` · patch panel ${prev.cable.ppId} puerto ${prev.cable.ppPuerto}` : ''}<br />Ruta {(prev.permanenteM! - prev.cable.reservaM).toFixed(1)} m + reserva {prev.cable.reservaM} m = <b>{prev.permanenteM!.toFixed(1)} m</b>{prev.cable.medio.startsWith('cat') ? ` · canal ${prev.canalM!.toFixed(1)} m` : ''}{prev.avisos.map((a, i) => <span key={i} style={{ display: 'block', color: '#8A5A00' }}>⚠ {a}</span>)}</span>}
    </div>
    <div style={{ display: 'flex', gap: 6 }}><button className="btn p" disabled={!prev?.ok} onClick={ir}>Conectar</button>
      <button className="btn" onClick={() => (c.origen || c.destino ? setConexion({ origen: null, destino: null, pOrigen: undefined, pDestino: undefined, rack: null }) : setHerramienta(null))} title="Descarta la conexión en curso (Esc); otra vez Esc sale de la herramienta">Cancelar (Esc)</button></div>
  </div>
}
