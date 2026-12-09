import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { useStore } from '../store'
import { etiquetas, textoQR } from '../engine/edicion'
import { planBase, programar, rutaCritica, type Tarea } from '../engine/plan'

function QR({ texto }: { texto: string }) {
  const [svg, setSvg] = useState('')
  useEffect(() => { QRCode.toString(texto, { type: 'svg', margin: 0, errorCorrectionLevel: 'M' }).then(setSvg).catch(() => setSvg('')) }, [texto])
  return <div style={{ width: 64, height: 64 }} dangerouslySetInnerHTML={{ __html: svg }} />
}
export function Etiquetas() {
  const { p } = useStore(); const es = etiquetas(p)
  return <div className="pad" style={{ maxWidth: 1250 }}><h1>Etiquetas con QR</h1>
    <p className="noprint">{es.length} etiquetas. Cada QR codifica <code>NEXORA|proyecto|identificador</code> (legible con cualquier lector). <button className="btn p" onClick={() => window.print()}>Imprimir hoja</button></p>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(210px,1fr))', gap: 8 }}>
      {es.map(e => <div key={e.id} style={{ border: '1px solid #A39E94', borderRadius: 6, padding: 8, display: 'flex', gap: 8, background: '#fff', breakInside: 'avoid' }}>
        <QR texto={textoQR(p, e.id)} /><div style={{ fontSize: 11 }}><b style={{ fontSize: 13 }}>{e.id}</b><br />{e.tipo}<br /><span style={{ color: '#6b665c' }}>{e.detalle}</span></div></div>)}</div></div>
}
export function Plan() {
  const { p } = useStore(); const [dias, setDias] = useState<Record<string, number>>({}); const ts: Tarea[] = planBase(p).map(t => (dias[t.id] ? { ...t, dias: dias[t.id] } : t)); // el plan se deriva del proyecto; solo se guardan las duraciones editadas
  const [ini, setIni] = useState(new Date().toISOString().slice(0, 10))
  const r = programar(ts), crit = r ? rutaCritica(ts, r) : new Set<string>(), total = r ? Math.max(...Object.values(r).map(x => x.fin)) : 0
  const fecha = (d: number) => { const x = new Date(ini + 'T00:00:00'); x.setDate(x.getDate() + d); return x.toLocaleDateString('es-CL') }
  const csv = () => { const rows = ['id,tarea,dias,inicio,fin,responsable,dependencias,riesgo', ...ts.map(t => [t.id, `"${t.nombre}"`, t.dias, r ? fecha(r[t.id].ini) : '', r ? fecha(r[t.id].fin) : '', `"${t.responsable}"`, t.deps.join('|'), `"${t.riesgo}"`].join(','))].join('\n')
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([rows], { type: 'text/csv' })); a.download = 'cronograma.csv'; a.click() }
  const W = 560, k = total ? W / total : 1
  return <div className="pad" style={{ maxWidth: 1250 }}><h1>Plan de implementación</h1>
    <p>Inicio: <input type="date" value={ini} onChange={e => setIni(e.target.value)} /> · Duración total: <b>{total} días corridos</b> · {r ? `Término estimado ${fecha(total)}` : <b style={{ color: '#B3321F' }}>Dependencias circulares</b>} <button className="btn" onClick={csv}>Exportar CSV</button> <button className="btn" onClick={() => setDias({})}>Restablecer</button> <button className="btn noprint" onClick={() => window.print()}>Imprimir</button></p>
    <p className="note">Duraciones por reglas (supuestos: 10 cables/día para tendido, 16/día para terminación, cuadrilla de 2). Editables. Fechas en días corridos: no considera feriados ni disponibilidad real.</p>
    <table><thead><tr><th>Tarea</th><th>Días</th><th>Depende de</th><th>Responsable</th><th>Cronograma (en rojo: ruta crítica)</th><th>Riesgo</th></tr></thead><tbody>
      {ts.map(t => <tr key={t.id}><td>{t.hito ? '◆ ' : ''}{t.nombre}</td>
        <td>{t.hito ? 0 : <input type="number" min={1} value={t.dias} style={{ width: 54 }} onChange={e => setDias({ ...dias, [t.id]: Math.max(1, +e.target.value || 1) })} />}</td>
        <td>{t.deps.join(', ') || '—'}</td><td>{t.responsable}</td>
        <td>{r && <svg width={W} height={16}><rect x={r[t.id].ini * k} y={t.hito ? 2 : 3} width={Math.max(t.hito ? 10 : 3, t.dias * k)} height={t.hito ? 12 : 10} fill={crit.has(t.id) ? '#B3321F' : '#849580'} rx={2} transform={t.hito ? `rotate(45 ${r[t.id].ini * k + 5} 8)` : ''} /></svg>}</td>
        <td className="note">{t.riesgo}</td></tr>)}</tbody></table>
    <h3>Lista de aceptación y entrega</h3><ul>{['Certificación de cada enlace con instrumento (permanente ≤ 90 m, canal ≤ 100 m)', 'Etiquetado coincide con el inventario', 'Pruebas de conectividad por VLAN', 'Prueba de respaldo UPS', 'Planos as-built y configuraciones entregados'].map(x => <li key={x}>☐ {x}</li>)}</ul></div>
}
