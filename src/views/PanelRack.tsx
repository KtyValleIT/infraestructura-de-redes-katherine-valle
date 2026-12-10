import { useEffect, useMemo, useState } from 'react'
import { Server } from 'lucide-react'
import { useStore } from '../store'
import { modelo, CATALOGO } from '../engine/catalog'
import { capacidadRack, bloquesLibres, instalable, sinInstalar, validarColocacion, puedeRetirar, ocupacionU } from '../engine/rack'
import { Tgl } from './Controles'
import type { Proyecto, Rack } from '../engine/types'

export function BotonEditarRack() {
  const rackEd = useStore(s => s.rackEd), setRackEd = useStore(s => s.setRackEd), nivel = useStore(s => s.nivel), setNivel = useStore(s => s.setNivel)
  return <Tgl on={rackEd} onClick={() => { setRackEd(!rackEd); if (!rackEd && nivel < 4) setNivel(4) }} icon={<Server size={14} />} t="Editar rack" tip="Arrastra equipos entre U, ve la grilla y haz clic en un espacio libre para instalar" />
}
const clp = (n: number) => '$' + Math.round(n).toLocaleString('es-CL')
const F = ({ a, b }: { a: string; b: React.ReactNode }) => <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 12, padding: '1px 0' }}><span style={{ color: '#6B7280' }}>{a}</span><b style={{ textAlign: 'right' }}>{b}</b></div>

/** Capacidad del rack: U, bloque libre más grande, peso, profundidad y energía. Lo que el catálogo no define no se inventa. */
export function CapacidadRack({ p, r }: { p: Proyecto; r: Rack }) {
  const c = useMemo(() => capacidadRack(p, r), [p, r])
  return <div data-testid="capacidad-rack">
    <F a="U totales" b={c.uTotal} /><F a="Ocupadas" b={c.uOcupadas} /><F a="Disponibles" b={`${c.uLibres} (${((1 - c.ocupacion) * 100).toFixed(0)} % libre)`} />
    <div style={{ height: 6, background: '#E5E7EB', borderRadius: 3, margin: '3px 0' }}><div style={{ width: `${Math.min(100, c.ocupacion * 100)}%`, height: 6, borderRadius: 3, background: c.ocupacion > 0.9 ? '#DC2626' : c.ocupacion > 0.75 ? '#F59E0B' : '#2563EB' }} /></div>
    <F a="Ocupación" b={`${(c.ocupacion * 100).toFixed(0)} %`} /><F a="Mayor bloque libre" b={`${c.mayorBloque} U`} />
    <F a="Peso" b={`${c.pesoKg.toFixed(1)} / ${c.maxKg} kg`} />
    <F a="Profundidad" b={`equipos ≤ ${c.profMaxMm} mm · rack ${c.profRackMm} mm`} />
    <F a="Consumo (propio + PoE)" b={`${c.consumoW.toFixed(0)} W`} />
    <F a="Capacidad UPS" b={c.upsW ? `${c.upsW} W · libre ${c.wLibres!.toFixed(0)} W` : 'sin UPS con dato de potencia'} />
  </div>
}

function Instalar({ p, r, u0 }: { p: Proyecto; r: Rack; u0: number }) {
  const { instalarEn, setLibreSel } = useStore(), libres = sinInstalar(p), [tab, setTab] = useState<'cat' | 'ex'>('cat'), [u, setU] = useState(u0)
  const [mod, setMod] = useState(''), [dev, setDev] = useState(''), [err, setErr] = useState('')
  useEffect(() => { setU(u0); setErr('') }, [u0, r.id])
  const modeloId = tab === 'ex' ? p.dispositivos.find(d => d.id === dev)?.modeloId ?? '' : mod
  const m = modeloId ? modelo(modeloId) : null, v = m ? validarColocacion(p, r, modeloId, u) : null
  const bloque = useMemo(() => { const o = ocupacionU(p, r); let n = 0; for (let k = u; k <= r.uTotal && !o.has(k); k++) n++; return n }, [p, r, u])
  const catal = useMemo(() => CATALOGO.filter(x => instalable(x.id)), [])
  return <div data-testid="instalar-equipo" style={{ marginTop: 8, borderTop: '1px solid #E5E7EB', paddingTop: 6 }}>
    <b style={{ fontSize: 13 }}>Instalar equipo en {r.id} · U{u0} libre</b>
    <div className="seg" role="group" style={{ margin: '4px 0' }}><button className={tab === 'cat' ? 'on' : ''} onClick={() => setTab('cat')}>Catálogo</button><button className={tab === 'ex' ? 'on' : ''} disabled={!libres.length} title={libres.length ? '' : 'No hay equipos del proyecto sin instalar'} onClick={() => setTab('ex')}>Existente ({libres.length})</button></div>
    {tab === 'cat' ? <select data-testid="inst-modelo" value={mod} onChange={e => setMod(e.target.value)} style={{ width: '100%' }}><option value="">Elegir modelo…</option>{catal.map(x => <option key={x.id} value={x.id}>{x.categoria} · {x.fabricante} {x.modelo} ({x.u} U)</option>)}</select>
      : <select data-testid="inst-existente" value={dev} onChange={e => setDev(e.target.value)} style={{ width: '100%' }}><option value="">Elegir equipo…</option>{libres.map(d => <option key={d.id} value={d.id}>{d.id} · {modelo(d.modeloId).modelo}</option>)}</select>}
    <label className="note" style={{ display: 'block', margin: '4px 0' }}>Posición inicial (U) <input data-testid="inst-u" type="number" min={1} max={r.uTotal} value={u} onChange={e => setU(+e.target.value)} style={{ width: 56 }} /></label>
    {m && v && <div style={{ background: '#F9FAFB', borderRadius: 6, padding: 6 }}>
      <F a="Modelo" b={`${m.fabricante} ${m.modelo}`} /><F a="U necesarias" b={m.u} /><F a="Espacio contiguo desde U" b={`${u}: ${bloque} U`} />
      <F a="Profundidad" b={`${m.profundidadMm} mm`} /><F a="Peso" b={`${m.pesoKg} kg`} /><F a="Consumo" b={`${m.consumoW} W${m.poeBudgetW ? ` · PoE ${m.poeBudgetW} W` : ''}`} />
      <F a="Precio neto" b={`${clp(m.precioCLPNeto)} (${m.precioOrigen})`} />
      <F a="Compatibilidad" b={v.ok ? <span style={{ color: '#15803D' }}>Compatible</span> : <span style={{ color: '#B91C1C' }}>No compatible</span>} />
      {!m.verificado && <div className="note" style={{ color: '#92400E' }}>Especificaciones no verificadas (catálogo de referencia).</div>}
      {v.motivos.map(x => <div key={x} data-testid="inst-motivo" style={{ color: '#B91C1C', fontSize: 12 }}>⛔ {x}</div>)}
      {tab === 'cat' && <div className="note">Se agrega un equipo nuevo al proyecto (inventario y presupuesto). No se crean conexiones automáticas.</div>}
      {tab === 'ex' && <div className="note">Mismo equipo del proyecto: conserva ID, IP, VLAN, cables y precio (no se duplica).</div>}
    </div>}
    {err && <div style={{ color: '#B91C1C', fontSize: 12 }}>{err}</div>}
    <div style={{ marginTop: 6, display: 'flex', gap: 6 }}>
      <button className="btn p" data-testid="inst-confirmar" disabled={!m || !v?.ok} onClick={() => { const id = instalarEn(r.id, u, tab === 'cat' ? mod : null, tab === 'ex' ? dev : null); if (!id) setErr('No se pudo instalar en esa posición.') }}>Instalar</button>
      <button className="btn" onClick={() => setLibreSel(null)}>Cancelar</button></div>
  </div>
}

export function PanelRack() {
  const p = useStore(s => s.p), sel = useStore(s => s.sel), rackEd = useStore(s => s.rackEd), libre = useStore(s => s.libreSel), arr = useStore(s => s.rackDrag), aviso = useStore(s => s.avisoRack)
  const dev = p.dispositivos.find(d => d.id === sel), rid = libre?.rackId ?? p.racks.find(r => r.id === sel)?.id ?? dev?.rackId ?? (rackEd ? p.racks[0]?.id : undefined)
  const r = p.racks.find(x => x.id === rid)
  if (!r || !(rackEd || libre)) return null
  const dd = arr ? p.dispositivos.find(d => d.id === arr.id) : null
  return <div className="panel noprint" data-testid="panel-rack" style={{ position: 'absolute', left: 12, bottom: 12, zIndex: 6, width: 300, maxHeight: '60%', overflowY: 'auto', padding: 10 }}>
    <b style={{ fontSize: 13 }}>{r.id} · capacidad</b>
    <CapacidadRack p={p} r={r} />
    {rackEd && <div className="note" style={{ marginTop: 6 }}>Arrastra un equipo en vertical (se ajusta a U enteras). Esc cancela. Clic en un espacio verde para instalar. {bloquesLibres(p, r).length} bloque(s) libre(s).</div>}
    {dd && arr && <div data-testid="estado-arrastre" style={{ fontSize: 12, fontWeight: 700, color: arr.ok ? '#15803D' : '#B91C1C' }}>{dd.id} → U{arr.u}: {arr.ok ? 'posición válida (suelta para confirmar)' : 'posición no válida'}</div>}
    {aviso && !arr && <div data-testid="aviso-rack" className="note" style={{ color: '#374151' }}>{aviso}</div>}
    {libre && libre.rackId === r.id && <Instalar p={p} r={r} u0={libre.u} />}
  </div>
}

/** Edición numérica de la U en el inspector (misma acción validada que el arrastre) y retiro del rack. */
export function EditarU({ id }: { id: string }) {
  const p = useStore(s => s.p), moverU = useStore(s => s.moverU), retirar = useStore(s => s.retirar), d = p.dispositivos.find(x => x.id === id), r = p.racks.find(x => x.id === d?.rackId)
  const [msg, setMsg] = useState(''), [val, setVal] = useState(String(d?.uPos ?? 1))
  useEffect(() => { setVal(String(d?.uPos ?? 1)); setMsg('') }, [d?.uPos, id])
  if (!d || !r || !d.modeloId) return null
  const m = modelo(d.modeloId)
  const aplicar = () => { const u = Math.round(+val); if (u === d.uPos) return; const v = validarColocacion(p, r, d.modeloId, u, d.id); if (!v.ok) { setMsg(v.motivos[0]); setVal(String(d.uPos ?? 1)); return } setMsg(''); moverU(d.id, u) } // una sola acción (un deshacer) al confirmar con Enter o al salir del campo
  return <div className="note" style={{ margin: '6px 0' }}>
    Posición inicial (U) <input data-testid="u-numerica" type="number" min={1} max={r.uTotal - m.u + 1} value={val} style={{ width: 56 }} onChange={e => setVal(e.target.value)} onBlur={aplicar} onKeyDown={e => { if (e.key === 'Enter') aplicar() }} /> · ocupa {m.u} U (U{d.uPos}–U{(d.uPos ?? 1) + m.u - 1})
    {msg && <div data-testid="u-error" style={{ color: '#B91C1C' }}>⛔ {msg}</div>}
    <div><button className="btn" data-testid="retirar-rack" disabled={!puedeRetirar(p, d.id)} title={puedeRetirar(p, d.id) ? 'Quita el equipo del rack sin borrarlo del proyecto' : 'Tiene cables: desconéctalos primero'} onClick={() => retirar(d.id)}>Retirar del rack</button></div>
  </div>
}
