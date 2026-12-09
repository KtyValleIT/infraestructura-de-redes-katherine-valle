import { useMemo, useRef, useState } from 'react'
import { useStore } from '../store'
import { parseReq, analizar, contarDetectados, ETIQUETAS, type Req, type TipoDetalle } from '../engine/requerimientos'
import { generar, noDimensionados, type Perfil } from '../engine/generar'
import { presupuesto, cargaUPS, kwhMes, metricasRack } from '../engine/calc'
import { validar, resumen } from '../engine/validate'
import { modelo } from '../engine/catalog'
import ZonaDocumento, { type EstadoDoc } from './ZonaDocumento'
const clp = (n: number) => '$' + Math.round(n).toLocaleString('es-CL')
const CAMPOS: [keyof Req, string][] = [['usuarios', 'Usuarios'], ['pcs', 'Computadores'], ['camaras', 'Cámaras IP'], ['aps', 'Access points'], ['impresoras', 'Impresoras'], ['telefonos', 'Teléfonos IP'], ['pisos', 'Pisos'], ['presupuestoCLP', 'Presupuesto CLP (con IVA)']]
// Datos que solo se muestran si el documento los menciona (no son necesarios para generar)
const EXTRAS: (keyof Req)[] = ['habitaciones', 'puntosRed', 'servidores', 'areaM2', 'largoM', 'anchoM', 'alturaM', 'autonomiaUpsMin', 'vlans']
const BANDERAS: ['invitados' | 'ups' | 'telefoniaIP', string][] = [['invitados', 'Red de invitados'], ['ups', 'Respaldo energético (UPS)'], ['telefoniaIP', 'Telefonía IP']]
const GRUPOS: [TipoDetalle, string][] = [['seguridad', 'Seguridad'], ['segmentacion', 'Segmentación y VLAN'], ['redundancia', 'Redundancia'], ['ups', 'Respaldo energético'], ['infraestructura', 'Infraestructura'], ['norma', 'Normas'], ['tecnico', 'Requisitos técnicos']]
const PERFILES: [Perfil, string][] = [['economico', 'Económico'], ['equilibrado', 'Equilibrado'], ['empresarial', 'Empresarial']]
const MAX_BYTES = 30 * 1048576
const pct = (f: number) => `${Math.round(f * 1000) / 10} %`
const fmtCand = (k: string, v: number) => k === 'crecimiento' ? pct(v) : k === 'presupuestoCLP' ? clp(v) : v.toLocaleString('es-CL')
async function decodificar(f: File): Promise<string> {
  const buf = await f.arrayBuffer()
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buf).replace(/^﻿/, '') } catch { return new TextDecoder('windows-1252').decode(buf) }
}

export default function Requerimientos() {
  const { usarProyecto, setVista, p } = useStore()
  const [texto, setTexto] = useState(p.textoOriginal ?? ''), [req, setReq] = useState<Req | null>(null), [aprobado, setAprobado] = useState(false)
  const [doc, setDoc] = useState<EstadoDoc | null>(null), turno = useRef(0)
  const an = req ? analizar(req) : null
  const escenarios = useMemo(() => (req && aprobado && !an?.bloqueante ? PERFILES.map(([k, t]) => { const pr = generar(req, k, texto)
    pr.supuestos = [...(pr.supuestos ?? []), ...noDimensionados(req).map(x => 'Declarado en el requerimiento, aún sin dimensionamiento automático: ' + x)]
    const hs = resumen(validar(pr)), b = presupuesto(pr), u = cargaUPS(pr), m = metricasRack(pr, pr.racks[0])
    return { k, t, pr, b, u, m, hs, sw: pr.dispositivos.filter(d => d.modeloId && modelo(d.modeloId).categoria === 'switch').length, ups: pr.upsId ? modelo(pr.upsId).modelo : '—' } }) : []), [req, aprobado, texto])

  const extraer = (t: string) => { setReq(parseReq(t)); setAprobado(false) }
  const cargarArchivo = async (f: File, extra: number) => {
    const mio = ++turno.current, ext = f.name.toLowerCase().split('.').pop() ?? ''
    const esPdf = ext === 'pdf' || f.type === 'application/pdf', esTxt = ['txt', 'text', 'md', 'csv'].includes(ext) || f.type.startsWith('text/')
    const base: EstadoDoc = { nombre: f.name, bytes: f.size, tipo: esPdf ? 'PDF' : 'TXT', fase: 'leyendo' }
    const nota = extra > 0 ? ` Se cargó solo el primero de ${extra + 1} archivos.` : ''
    const previo = texto.trim() ? ' Se conserva el texto anterior, que sigue editable.' : '' // un archivo fallido no borra el trabajo en curso
    const falla = (aviso: string) => { if (turno.current === mio) setDoc({ ...base, fase: 'error', aviso: aviso + previo }) }
    if (!esPdf && !esTxt) return falla('Formato no soportado: usa un archivo TXT o PDF.')
    if (f.size > MAX_BYTES) return falla('El archivo supera los 30 MB.')
    setDoc(base)
    try {
      if (esPdf) {
        const { leerPdfNavegador } = await import('../engine/pdfNavegador')
        const e = await leerPdfNavegador(f, (pg, total) => { if (turno.current === mio) setDoc(d => d && { ...d, paginas: total, progreso: pg }) })
        if (turno.current !== mio) return
        setDoc({ ...base, fase: e.estado === 'ok' ? 'listo' : e.estado, paginas: e.paginas, aviso: ((e.aviso ?? '') + (e.estado === 'sin_texto' ? previo : '') + nota).trim() || undefined })
        if (e.estado !== 'sin_texto') { setTexto(e.texto); extraer(e.texto) }
      } else {
        const t = await decodificar(f)
        if (turno.current !== mio) return
        setDoc({ ...base, fase: 'listo', aviso: nota.trim() || undefined }); setTexto(t); extraer(t)
      }
    } catch (e) { falla((e as Error).message || 'No se pudo leer el archivo.') }
  }
  /** Una edición manual cambia el dato y deja constancia de que ya no proviene del documento. */
  const editar = (r: Req, k: string, v: number | boolean | null) => {
    setReq({ ...r, [k]: v, evidencia: { ...r.evidencia, [k]: { fragmento: 'Valor ingresado o elegido por ti', nota: 'manual' } } }); setAprobado(false)
  }
  const set = (k: keyof Req, v: string) => req && editar(req, k, v === '' ? null : +v)
  const origen = (k: string) => {
    const ev = req?.evidencia?.[k]
    if (!ev) return req?.candidatos?.[k] ? <span className="note" style={{ color: '#991B1B' }}>el documento da valores distintos: elige uno</span> : <span className="note">no indicado</span>
    const manual = ev.nota === 'manual', literal = !manual && ev.nota !== 'suma'
    return <>{manual ? <span className="note">ajustado por ti</span> : <span className="frag">{literal ? `«${ev.fragmento}»` : ev.fragmento}</span>}
      {ev.pagina !== undefined && <span className="pg">p. {ev.pagina}</span>}{(ev.menciones ?? 1) > 1 && !manual && <span className="pg">{ev.menciones} menciones</span>}
      {ev.nota && !manual && ev.nota !== 'suma' && <div className="note">{ev.nota}</div>}</>
  }
  const opciones = (k: string) => {
    const cs = req?.candidatos?.[k]; if (!cs || (req as unknown as Record<string, unknown>)[k] != null) return null
    return <div style={{ marginTop: 4 }}>{[...new Map(cs.map(c => [c.valor, c])).values()].map(c => <button key={c.valor} className="opc" onClick={() => editar(req!, k, c.valor)}>Usar {fmtCand(k, c.valor)}{c.pagina ? ` · p. ${c.pagina}` : ''}</button>)}</div>
  }
  const filaNum = (k: keyof Req, t: string) => <tr key={k}><td>{t}</td><td><input type="number" value={(req![k] as number | null) ?? ''} onChange={e => set(k, e.target.value)} style={{ width: 130 }} />{opciones(k)}</td><td>{origen(k)}</td></tr>
  const detalles = req?.detalles ?? [], info = (req?.alertas ?? []).filter(a => a.nivel === 'info')
  return <div className="pad" style={{ maxWidth: 1250 }}><h1>Requerimientos del cliente</h1>
    <p>Describe la necesidad en texto libre o carga el documento del cliente (TXT o PDF). La extracción usa reglas y palabras clave, se ejecuta en tu navegador y no usa IA ni servicios externos: tú revisas y corriges antes de generar.</p>
    <ZonaDocumento doc={doc} detectados={req ? contarDetectados(req) : null} onArchivo={cargarArchivo} onQuitar={() => { turno.current++; setDoc(null) }} />
    <textarea value={texto} onChange={e => { setTexto(e.target.value); setReq(null); setAprobado(false) }} rows={doc ? 9 : 5} style={{ width: '100%', font: 'inherit', padding: 10, borderRadius: 8, border: '1px solid #71717A' }}
      placeholder="Ej.: Empresa de dos pisos, 60 trabajadores, 45 computadores, ocho cámaras IP, seis access points, red de invitados, telefonía IP, respaldo energético y crecimiento del 30 %" aria-label="Texto de los requerimientos (editable)" />
    <p><button className="btn p" onClick={() => extraer(texto)} disabled={!texto.trim()}>Extraer requerimientos</button>
      <span className="note"> El texto del documento queda aquí, editable; si lo cambias, vuelve a extraer. Los PDF escaneados (solo imagen) requerirían OCR, no incluido por ahora.</span></p>
    {req && an && <>
      <h3>Datos interpretados (editables)</h3>
      <table><thead><tr><th>Campo</th><th>Valor</th><th>Origen en el documento</th></tr></thead><tbody>
        {CAMPOS.map(([k, t]) => filaNum(k, t))}
        <tr><td>Crecimiento %</td><td><input type="number" value={req.crecimiento === null ? '' : Math.round(req.crecimiento * 1000) / 10} onChange={e => editar(req, 'crecimiento', e.target.value === '' ? null : +e.target.value / 100)} style={{ width: 130 }} />{opciones('crecimiento')}</td><td>{origen('crecimiento')}</td></tr>
        {EXTRAS.filter(k => req[k] != null || req.candidatos?.[k]).map(k => filaNum(k, ETIQUETAS[k as string]))}
        {BANDERAS.map(([k, t]) => <tr key={k}><td>{t}</td><td><label><input type="checkbox" checked={req[k]} onChange={e => editar(req, k, e.target.checked)} /> {req[k] ? 'Sí' : 'No'}</label></td><td>{origen(k)}</td></tr>)}</tbody></table>
      {an.bloqueante && <div className="warn" style={{ margin: '10px 0' }}>No se puede generar: falta {an.faltantes[0]}.</div>}
      {an.contradicciones.length > 0 && <><h3>Contradicciones en el documento</h3>{an.contradicciones.map(m => <div key={m} className="alerta mal">✕ {m}</div>)}</>}
      {an.ambiguos.length > 0 && <><h3>Datos ambiguos</h3>{an.ambiguos.map(m => <div key={m} className="alerta amb">▲ {m}</div>)}</>}
      <h3>Información faltante y supuestos</h3><ul>{an.faltantes.map(f => <li key={f}>{f}</li>)}{an.advertencias.map(f => <li key={f} style={{ color: '#854D0E' }}>▲ {f}</li>)}</ul>
      {(detalles.length > 0 || noDimensionados(req!).length > 0) && <><h3>Requerimientos cualitativos detectados</h3>
        <p className="note" style={{ marginTop: 0 }}>Se registran con su fragmento original, y se aplican al diseño cuando el generador puede dimensionarlos (firewall, redundancia de router); el resto queda como advertencia explícita en los supuestos. Pasa el cursor sobre cada uno para ver dónde aparece.</p>
        {GRUPOS.map(([tipo, t]) => { const ds = detalles.filter(d => d.tipo === tipo); return ds.length > 0 && <div className="grupo-d" key={tipo}><b>{t}</b><span className="cs">{ds.map(d => <span key={d.etiqueta} className="chip q" title={`«${d.fragmento}»${d.pagina ? ` · p. ${d.pagina}` : ''}`}>{d.etiqueta}{d.pagina !== undefined && <span className="pg">p. {d.pagina}</span>}</span>)}</span></div> })}
        {detalles.some(d => d.tipo === 'restriccion') && <div className="grupo-d"><b>Restricciones</b><ul className="rest">{detalles.filter(d => d.tipo === 'restriccion').map(d => <li key={d.etiqueta}>{d.etiqueta}{d.pagina !== undefined && <span className="pg">p. {d.pagina}</span>}</li>)}</ul></div>}</>}
      {info.length > 0 && <details style={{ marginTop: 12 }}><summary className="note" style={{ cursor: 'pointer' }}>Cómo se resolvieron menciones repetidas y totales ({info.length})</summary><ul className="note">{info.map(a => <li key={a.mensaje}>{a.mensaje}</li>)}</ul></details>}
      <p style={{ marginTop: 14 }}><button className="btn p" disabled={an.bloqueante} onClick={() => setAprobado(true)}>Aprobar requerimientos y generar 3 escenarios</button></p></>}
    {escenarios.length > 0 && <><h3>Escenarios generados</h3>
      <table><thead><tr><th></th>{escenarios.map(e => <th key={e.k}>{e.t}</th>)}</tr></thead><tbody>
        {([['Inversión total (IVA incl.)', (e: any) => clp(e.b.total)], ['Switches', (e: any) => e.sw], ['Rack', (e: any) => `${e.m.uOcupadas + 2}/${e.pr.racks[0].uTotal} U`], ['UPS', (e: any) => e.ups], ['Carga', (e: any) => `${e.u.w.toFixed(0)} W · ${kwhMes(e.u.w).toFixed(0)} kWh/mes`], ['Críticos / no cumple / adv.', (e: any) => `${e.hs.criticos} / ${e.hs.no} / ${e.hs.adv}`], ['Dif. vs presupuesto', (e: any) => e.pr.presupuestoClienteCLP ? clp(e.b.diferencia) : 'pendiente']] as [string, (e: any) => any][]).map(([t, f]) => <tr key={t}><td><b>{t}</b></td>{escenarios.map(e => <td key={e.k}>{f(e)}</td>)}</tr>)}
        <tr><td></td>{escenarios.map(e => <td key={e.k}><button className="btn p" onClick={() => { usarProyecto(e.pr); setVista('resumen') }}>Usar este</button></td>)}</tr></tbody></table>
      <p className="note">Dimensionamiento por reglas deterministas (puertos con crecimiento, PoE con margen, UPS con factor de carga). Económico: margen PoE 10 %, UPS ≤90 % carga. Equilibrado: 20 %, ≤80 %. Empresarial: 50 %, ≤70 % y switches de mayor presupuesto PoE. Al elegir, el texto original queda guardado en el proyecto para trazabilidad. Supuestos: planta tipo 24×14 m, un solo rack en piso 1.</p></>}
  </div>
}
