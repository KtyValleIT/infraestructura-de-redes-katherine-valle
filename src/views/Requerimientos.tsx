import { useMemo, useState } from 'react'
import { useStore } from '../store'
import { parseReq, analizar, type Req } from '../engine/requerimientos'
import { generar, type Perfil } from '../engine/generar'
import { presupuesto, cargaUPS, kwhMes, metricasRack } from '../engine/calc'
import { validar, resumen } from '../engine/validate'
import { modelo } from '../engine/catalog'
const clp = (n: number) => '$' + Math.round(n).toLocaleString('es-CL')
const CAMPOS: [keyof Req, string][] = [['usuarios', 'Usuarios'], ['pcs', 'Computadores'], ['camaras', 'Cámaras IP'], ['aps', 'Access points'], ['impresoras', 'Impresoras'], ['telefonos', 'Teléfonos IP'], ['pisos', 'Pisos'], ['presupuestoCLP', 'Presupuesto CLP (con IVA)']]
const PERFILES: [Perfil, string][] = [['economico', 'Económico'], ['equilibrado', 'Equilibrado'], ['empresarial', 'Empresarial']]

export default function Requerimientos() {
  const { usarProyecto, setVista, p } = useStore()
  const [texto, setTexto] = useState(p.textoOriginal ?? ''), [req, setReq] = useState<Req | null>(null), [aprobado, setAprobado] = useState(false)
  const an = req ? analizar(req) : null
  const escenarios = useMemo(() => (req && aprobado && !an?.bloqueante ? PERFILES.map(([k, t]) => { const pr = generar(req, k, texto); const hs = resumen(validar(pr)), b = presupuesto(pr), u = cargaUPS(pr), m = metricasRack(pr, pr.racks[0])
    return { k, t, pr, b, u, m, hs, sw: pr.dispositivos.filter(d => d.modeloId && modelo(d.modeloId).categoria === 'switch').length, ups: pr.upsId ? modelo(pr.upsId).modelo : '—' } }) : []), [req, aprobado, texto])
  const cargarTxt = async (f?: File) => { if (f) { setTexto(await f.text()); setReq(null); setAprobado(false) } }
  const set = (k: keyof Req, v: string) => req && (setReq({ ...req, [k]: v === '' ? null : +v }), setAprobado(false))
  return <div className="pad" style={{ maxWidth: 1250 }}><h1>Requerimientos del cliente</h1>
    <p>Describe la necesidad en texto libre. La extracción usa reglas y palabras clave (sin IA): tú revisas y corriges antes de generar.</p>
    <textarea value={texto} onChange={e => { setTexto(e.target.value); setReq(null); setAprobado(false) }} rows={5} style={{ width: '100%', font: 'inherit', padding: 10, borderRadius: 8, border: '1px solid #A39E94' }}
      placeholder="Ej.: Empresa de dos pisos, 60 trabajadores, 45 computadores, ocho cámaras IP, seis access points, red de invitados, telefonía IP, respaldo energético y crecimiento del 30 %" />
    <p><button className="btn p" onClick={() => { setReq(parseReq(texto)); setAprobado(false) }} disabled={!texto.trim()}>Extraer requerimientos</button>{' '}
      <label className="btn">Cargar .txt<input type="file" accept=".txt,text/plain" hidden onChange={e => cargarTxt(e.target.files?.[0])} /></label>
      <span className="note"> PDF e imágenes de planos: no soportados todavía (requieren OCR o un servicio externo).</span></p>
    {req && an && <>
      <h3>Datos interpretados (editables)</h3>
      <table><thead><tr><th>Campo</th><th>Valor</th><th>Origen</th></tr></thead><tbody>
        {CAMPOS.map(([k, t]) => <tr key={k}><td>{t}</td><td><input type="number" value={(req[k] as number | null) ?? ''} onChange={e => set(k, e.target.value)} style={{ width: 130 }} /></td>
          <td className="note">{req.fuentes[k === 'presupuestoCLP' ? 'presupuesto' : k] ? `texto: “${req.fuentes[k === 'presupuestoCLP' ? 'presupuesto' : k]}”` : 'no indicado'}</td></tr>)}
        <tr><td>Crecimiento %</td><td><input type="number" value={req.crecimiento === null ? '' : req.crecimiento * 100} onChange={e => { setReq({ ...req, crecimiento: e.target.value === '' ? null : +e.target.value / 100 }); setAprobado(false) }} style={{ width: 130 }} /></td><td className="note">{req.fuentes.crecimiento ? `texto: “${req.fuentes.crecimiento}”` : 'no indicado'}</td></tr>
        <tr><td>Invitados / UPS / Telefonía IP</td><td colSpan={2}>{req.invitados ? '✓ red de invitados' : '— sin invitados'} · {req.ups ? '✓ respaldo' : '— sin respaldo'} · {req.telefoniaIP ? '✓ telefonía IP' : '— sin telefonía'}</td></tr></tbody></table>
      {an.bloqueante && <div className="warn" style={{ margin: '10px 0' }}>No se puede generar: falta {an.faltantes[0]}.</div>}
      <h3>Información faltante y supuestos</h3><ul>{an.faltantes.map(f => <li key={f}>{f}</li>)}{an.advertencias.map(f => <li key={f} style={{ color: '#7a5200' }}>▲ {f}</li>)}</ul>
      <button className="btn p" disabled={an.bloqueante} onClick={() => setAprobado(true)}>Aprobar requerimientos y generar 3 escenarios</button></>}
    {escenarios.length > 0 && <><h3>Escenarios generados</h3>
      <table><thead><tr><th></th>{escenarios.map(e => <th key={e.k}>{e.t}</th>)}</tr></thead><tbody>
        {([['Inversión total (IVA incl.)', (e: any) => clp(e.b.total)], ['Switches', (e: any) => e.sw], ['Rack', (e: any) => `${e.m.uOcupadas + 2}/${e.pr.racks[0].uTotal} U`], ['UPS', (e: any) => e.ups], ['Carga', (e: any) => `${e.u.w.toFixed(0)} W · ${kwhMes(e.u.w).toFixed(0)} kWh/mes`], ['Críticos / no cumple / adv.', (e: any) => `${e.hs.criticos} / ${e.hs.no} / ${e.hs.adv}`], ['Dif. vs presupuesto', (e: any) => e.pr.presupuestoClienteCLP ? clp(e.b.diferencia) : 'pendiente']] as [string, (e: any) => any][]).map(([t, f]) => <tr key={t}><td><b>{t}</b></td>{escenarios.map(e => <td key={e.k}>{f(e)}</td>)}</tr>)}
        <tr><td></td>{escenarios.map(e => <td key={e.k}><button className="btn p" onClick={() => { usarProyecto(e.pr); setVista('resumen') }}>Usar este</button></td>)}</tr></tbody></table>
      <p className="note">Dimensionamiento por reglas deterministas (puertos con crecimiento, PoE con margen, UPS con factor de carga). Económico: margen PoE 10 %, UPS ≤90 % carga. Equilibrado: 20 %, ≤80 %. Empresarial: 50 %, ≤70 % y switches de mayor presupuesto PoE. Al elegir, el texto original queda guardado en el proyecto para trazabilidad. Supuestos: planta tipo 24×14 m, un solo rack en piso 1.</p></>}
  </div>
}
