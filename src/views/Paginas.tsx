import { Marca } from './Marca'
import { useState } from 'react'
import { useStore } from '../store'
import { nombreDe } from './nombres'
import { validar, resumen } from '../engine/validate'
import { presupuesto, metricasRack, cargaUPS, kwhMes, costoEnergiaMes, largoPermanente, largoCanal } from '../engine/calc'
import { modelo, CATALOGO } from '../engine/catalog'
import type { Estado } from '../engine/types'
const clp = (n: number) => '$' + Math.round(n).toLocaleString('es-CL')
const ETQ: Record<Estado, string> = { cumple: '✓ Cumple', advertencia: '▲ Advertencia', no_cumple: '✕ No cumple', pendiente: '… Pendiente', na: '— N/A' }
export const Pill = ({ e }: { e: Estado }) => <span className={'pill s-' + e}>{ETQ[e]}</span>

export function Resumen() {
  const { p, esc, setEsc, setVista, fallas } = useStore(); const hs = validar(p, fallas), r = resumen(hs), b = presupuesto(p)
  const m = metricasRack(p, p.racks[0]), u = cargaUPS(p)
  return <div className="pad">
    <div className="hero"><Marca tono="claro" size={40} /><div className="tag">{p.demo ? 'DEMOSTRACIÓN · datos ficticios' : 'Proyecto'}</div></div>
    <h1>{p.nombre}</h1><p>From requirements to reality. Cliente: {p.cliente}</p>
    <div className="kpis">
      <div><b>{clp(b.total)}</b><span>Total con IVA</span></div>
      <div><b>{(m.ocupacion * 100).toFixed(0)}%</b><span>Rack {m.uOcupadas}/{p.racks[0].uTotal} U</span></div>
      <div><b>{u.w.toFixed(0)} W</b><span>Carga UPS · {u.va.toFixed(0)} VA</span></div>
      <div><b style={{ color: r.criticos ? '#DC2626' : '#166534' }}>{r.criticos}</b><span>Críticos</span></div>
    </div>
    {r.criticos > 0 && <div className="warn">⚠ El diseño requiere correcciones antes de recomendar su implementación. El % de cumplimiento no oculta los {r.criticos} incumplimientos críticos.</div>}
    <h3>Escenario de demostración</h3>
    <button className={'btn' + (esc === 'ok' ? ' p' : '')} onClick={() => setEsc('ok')}>Oficina sin fallas</button>{' '}
    <button className={'btn' + (esc === 'fallas' ? ' p' : '')} onClick={() => setEsc('fallas')}>Con incumplimientos intencionales</button>{' '}
    <button className="btn" onClick={() => setVista('auditoria')}>Ir a auditoría →</button>
    <p className="note">Herramienta de apoyo al diseño y auditoría preliminar. No constituye certificación ANSI/TIA, ISO, IEEE ni SEC.</p>
  </div>
}
const CLASE: Record<string, string> = { normativo: 'Criterio normativo', fabricante: 'Compatibilidad técnica', conectividad: 'Conectividad', cliente: 'Requisito del cliente', configuracion: 'Configuración', diseno: 'Criterio de diseño' }
const FILTROS: [Estado | 'todos', string][] = [['todos', 'Todos'], ['no_cumple', 'Incumplimientos'], ['advertencia', 'Advertencias'], ['pendiente', 'Pendientes'], ['cumple', 'Cumplen'], ['na', 'No aplican']]
export function Auditoria() {
  const { p, localizar, setVista, corregirRecorrido, setNivel, select, setPiso, fallas } = useStore(); const hs = validar(p, fallas), r = resumen(hs)
  const [est, setEst] = useState<Estado | 'todos'>('todos'), [cls, setCls] = useState('todas'), [q, setQ] = useState('')
  const mp = q.toLowerCase().match(/piso\s*(\d+)/), pq = { piso: mp ? +mp[1] : null, texto: q.toLowerCase().replace(/piso\s*\d+/, '').trim() } // «piso N» filtra por piso exacto
  const orden = { no_cumple: 0, advertencia: 1, pendiente: 2, cumple: 3, na: 4 } as const
  const nf = fallas.off.length + fallas.cut.length + (fallas.apagon ? 1 : 0)
  const pisoDe = (id: string) => /^WIFI-P\d+$/.test(id) ? +id.slice(6) : p.dispositivos.find(d => d.id === id)?.piso ?? p.racks.find(x => x.id === id)?.piso ?? (() => { const c = p.cables.find(x => x.id === id); return c ? p.dispositivos.find(d => d.id === c.origen)?.piso : undefined })()
  /** Los hallazgos de conectividad y de cobertura WiFi reflejan el estado operativo simulado cuando hay fallas activas; el resto es diseño. */
  const operativo = (h: { tipo: string; codigo: string }) => nf > 0 && (h.tipo === 'conectividad' || h.codigo.startsWith('WIFI-COB'))
  const texto = (h: (typeof hs)[0]) => `${h.codigo} ${h.elemento} ${nombreDe(p, h.elemento)} piso ${pisoDe(h.elemento) ?? ''} ${h.criterio}`.toLowerCase()
  const vis = [...hs].filter(h => (est === 'todos' || h.estado === est) && (cls === 'todas' || h.tipo === cls) && (!pq.texto || pq.texto.split(/\s+/).every(t => texto(h).includes(t))) && (pq.piso === null || pisoDe(h.elemento) === pq.piso)).sort((a, b) => orden[a.estado] - orden[b.estado])
  const existe = (id: string) => /^WIFI-P\d+$/.test(id) || !!(p.dispositivos.some(d => d.id === id) || p.racks.some(x => x.id === id) || p.cables.some(c => c.id === id))
  const ir = (id: string) => { const pi = pisoDe(id); if (pi) setPiso(pi); if (/^WIFI-P\d+$/.test(id)) { if (!useStore.getState().capas.wifi) useStore.getState().capa('wifi'); select(null); setVista('plano'); return } if (!localizar(id)) { select(id); setVista('3d'); setNivel(1) } }
  const cuenta = (e: Estado | 'todos') => (e === 'todos' ? hs.length : hs.filter(h => h.estado === e).length)
  return <div className="pad" style={{ maxWidth: 1300 }}>
    <h1>Auditoría normativa</h1>
    <div className="kpis"><div><b>{r.total}</b><span>Criterios</span></div><div><b>{r.cumple}</b><span>Cumplen</span></div><div><b>{r.no}</b><span>No cumplen</span></div><div><b>{r.adv}</b><span>Advertencias</span></div><div><b>{r.pend}</b><span>Pendientes</span></div></div>
    {nf > 0 && <div className="warn" style={{ marginBottom: 8 }}>Hay {nf} falla(s) simulada(s) activa(s): los criterios marcados «Operativo (simulado)» reflejan ese estado, no el diseño del proyecto.</div>}
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', margin: '8px 0' }}>
      {FILTROS.map(([k, t]) => <button key={k} className={'btn' + (est === k ? ' p' : '')} aria-pressed={est === k} onClick={() => setEst(k)}>{t} ({cuenta(k)})</button>)}
      <select value={cls} onChange={e => setCls(e.target.value)} title="Tipo de criterio"><option value="todas">Todos los tipos</option>{Object.entries(CLASE).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>
      <input type="search" placeholder="Buscar equipo, cable, piso o código…" value={q} onChange={e => setQ(e.target.value)} style={{ minWidth: 240 }} aria-label="Buscar en la auditoría" />
      {(est !== 'todos' || cls !== 'todas' || q) && <button className="btn" onClick={() => { setEst('todos'); setCls('todas'); setQ('') }}>Limpiar filtros</button>}</div>
    <div className="note">{vis.length} de {hs.length} criterios</div>
    <table><thead><tr><th>Código</th><th>Elemento</th><th>Criterio</th><th>Calculado</th><th>Límite</th><th>Resultado</th><th>Acción</th></tr></thead><tbody>
      {vis.map(h => <tr key={h.codigo}>
        <td>{h.codigo}</td><td>{nombreDe(p, h.elemento)}{nombreDe(p, h.elemento) !== h.elemento && <div className="note" style={{ margin: 0 }}>{h.elemento}</div>}</td>
        <td>{h.criterio}<div className="note"><b>{CLASE[h.tipo] ?? h.tipo}</b> · {operativo(h) ? 'Operativo (simulado)' : 'Diseño'} · {h.explicacion} {h.estado !== 'cumple' && h.recomendacion}</div></td>
        <td>{h.calculado ?? '—'} {h.unidad}</td><td>{h.limite ?? '—'}</td><td><Pill e={h.estado} /></td>
        <td>{existe(h.elemento) && <button className="btn" title="Selecciona el elemento y lo muestra en el entorno 3D" onClick={() => ir(h.elemento)}>Localizar</button>}{' '}
          {h.estado === 'no_cumple' && h.codigo.startsWith('L-') && <button className="btn p" onClick={() => corregirRecorrido(h.elemento)}>Optimizar recorrido</button>}</td></tr>)}
      {!vis.length && <tr><td colSpan={7} className="note">Ningún criterio coincide con los filtros.</td></tr>}
    </tbody></table>
    <p className="note">Tipo de criterio: normativo (límites convencionales de cobre 90 m / 100 m), compatibilidad técnica, cliente, configuración, diseño y conectividad. Numerales normativos pendientes de verificar contra la edición vigente.</p>
  </div>
}
export function Presupuesto() {
  const { p } = useStore(); const b = presupuesto(p)
  return <div className="pad"><h1>Presupuesto (CLP, neto)</h1>
    <table><thead><tr><th>Descripción</th><th>Cant.</th><th>Unid.</th><th>P. unit.</th><th>Subtotal</th><th>Origen precio</th></tr></thead><tbody>
      {b.lineas.map((l, i) => <tr key={i}><td>{l.desc}</td><td>{l.cant}</td><td>{l.unidad}</td><td>{clp(l.unit)}</td><td>{clp(l.sub)}</td><td>{l.origen}</td></tr>)}
      <tr><td colSpan={4}><b>Subtotal neto</b></td><td colSpan={2}>{clp(b.neto)}</td></tr>
      <tr><td colSpan={4}>IVA 19 %</td><td colSpan={2}>{clp(b.iva)}</td></tr>
      <tr><td colSpan={4}><b>Total</b></td><td colSpan={2}><b>{clp(b.total)}</b></td></tr>
      <tr><td colSpan={4}>Diferencia vs presupuesto cliente ({clp(p.presupuestoClienteCLP)})</td><td colSpan={2}>{clp(b.diferencia)}</td></tr></tbody></table>
    <h3>Energía</h3><p>Carga {cargaUPS(p).w.toFixed(0)} W → {kwhMes(cargaUPS(p).w).toFixed(0)} kWh/mes → {clp(costoEnergiaMes(p))}/mes a {p.tarifaCLPkWh} CLP/kWh. Fórmula: kWh = W×24 h×30/1000. PoE entregado se cuenta una sola vez.</p>
    <p className="note">Precios ESTIMADOS/referenciales, no son cotizaciones. Mano de obra y contingencia son supuestos editables.</p>
    <button className="btn p noprint" onClick={() => window.print()}>Imprimir / guardar PDF</button></div>
}
export function Inventario() {
  const { p } = useStore()
  const csv = () => { const rows = ['id,modelo,piso,rack,uPos', ...p.dispositivos.map(d => [d.id, d.modeloId, d.piso, d.rackId ?? '', d.uPos ?? ''].join(','))].join('\n')
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([rows], { type: 'text/csv' })); a.download = 'inventario.csv'; a.click() }
  return <div className="pad"><h1>Inventario y etiquetado</h1><button className="btn" onClick={csv}>Exportar CSV</button>
    <table><thead><tr><th>ID</th><th>Modelo</th><th>Piso</th><th>Cable</th><th>Permanente</th><th>Canal</th></tr></thead><tbody>
      {p.dispositivos.map(d => { const c = p.cables.find(c => c.origen === d.id); return <tr key={d.id + d.etiqueta}><td>{d.id}</td><td>{d.modeloId ? modelo(d.modeloId).modelo : 'Equipo final'}</td><td>{d.piso}</td>
        <td>{c?.id ?? '—'}</td><td>{c ? largoPermanente(c).toFixed(1) + ' m' : ''}</td><td>{c ? largoCanal(c).toFixed(1) + ' m' : ''}</td></tr> })}</tbody></table>
    <h3>Catálogo referencial</h3><table><tbody>{CATALOGO.filter(m => m.categoria === 'switch').map(m => <tr key={m.id}><td>{m.fabricante} {m.modelo}</td><td>{m.puertos}p · PoE {m.poeBudgetW} W</td><td>{clp(m.precioCLPNeto)} ({m.precioOrigen})</td></tr>)}</tbody></table></div>
}
