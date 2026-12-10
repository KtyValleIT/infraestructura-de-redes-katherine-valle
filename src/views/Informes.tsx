import { Marca } from './Marca'
import { useState, type ReactNode } from 'react'
import { useStore } from '../store'
import { validar, resumen } from '../engine/validate'
import { presupuesto, metricasRack, cargaUPS, kwhMes, costoEnergiaMes, largoPermanente, largoCanal, vlans, BTU_POR_W } from '../engine/calc'
import { modelo } from '../engine/catalog'
import { serializar } from '../engine/persist'
import Plano2D from './Plano2D'
import { Pill } from './Paginas'
import { riesgosDe, nivelRiesgo, etiquetaRiesgo, CAT_RIESGO, MEDIDAS_SEGURIDAD } from '../engine/riesgos'
import { nombreDe } from "./nombres"
const clp = (n: number) => '$' + Math.round(n).toLocaleString('es-CL')
type Sec = 'riesgos' | 'req' | 'tres' | 'plano' | 'equipos' | 'cableado' | 'energia' | 'red' | 'presupuesto' | 'validacion' | 'supuestos'
const NOMBRE: Record<Sec, string> = { riesgos: 'Riesgos y seguridad', req: 'Requerimientos y alcance', tres: 'Capturas del modelo 3D', plano: 'Plano 2D', equipos: 'Equipamiento y rack', cableado: 'Cableado', energia: 'Energía, UPS y térmica', red: 'Topología lógica y VLAN', presupuesto: 'Presupuesto', validacion: 'Validación normativa', supuestos: 'Supuestos y limitaciones' }
const PRESETS: Record<string, { t: string; s: Sec[]; tecnico: boolean }> = {
  ejecutivo: { t: 'Propuesta ejecutiva', s: ['req', 'tres', 'plano', 'presupuesto', 'supuestos'], tecnico: false },
  tecnico: { t: 'Memoria técnica', s: ['req', 'tres', 'plano', 'equipos', 'cableado', 'energia', 'red', 'validacion', 'supuestos'], tecnico: true },
  auditoria: { t: 'Informe de validación normativa', s: ['req', 'cableado', 'validacion', 'supuestos'], tecnico: true },
  cotizacion: { t: 'Cotización comercial', s: ['equipos', 'presupuesto', 'supuestos'], tecnico: false },
  integral: { t: 'Informe integral', s: ['req', 'tres', 'plano', 'equipos', 'cableado', 'energia', 'red', 'presupuesto', 'riesgos', 'validacion', 'supuestos'], tecnico: true },
}
const Pag = ({ n, titulo, children, proy, ver }: { n: string; titulo: string; children: ReactNode; proy: string; ver: string }) =>
  <section className="pagina"><div className="ph"><span>NEXORA · {proy}</span><span>v{ver}</span></div><h2>{n}. {titulo}</h2>{children}</section>

export default function Informes() {
  const { p, esc, importar, reiniciar, guardadoEn, capturas, borrarCaptura } = useStore()
  const tp = new URLSearchParams(location.search).get('informe') ?? 'ejecutivo'
  const [tipo, setTipo] = useState(PRESETS[tp] ? tp : 'ejecutivo'), [secs, setSecs] = useState<Sec[]>((PRESETS[tp] ?? PRESETS.ejecutivo).s)
  const [resp, setResp] = useState(''), [ver, setVer] = useState('1.0'), [msg, setMsg] = useState('')
  const hs = validar(p), r = resumen(hs), b = presupuesto(p), rack = p.racks[0], m = metricasRack(p, rack), u = cargaUPS(p)
  const fecha = new Date().toLocaleDateString('es-CL')
  const elegir = (k: string) => { setTipo(k); setSecs(PRESETS[k].s) }
  const pre = PRESETS[tipo], listadas = (Object.keys(NOMBRE) as Sec[]).filter(s => secs.includes(s))
  const imprimir = () => {
    try { const h = JSON.parse(localStorage.getItem('nexora.informes') ?? '[]'); h.push({ tipo: pre.t, version: ver, fecha: new Date().toISOString(), criticos: r.criticos }); localStorage.setItem('nexora.informes', JSON.stringify(h)) } catch { /* sin historial */ }
    window.print()
  }
  const exportar = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([serializar(p, esc)], { type: 'application/json' })); a.download = 'nexora-proyecto.json'; a.click() }
  const leer = async (f?: File) => { if (!f) return; setMsg(importar(await f.text()) ? 'Proyecto importado.' : 'Archivo inválido: no es un proyecto NEXORA.') }
  const body: Record<Sec, ReactNode> = {
    req: <><p>Cliente: <b>{p.cliente}</b>. Crecimiento solicitado: {p.crecimiento * 100} %. Presupuesto del cliente: {clp(p.presupuestoClienteCLP)} (con IVA). Respaldo energético: UPS en rack.</p>
      <p>{p.dispositivos.filter(d => !d.modeloId).length} dispositivos finales, {p.cables.length} enlaces, {p.racks.length} rack(s), {Math.max(...p.dispositivos.map(d => d.piso))} piso(s).</p>
      {p.textoOriginal && <><h4>Requerimiento original (trazabilidad)</h4><blockquote style={{ margin: 0, padding: '8px 14px', borderLeft: '3px solid #EA580C', background: '#FFFFFF', fontStyle: 'italic' }}>{p.textoOriginal}</blockquote></>}
      {p.supuestos && p.supuestos.length > 0 && <><h4>Supuestos adoptados al dimensionar</h4><ul>{p.supuestos.map(x => <li key={x}>{x}</li>)}</ul></>}
      {!p.textoOriginal && <p className="note">Proyecto de demostración: sin requerimiento original cargado. Usa «Requerimientos» para generar una propuesta con trazabilidad.</p>}</>,
    tres: capturas.length ? <>{capturas.map((c, k) => <figure key={k} style={{ margin: '0 0 12px' }}><img src={c} style={{ width: '100%', height: '95mm', objectFit: 'cover', borderRadius: 4, display: 'block' }} /><figcaption className="note">Vista 3D #{k + 1} · captura del modelo, no render fotográfico <button className="btn noprint" onClick={() => borrarCaptura(k)}>Quitar</button></figcaption></figure>)}</> : <p className="note">Sin capturas. En Entorno 3D usa «Capturar» para guardar vistas (se incluyen aquí).</p>,
    plano: <div style={{ transform: 'scale(.8)', transformOrigin: 'top left' }}><Plano2D fijo /></div>,
    equipos: <><table><thead><tr><th>Equipo</th><th>Modelo</th><th>U</th><th>Peso</th><th>Precio neto</th><th>Origen</th></tr></thead><tbody>
      {p.dispositivos.filter(d => d.modeloId).map(d => { const x = modelo(d.modeloId); return <tr key={d.id + d.uPos}><td>{d.id}</td><td>{x.fabricante} {x.modelo}</td><td>{x.u}</td><td>{x.pesoKg} kg</td><td>{clp(x.precioCLPNeto)}</td><td>{x.precioOrigen}</td></tr> })}</tbody></table>
      <p>{rack.id}: {m.uOcupadas}/{rack.uTotal} U ({(m.ocupacion * 100).toFixed(0)} %), {m.pesoKg.toFixed(1)}/{rack.maxKg} kg.</p></>,
    cableado: <><table><thead><tr><th>Cable</th><th>Medio</th><th>Permanente</th><th>Canal</th><th>Estado</th></tr></thead><tbody>
      {[...p.cables].sort((a, c) => largoCanal(c) - largoCanal(a)).slice(0, 14).map(c => { const bad = largoPermanente(c) > 90 || largoCanal(c) > 100
        return <tr key={c.id}><td>{c.id}</td><td>{c.medio}</td><td>{largoPermanente(c).toFixed(1)} m</td><td>{largoCanal(c).toFixed(1)} m</td><td><Pill e={bad ? 'no_cumple' : 'cumple'} /></td></tr> })}</tbody></table>
      <p className="note">Los 14 enlaces más largos. Límites convencionales de cobre: 90 m permanente / 100 m canal. Longitud = recorrido físico modelado + reserva.</p></>,
    energia: <><p>Carga {u.w.toFixed(0)} W / {u.va.toFixed(0)} VA (FP {u.fp} supuesto). PoE entregado ({m.poeW} W) contado una vez. Consumo {kwhMes(u.w).toFixed(0)} kWh/mes = {clp(costoEnergiaMes(p))}/mes a {p.tarifaCLPkWh} CLP/kWh.</p>
      <p>Disipación térmica en rack: {m.propioW} W × {BTU_POR_W} = {m.btuh.toFixed(0)} BTU/h. Estimación; no es estudio de climatización.</p></>,
    red: <table><thead><tr><th>VLAN</th><th>Subred</th><th>Gateway</th><th>Hosts</th><th>Requeridos</th><th>Capacidad</th></tr></thead><tbody>{vlans(p).map(v => <tr key={v.vlan}><td>{v.vlan}</td><td>{v.subred}</td><td>{v.gateway}</td><td>{v.hosts}</td><td>{v.requeridos}</td><td>{v.capacidad}</td></tr>)}</tbody></table>,
    presupuesto: <><table><thead><tr><th>Descripción</th><th>Cant.</th><th>P. unit.</th><th>Subtotal</th></tr></thead><tbody>{b.lineas.map((l, i) => <tr key={i}><td>{l.desc}</td><td>{l.cant} {l.unidad}</td><td>{clp(l.unit)}</td><td>{clp(l.sub)}</td></tr>)}</tbody></table>
      <p>Equipos {clp(b.equipos)} · Materiales {clp(b.materiales)} · Herramientas {clp(b.herramientas)} · Mano de obra {clp(b.manoObra)}{b.descuento ? ` · Descuento −${clp(b.descuento)}` : ''} · Contingencia {clp(b.contingencia)}</p><p>Neto {clp(b.neto)} · IVA 19 % {clp(b.iva)} · <b>Total {clp(b.total)}</b></p><p className="note">Precios referenciales hasta que se editen con proveedor, fuente y fecha; no son cotizaciones oficiales. Las cantidades «estimadas» son reglas o supuestos; las «calculadas» provienen de la geometría del modelo.</p></>,
    riesgos: <><table><thead><tr><th>Riesgo</th><th>Cat.</th><th>P</th><th>I</th><th>P×I</th><th>Prevención</th><th>Mitigación</th><th>Responsable</th></tr></thead><tbody>{riesgosDe(p).map(x => <tr key={x.id}><td>{x.nombre}</td><td>{CAT_RIESGO[x.categoria]}</td><td>{x.p}</td><td>{x.i}</td><td>{nivelRiesgo(x)} · {etiquetaRiesgo(nivelRiesgo(x))}</td><td>{x.prevencion}</td><td>{x.mitigacion}</td><td>{x.responsable}</td></tr>)}</tbody></table>
      <p><b>Seguridad laboral:</b> {MEDIDAS_SEGURIDAD.join('; ')}.</p></>,
    validacion: <><p>{r.total} criterios: {r.cumple} cumplen, {r.no} no cumplen, {r.adv} advertencias, {r.pend} pendientes.</p>
      {r.criticos > 0 && <p className="warn">Diseño con {r.criticos} incumplimiento(s) crítico(s): BORRADOR PARA REVISIÓN, no recomendado para implementar.</p>}
      <table><thead><tr><th>Código</th><th>Elemento</th><th>Calculado</th><th>Límite</th><th>Resultado</th>{pre.tecnico && <th>Acción correctiva</th>}</tr></thead><tbody>
        {hs.filter(h => h.estado !== 'cumple').map(h => <tr key={h.codigo}><td style={{ whiteSpace: 'nowrap' }}>{h.codigo}</td><td>{nombreDe(p, h.elemento)}</td><td>{h.calculado ?? '—'} {h.unidad}</td><td>{h.limite ?? '—'}</td><td><Pill e={h.estado} /></td>{pre.tecnico && <td>{h.recomendacion}</td>}</tr>)}</tbody></table></>,
    supuestos: <ul><li>Datos de demostración ficticios; catálogo referencial con precios estimados.</li><li>Cobertura WiFi y térmica: estimaciones simplificadas, no estudios profesionales.</li><li>Simulación lógica por grafos; no emula protocolos.</li><li>Numerales normativos pendientes de verificar contra la edición vigente.</li><li>Este documento no es una certificación ANSI/TIA, ISO, IEEE ni SEC.</li></ul>,
  }
  return <div><div className="pad noprint"><h1>Informes</h1>
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>{Object.entries(PRESETS).map(([k, v]) => <button key={k} className={'btn' + (tipo === k ? ' p' : '')} onClick={() => elegir(k)}>{v.t}</button>)}</div>
    <p>{(Object.keys(NOMBRE) as Sec[]).map(s => <label key={s} style={{ marginRight: 14 }}><input type="checkbox" checked={secs.includes(s)} onChange={() => setSecs(secs.includes(s) ? secs.filter(x => x !== s) : [...secs, s])} /> {NOMBRE[s]}</label>)}</p>
    <p>Responsable: <input value={resp} onChange={e => setResp(e.target.value)} placeholder="Nombre" /> Versión: <input value={ver} onChange={e => setVer(e.target.value)} style={{ width: 60 }} /></p>
    <button className="btn p" onClick={imprimir}>Descargar PDF (imprimir → Guardar como PDF)</button>{' '}
    <button className="btn" onClick={exportar}>Exportar proyecto JSON</button>{' '}
    <label className="btn">Importar JSON<input type="file" accept="application/json" hidden onChange={e => leer(e.target.files?.[0])} /></label>{' '}
    <button className="btn" onClick={() => confirm('¿Descartar cambios y volver a la demo?') && reiniciar()}>Reiniciar demo</button>
    <p className="note">{msg} {guardadoEn ? `Autoguardado: ${new Date(guardadoEn).toLocaleTimeString('es-CL')}` : 'Autoguardado local activo (localStorage).'} El PDF se genera con el diálogo de impresión del navegador (A4).</p></div>
    <div className="reporte">
      <section className="pagina portada"><Marca tono="oscuro" size={38} /><div className="barra" /><h1>{pre.t}</h1><h3>{p.nombre}</h3>
        <p>Cliente: {p.cliente}<br />Responsable: {resp || '—'}<br />Fecha: {fecha} · Versión {ver}</p>
        {r.criticos > 0 && <p className="warn">BORRADOR PARA REVISIÓN · {r.criticos} incumplimiento(s) crítico(s) pendiente(s)</p>}
        <p className="note">From requirements to reality. · DATOS DE DEMOSTRACIÓN</p></section>
      <section className="pagina"><h2>Índice</h2><ol>{listadas.map(s => <li key={s}>{NOMBRE[s]}</li>)}</ol></section>
      {listadas.map((s, i) => <Pag key={s} n={String(i + 1)} titulo={NOMBRE[s]} proy={p.nombre} ver={ver}>{body[s]}</Pag>)}
    </div></div>
}
