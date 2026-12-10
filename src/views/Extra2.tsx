import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { useStore } from '../store'
import { etiquetas, textoQR } from '../engine/edicion'
import { riesgosDe, nivelRiesgo, etiquetaRiesgo, CAT_RIESGO, MEDIDAS_SEGURIDAD } from '../engine/riesgos'
import { METODOLOGIA, JUSTIFICACION } from '../engine/plan'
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
      {es.map(e => <div key={e.id} style={{ border: '1px solid #71717A', borderRadius: 6, padding: 8, display: 'flex', gap: 8, background: '#fff', breakInside: 'avoid' }}>
        <QR texto={textoQR(p, e.id)} /><div style={{ fontSize: 11 }}><b style={{ fontSize: 13 }}>{e.id}</b><br />{e.tipo}<br /><span style={{ color: '#71717A' }}>{e.detalle}</span></div></div>)}</div></div>
}
export function Plan() {
  const { p, setPlanDias, setRiesgos } = useStore(); const ts: Tarea[] = planBase(p); const riesgos = riesgosDe(p), setDias = (_: Record<string, number>) => Object.keys(p.planDias ?? {}).forEach(k => setPlanDias(k, null)), dias = p.planDias ?? {}; // el plan se deriva del proyecto; solo se guardan las duraciones editadas
  const [ini, setIni] = useState(new Date().toISOString().slice(0, 10))
  const r = programar(ts), crit = r ? rutaCritica(ts, r) : new Set<string>(), total = r ? Math.max(...Object.values(r).map(x => x.fin)) : 0
  const fecha = (d: number) => { const x = new Date(ini + 'T00:00:00'); x.setDate(x.getDate() + d); return x.toLocaleDateString('es-CL') }
  const csv = () => { const rows = ['id,tarea,dias,inicio,fin,responsable,dependencias,riesgo', ...ts.map(t => [t.id, `"${t.nombre}"`, t.dias, r ? fecha(r[t.id].ini) : '', r ? fecha(r[t.id].fin) : '', `"${t.responsable}"`, t.deps.join('|'), `"${t.riesgo}"`].join(','))].join('\n')
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([rows], { type: 'text/csv' })); a.download = 'cronograma.csv'; a.click() }
  const W = 560, k = total ? W / total : 1
  return <div className="pad" style={{ maxWidth: 1250 }}><h1>Plan de implementación</h1>
    <p>Inicio: <input type="date" value={ini} onChange={e => setIni(e.target.value)} /> · Duración total: <b>{total} días corridos</b> · {r ? `Término estimado ${fecha(total)}` : <b style={{ color: '#DC2626' }}>Dependencias circulares</b>} <button className="btn" onClick={csv}>Exportar CSV</button> <button className="btn" onClick={() => setDias({})}>Restablecer</button> <button className="btn noprint" onClick={() => window.print()}>Imprimir</button></p>
    <p className="note">Duraciones por reglas (supuestos: 10 cables/día para tendido, 16/día para terminación, cuadrilla de 2). Editables. Fechas en días corridos: no considera feriados ni disponibilidad real.</p>
    <table><thead><tr><th>Tarea</th><th>Días</th><th>Depende de</th><th>Responsable</th><th>Cronograma (en rojo: ruta crítica)</th><th>Riesgo</th></tr></thead><tbody>
      {ts.map(t => <tr key={t.id}><td>{t.hito ? '◆ ' : ''}{t.nombre}</td>
        <td>{t.hito ? 0 : <input type="number" min={1} value={t.dias} style={{ width: 54 }} onChange={e => setPlanDias(t.id, Math.max(1, +e.target.value || 1))} />}</td>
        <td>{t.deps.join(', ') || '—'}</td><td>{t.responsable}</td>
        <td>{r && <svg width={W} height={16}><rect x={r[t.id].ini * k} y={t.hito ? 2 : 3} width={Math.max(t.hito ? 10 : 3, t.dias * k)} height={t.hito ? 12 : 10} fill={crit.has(t.id) ? '#DC2626' : '#71717A'} rx={2} transform={t.hito ? `rotate(45 ${r[t.id].ini * k + 5} 8)` : ''} /></svg>}</td>
        <td className="note">{t.riesgo}</td></tr>)}</tbody></table>
    <h3>Metodología y justificación de la secuencia</h3><p>{METODOLOGIA}</p><p className="note">{JUSTIFICACION} Las duraciones son estimaciones editables; los responsables son roles, no personas asignadas.</p>
    <h3>Matriz de riesgos (P × I, escala 1-5)</h3>
    <table data-testid="matriz-riesgos"><thead><tr><th>Riesgo</th><th>Categoría</th><th>P</th><th>I</th><th>Nivel</th><th>Medida preventiva</th><th>Mitigación</th><th>Responsable</th></tr></thead><tbody>
      {riesgos.map((x, i) => { const n = nivelRiesgo(x), set = (c: Partial<typeof x>) => setRiesgos(riesgos.map((y, k) => (k === i ? { ...y, ...c } : y))); return <tr key={x.id}><td>{x.nombre}</td><td>{CAT_RIESGO[x.categoria]}</td>
        {(['p', 'i'] as const).map(k => <td key={k}><input type="number" min={1} max={5} aria-label={`${k === 'p' ? 'Probabilidad' : 'Impacto'} ${x.id}`} value={x[k]} style={{ width: 40 }} onChange={e => set({ [k]: Math.min(5, Math.max(1, Math.round(+e.target.value || 1))) })} /></td>)}
        <td data-testid={`nivel-${x.id}`} style={{ fontWeight: 700, color: n >= 15 ? '#B91C1C' : n >= 10 ? '#C2410C' : n >= 5 ? '#A16207' : '#15803D' }}>{n} · {etiquetaRiesgo(n)}</td><td className="note">{x.prevencion}</td><td className="note">{x.mitigacion}</td><td>{x.responsable}</td></tr> })}</tbody></table>
    <h4>Medidas de seguridad laboral</h4><ul>{MEDIDAS_SEGURIDAD.map(m => <li key={m}>{m}</li>)}</ul>
    <h3>Lista de aceptación y entrega</h3><ul>{['Certificación de cada enlace con instrumento (permanente ≤ 90 m, canal ≤ 100 m)', 'Etiquetado coincide con el inventario', 'Pruebas de conectividad por VLAN', 'Prueba de respaldo UPS', 'Planos as-built y configuraciones entregados'].map(x => <li key={x}>☐ {x}</li>)}</ul></div>
}
