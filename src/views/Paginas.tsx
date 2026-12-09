import { useStore } from '../store'
import { validar, resumen } from '../engine/validate'
import { presupuesto, metricasRack, cargaUPS, kwhMes, costoEnergiaMes, largoPermanente, largoCanal } from '../engine/calc'
import { modelo, CATALOGO } from '../engine/catalog'
import type { Estado } from '../engine/types'
const clp = (n: number) => '$' + Math.round(n).toLocaleString('es-CL')
const ETQ: Record<Estado, string> = { cumple: '✓ Cumple', advertencia: '▲ Advertencia', no_cumple: '✕ No cumple', pendiente: '… Pendiente', na: '— N/A' }
export const Pill = ({ e }: { e: Estado }) => <span className={'pill s-' + e}>{ETQ[e]}</span>

export function Resumen() {
  const { p, esc, setEsc, setVista } = useStore(); const hs = validar(p), r = resumen(hs), b = presupuesto(p)
  const m = metricasRack(p, p.racks[0]), u = cargaUPS(p)
  return <div className="pad">
    <div className="tag">{p.demo ? 'DEMOSTRACIÓN · datos ficticios' : 'Proyecto'}</div>
    <h1>{p.nombre}</h1><p>From requirements to reality. Cliente: {p.cliente}</p>
    <div className="kpis">
      <div><b>{clp(b.total)}</b><span>Total con IVA</span></div>
      <div><b>{(m.ocupacion * 100).toFixed(0)}%</b><span>Rack {m.uOcupadas}/{p.racks[0].uTotal} U</span></div>
      <div><b>{u.w.toFixed(0)} W</b><span>Carga UPS · {u.va.toFixed(0)} VA</span></div>
      <div><b style={{ color: r.criticos ? '#B3321F' : '#3c5a39' }}>{r.criticos}</b><span>Críticos</span></div>
    </div>
    {r.criticos > 0 && <div className="warn">⚠ El diseño requiere correcciones antes de recomendar su implementación. El % de cumplimiento no oculta los {r.criticos} incumplimientos críticos.</div>}
    <h3>Escenario de demostración</h3>
    <button className={'btn' + (esc === 'ok' ? ' p' : '')} onClick={() => setEsc('ok')}>Oficina sin fallas</button>{' '}
    <button className={'btn' + (esc === 'fallas' ? ' p' : '')} onClick={() => setEsc('fallas')}>Con incumplimientos intencionales</button>{' '}
    <button className="btn" onClick={() => setVista('auditoria')}>Ir a auditoría →</button>
    <p className="note">Herramienta de apoyo al diseño y auditoría preliminar. No constituye certificación ANSI/TIA, ISO, IEEE ni SEC.</p>
  </div>
}
const CLASE: Record<string, string> = { normativo: 'Incumplimiento normativo', fabricante: 'Incompatibilidad técnica', conectividad: 'Pérdida de conectividad', cliente: 'Requisito del cliente', configuracion: 'Configuración', diseno: 'Criterio de diseño' }
export function Auditoria() {
  const { p, localizar, setVista, corregirRecorrido, setNivel, select } = useStore(); const hs = validar(p), r = resumen(hs)
  const orden = { no_cumple: 0, advertencia: 1, pendiente: 2, cumple: 3, na: 4 } as const
  return <div className="pad" style={{ maxWidth: 1300 }}>
    <h1>Auditoría normativa</h1>
    <div className="kpis"><div><b>{r.total}</b><span>Criterios</span></div><div><b>{r.cumple}</b><span>Cumplen</span></div><div><b>{r.no}</b><span>No cumplen</span></div><div><b>{r.adv}</b><span>Advertencias</span></div><div><b>{r.pend}</b><span>Pendientes</span></div></div>
    <table><thead><tr><th>Código</th><th>Elemento</th><th>Criterio</th><th>Calculado</th><th>Límite</th><th>Resultado</th><th>Acción</th></tr></thead><tbody>
      {[...hs].sort((a, b) => orden[a.estado] - orden[b.estado]).map(h => <tr key={h.codigo}>
        <td>{h.codigo}</td><td>{h.elemento}</td>
        <td>{h.criterio}<div className="note"><b>{CLASE[h.tipo] ?? h.tipo}</b> · {h.explicacion} {h.estado !== 'cumple' && h.recomendacion}</div></td>
        <td>{h.calculado ?? '—'} {h.unidad}</td><td>{h.limite ?? '—'}</td><td><Pill e={h.estado} /></td>
        <td>{h.estado === 'no_cumple' && <>
          <button className="btn" onClick={() => { if (!localizar(h.elemento)) { select(h.elemento); setVista('3d'); setNivel(1) } }}>Localizar</button>{' '}
          {h.codigo.startsWith('L-') && <button className="btn p" onClick={() => corregirRecorrido(h.elemento)}>Optimizar recorrido</button>}</>}</td></tr>)}
    </tbody></table>
    <p className="note">Tipo de criterio: normativo (límites convencionales de cobre 90 m / 100 m), fabricante, cliente, configuración. Numerales normativos pendientes de verificar contra la edición vigente.</p>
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
