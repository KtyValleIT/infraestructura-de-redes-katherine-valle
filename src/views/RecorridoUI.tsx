import { useEffect, useState } from 'react'
import { Footprints, LogOut, RotateCcw, Play, Server } from 'lucide-react'
import { useStore } from '../store'
import { camRec } from './camRec'

const Tecla = ({ k }: { k: string }) => <kbd style={{ background: '#292D32', color: '#fff', borderRadius: 4, padding: '1px 6px', fontSize: 11, fontFamily: 'inherit', fontWeight: 700 }}>{k}</kbd>
const caja: React.CSSProperties = { whiteSpace: 'nowrap', background: '#FFFFFFEE', border: '1px solid var(--line2)', borderRadius: 8, boxShadow: '0 4px 14px #0002', padding: '6px 10px', fontSize: 12 }
export const salir = () => { camRec.ctl.soltar?.(); useStore.getState().salirRec() }

/** Botón de la barra 3D. */
export function BotonRecorrer() {
  return <button className="btn" data-testid="recorrer" title="Recorrer el edificio en primera persona (WASD + mouse)" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }} onClick={() => useStore.getState().entrarRec()}><Footprints size={14} /> Recorrer</button>
}
/** Mientras se inspecciona un rack con la vista existente: volver al mismo punto del recorrido. */
export function VolverRecorrido() {
  return <div style={{ position: 'absolute', bottom: 14, left: '50%', transform: 'translateX(-50%)', zIndex: 12, display: 'flex', gap: 8 }}>
    <button className="btn p" data-testid="volver-recorrido" onClick={() => useStore.getState().volverRec()}><Footprints size={14} style={{ verticalAlign: -2 }} /> Volver al recorrido</button>
    <button className="btn" data-testid="salir-recorrido" onClick={salir}>Salir del recorrido</button></div>
}
const CAPAS: [keyof ReturnType<typeof useStore.getState>['capas'], string][] = [['cables', 'Cables'], ['wifi', 'WiFi'], ['etiquetas', 'Etiquetas'], ['auditoria', 'Auditoría'], ['mobiliario', 'Mobiliario'], ['cielo', 'Cielo raso']]
/** Interfaz inmersiva: solo controles compactos de navegación e interacción. */
export function RecorridoHUD() {
  const rec = useStore(s => s.rec), capas = useStore(s => s.capas), wifiUI = useStore(s => s.wifiUI), wifiOp = useStore(s => s.wifiOp), p = useStore(s => s.p)
  const [toast, setToast] = useState('')
  useEffect(() => { if (!rec.aviso) return; setToast(rec.aviso.t); const t = setTimeout(() => setToast(''), 3200); return () => clearTimeout(t) }, [rec.aviso?.n])
  const pisos = Array.from({ length: Math.max(...p.dispositivos.map(d => d.piso), 1) }, (_, i) => i + 1), a = rec.apunta
  const motivo = rec.pausa === 'panel' ? 'Recorrido en pausa mientras se usa el inspector.' : rec.pausa === 'foco' ? 'El navegador perdió el foco: el movimiento se detuvo.' : 'Cursor liberado: el movimiento está detenido.'
  const pausado = !!rec.pausa, set = useStore.getState().setWifiUI
  return <>
    <div style={{ position: 'absolute', top: 12, left: 12, zIndex: 12, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
      <button className="btn p" data-testid="salir-recorrido" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }} onClick={salir}><LogOut size={14} /> Salir del recorrido</button>
      {pisos.length > 1 && <div className="seg" role="group" aria-label="Piso del recorrido" style={{ background: '#FFFFFFEE', borderRadius: 8 }}>{pisos.map(n => <button key={n} data-testid={`rec-piso-${n}`} className={rec.piso === n ? 'on' : ''} title={`Ir al piso ${n}`} onClick={() => { useStore.getState().setRec({ piso: n }) }}>P{n}</button>)}</div>}
      <button className="btn" data-testid="restablecer" style={{ ...caja, display: 'inline-flex', alignItems: 'center', gap: 4, padding: '5px 9px' }} onClick={() => camRec.ctl.restablecer?.()}><RotateCcw size={13} /> Restablecer posición</button>
    </div>
    {!pausado && <div style={{ position: 'absolute', left: '50%', top: '50%', width: 6, height: 6, marginLeft: -3, marginTop: -3, borderRadius: 3, background: '#FFFFFFDD', boxShadow: '0 0 0 1.5px #292D32AA', zIndex: 11, pointerEvents: 'none' }} data-testid="mira" />}
    {!pausado && (a || rec.cerca) && <div data-testid="mira-texto" style={{ position: 'absolute', left: '50%', top: 'calc(50% + 18px)', transform: 'translateX(-50%)', zIndex: 11, pointerEvents: 'none', ...caja, textAlign: 'center' }}>
      {a && <div style={{ fontWeight: 700 }}>{a.txt}{a.tipo === 'equipo' && <span style={{ fontWeight: 400, color: 'var(--muted)' }}> · {a.id}</span>}</div>}
      {a?.tipo === 'puerta' && <div><Tecla k="E" /> {a.abierta ? 'Cerrar puerta' : 'Abrir puerta'}</div>}
      {a && a.tipo !== 'puerta' && <div><Tecla k="E" /> Inspeccionar</div>}
      {(a?.tipo === 'rack' || a?.rackId || rec.cerca) && <div><Tecla k="F" /> Inspección del rack</div>}
    </div>}
    {toast && <div data-testid="rec-aviso" style={{ position: 'absolute', left: '50%', top: '38%', transform: 'translateX(-50%)', zIndex: 13, ...caja, background: '#FEF3C7', borderColor: '#CA8A04', pointerEvents: 'none' }}>{toast}</div>}
    {pausado && <div data-testid="rec-pausa" style={{ position: 'absolute', left: '50%', bottom: 70, transform: 'translateX(-50%)', zIndex: 13, ...caja, padding: '10px 14px', display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'center', maxWidth: 420 }}>
      <div>{motivo}</div>
      <div style={{ display: 'flex', gap: 8 }}><button className="btn p" data-testid="continuar" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }} onClick={() => camRec.ctl.reanudar?.()}><Play size={13} /> Continuar recorrido</button><button className="btn" onClick={salir}>Salir</button></div>
      <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>Sensibilidad del mouse <input type="range" data-testid="sens" min={0.3} max={2.5} step={0.1} value={rec.sens} onChange={e => useStore.getState().setRec({ sens: +e.target.value })} /> <span>{rec.sens.toFixed(1)}×</span></label>
    </div>}
    <div style={{ position: 'absolute', top: 12, right: 12, zIndex: 12, ...caja, display: 'flex', flexDirection: 'column', gap: 6, maxWidth: 300, opacity: pausado ? 1 : 0.82 }} data-testid="rec-capas">
      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>{CAPAS.map(([k, t]) => <button key={k} className={'btn' + (capas[k] ? ' p' : '')} style={{ padding: '2px 8px', fontSize: 11 }} data-testid={`rec-capa-${k}`} onClick={() => useStore.getState().capa(k)}>{t}</button>)}</div>
      {!capas.mobiliario && <div style={{ color: '#92400E' }}>Mobiliario oculto: no colisiona.</div>}
      {capas.wifi && <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <div>Cobertura WiFi estimada y simulada. {(['mapa', 'volumen', 'ambos'] as const).map(v => <button key={v} className={'btn' + (wifiUI.vol === v ? ' p' : '')} style={{ marginLeft: 3, padding: '0 6px', fontSize: 11 }} onClick={() => set({ vol: v })}>{v === 'mapa' ? 'Mapa' : v === 'volumen' ? 'Volumen' : 'Ambos'}</button>)}</div>
        <label>Mapa <input type="range" min={0.1} max={2} step={0.1} value={wifiOp} onChange={e => useStore.getState().setWifiOp(+e.target.value)} /></label>
        <label>Relleno <input type="range" min={0.03} max={0.4} step={0.01} value={wifiUI.opVol} onChange={e => set({ opVol: +e.target.value })} /></label>
        <label>Contorno <input type="range" min={0.1} max={1} step={0.05} value={wifiUI.opLinea} onChange={e => set({ opLinea: +e.target.value })} /></label></div>}
      {!pausado && <div style={{ color: 'var(--muted)' }}>Esc libera el cursor para usar estos controles.</div>}
    </div>
    <div style={{ position: 'absolute', left: '50%', bottom: 12, transform: 'translateX(-50%)', zIndex: 11, ...caja, display: 'flex', gap: 10, alignItems: 'center', opacity: 0.85, pointerEvents: 'none' }}>
      <span><Tecla k="W" /><Tecla k="A" /><Tecla k="S" /><Tecla k="D" /> o flechas</span><span><Tecla k="Shift" /> rápido</span><span><Tecla k="E" /> interactuar</span><span><Tecla k="F" /> <Server size={11} style={{ verticalAlign: -1 }} /> rack</span><span><Tecla k="1" />–<Tecla k="9" /> piso</span><span><Tecla k="R" /> restablecer</span><span><Tecla k="Esc" /> soltar cursor</span>
      {rec.modo === 'arrastre' && <span style={{ color: '#92400E' }}>Sin Pointer Lock: arrastra el mouse para mirar.</span>}
    </div>
  </>
}
