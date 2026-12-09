import { useEffect, useMemo } from 'react'
import { useStore } from '../store'
import { requiereWifi, ENTREPISO_DEF, type Material, apsDe, BANDAS, consulta, estadoAP, FRECUENCIA_ETQ, MATERIALES, MATERIAL_ETQ, mapaWifi, NIVEL_ETQ, paramsDe, type Nivel } from '../engine/wifi'
import { cssNivel } from './mapaWifi'

export function LeyendaWifi({ compacta }: { compacta?: boolean }) {
  const p = useStore(s => s.p), u = paramsDe(p).umbrales
  const f: [Nivel, string][] = [['fuerte', `≥ ${u.fuerte} dBm`], ['aceptable', `${u.fuerte} a ${u.aceptable} dBm`], ['debil', `${u.aceptable} a ${u.debil} dBm`], ['sin', `< ${u.debil} dBm`]]
  return <div className="note" style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>{!compacta && <b>Intensidad estimada:</b>}
    {f.map(([n, r]) => <span key={n} style={{ whiteSpace: 'nowrap' }}><span style={{ display: 'inline-block', width: 12, height: 12, background: cssNivel(n), borderRadius: 3, verticalAlign: -2, marginRight: 4 }} />{NIVEL_ETQ[n]} ({r})</span>)}</div>
}
const Num = ({ v, w = 56, on, step = 1 }: { v: number; w?: number; on: (n: number) => void; step?: number }) => <input type="number" step={step} defaultValue={v} key={v} style={{ width: w }} onBlur={e => e.target.value !== '' && +e.target.value !== v && on(+e.target.value)} />

export function PanelWifi() {
  const { p, fallas, piso, wifiUI, setWifiUI, editarWifi } = useStore(), prm = paramsDe(p), b = wifiUI.banda
  const m = useMemo(() => mapaWifi(p, fallas, piso, b), [p, fallas, piso, b]), aps = apsDe(p)
  useEffect(() => { if (!wifiUI.consulta) return; const k = (e: KeyboardEvent) => e.key === 'Escape' && setWifiUI({ consulta: false }); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [wifiUI.consulta, setWifiUI])
  const pt = wifiUI.punto && wifiUI.punto.piso === piso ? consulta(p, fallas, piso, b, wifiUI.punto.x, wifiUI.punto.z) : null
  return <div style={{ border: '1px solid #D4D4D8', borderRadius: 8, padding: 10, margin: '8px 0', background: '#fff', fontSize: 12.5 }}>
    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}><b>Cobertura WiFi estimada · piso {piso}</b>
      {BANDAS.map(x => <button key={x} className={'btn' + (b === x ? ' p' : '')} disabled={x === '5' && !prm.soporta5} onClick={() => setWifiUI({ banda: x, consulta: false })}>{FRECUENCIA_ETQ[x]}</button>)}
      <span title="Superficie con señal aceptable o mejor en el piso evaluado y la banda elegida"><b>{m.aceptable.toFixed(0)} %</b> cobertura aceptable{m.aceptable < prm.objetivoPct && aps.length > 0 ? <span style={{ color: '#854D0E' }}> (objetivo {prm.objetivoPct} %)</span> : null}</span>
      <button className={'btn' + (wifiUI.consulta ? ' p' : '')} onClick={() => setWifiUI({ consulta: !wifiUI.consulta })}>{wifiUI.consulta ? 'Haz clic en el plano… (Esc cancela)' : 'Consultar punto'}</button>
      <button className="btn" aria-expanded={!wifiUI.plegado} title={wifiUI.plegado ? 'Mostrar estadísticas, leyenda y parámetros' : 'Ocultar el detalle (la cobertura sigue activa)'} onClick={() => setWifiUI({ plegado: !wifiUI.plegado })} style={{ marginLeft: 'auto' }}>{wifiUI.plegado ? 'Ver detalle ▾' : 'Plegar ▴'}</button></div>
    {!wifiUI.plegado && <>
    <LeyendaWifi />
    <div className="note"><b>{m.aceptable.toFixed(0)} %</b> de la superficie con señal aceptable o mejor · fuerte {m.pct.fuerte.toFixed(0)} % · débil <b>{m.pct.debil.toFixed(0)} %</b> · sin cobertura útil <b>{m.pct.sin.toFixed(0)} %</b> · superposición entre AP {m.solape.toFixed(0)} % · AP emitiendo {m.aps.length}/{aps.length}{m.nota ? ` · ${m.nota}` : ''}
      {m.aceptable < prm.objetivoPct && aps.length > 0 && <span style={{ color: '#854D0E' }}> · bajo el objetivo de {prm.objetivoPct} %</span>}</div>
    {aps.length > 0 && <div className="note">{aps.map(a => { const e = estadoAP(p, fallas, a); return <span key={a.id} style={{ marginRight: 12, whiteSpace: 'nowrap' }}><b>{a.id}</b>{a.piso !== piso ? ` (piso ${a.piso})` : ''}: señal {e.emite ? 'sí' : 'no'} · {e.alimentacion} · red {e.red ? 'sí' : 'no'}</span> })}</div>}
    </>}
    {wifiUI.consulta && !pt && <div className="note">Modo consulta: haz clic en un punto del plano para ver la intensidad estimada.</div>}
    {pt && <div className="note"><b>Punto ({wifiUI.punto!.x.toFixed(1)}; {wifiUI.punto!.z.toFixed(1)}) m:</b> {pt.mejor ? <>{pt.mejor.dbm.toFixed(0)} dBm ({NIVEL_ETQ[pt.nivel]}) desde {pt.mejor.id}{pt.mejor.piso !== piso ? ` (piso ${pt.mejor.piso}, ${pt.mejor.entrepisos} entrepiso(s))` : ''}, a {pt.mejor.dist.toFixed(1)} m, {pt.mejor.cruces} muro(s)/abertura(s) cruzados (−{pt.mejor.db.toFixed(0)} dB){pt.aps.length > 1 ? ` · otros AP: ${pt.aps.slice(1).map(q => `${q.id} ${q.dbm.toFixed(0)} dBm`).join(', ')}` : ''}</> : 'sin AP emitiendo en este piso: sin cobertura útil'}</div>}
    {!wifiUI.plegado && <><details><summary className="note" style={{ cursor: 'pointer' }}>Parámetros del modelo (estimaciones editables)</summary>
      <div className="note">Modelo log-distancia: RSSI = Tx − [PL(1 m) + 10·n·log10(d)] − Σ atenuación de muros. Todos los valores son <b>asumidos</b> (no provienen de la ficha de ningún fabricante). PL(1 m) es la pérdida en espacio libre ({FRECUENCIA_ETQ['2.4']}: 40,2 dB; {FRECUENCIA_ETQ['5']}: 47,2 dB).</div>
      <div className="note" style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
        <label>Tx 2,4 GHz (dBm) <Num v={prm.txDbm['2.4']} on={v => editarWifi({ txDbm: { '2.4': v } })} /></label><label>Tx 5 GHz (dBm) <Num v={prm.txDbm['5']} on={v => editarWifi({ txDbm: { '5': v } })} /></label>
        <label>Entrepiso (losa) <select value={prm.entrepiso.material} onChange={e => editarWifi({ entrepiso: { material: e.target.value as Material, db: ENTREPISO_DEF[e.target.value as Material] } })}>{MATERIALES.map(m => <option key={m} value={m}>{MATERIAL_ETQ[m]}</option>)}</select></label>
        <label>Entrepiso 2,4 GHz (dB) <Num v={prm.entrepiso.db['2.4']} on={v => editarWifi({ entrepiso: { db: { '2.4': v } } })} /></label><label>Entrepiso 5 GHz (dB) <Num v={prm.entrepiso.db['5']} on={v => editarWifi({ entrepiso: { db: { '5': v } } })} /></label>
        <label><input type="checkbox" checked={requiereWifi(p, piso)} onChange={e => editarWifi({ requiere: { [String(piso)]: e.target.checked } })} /> El piso {piso} requiere cobertura WiFi</label>
        <label>Exponente n <Num v={prm.exponente} step={0.1} on={v => editarWifi({ exponente: v })} /></label>
        <label>Fuerte ≥ <Num v={prm.umbrales.fuerte} on={v => editarWifi({ umbrales: { fuerte: v } })} /></label><label>Aceptable ≥ <Num v={prm.umbrales.aceptable} on={v => editarWifi({ umbrales: { aceptable: v } })} /></label><label>Débil ≥ <Num v={prm.umbrales.debil} on={v => editarWifi({ umbrales: { debil: v } })} /> dBm</label>
        <label>Objetivo de cobertura aceptable (%) <Num v={prm.objetivoPct} on={v => editarWifi({ objetivoPct: v })} /></label>
        <label><input type="checkbox" checked={prm.soporta5} onChange={e => editarWifi({ soporta5: e.target.checked })} /> El AP soporta 5 GHz (asumido; el catálogo no declara bandas)</label></div>
      <table style={{ marginTop: 6 }}><thead><tr><th>Material (atenuación por cruce, dB)</th><th>2,4 GHz</th><th>5 GHz</th></tr></thead><tbody>
        {MATERIALES.map(k => <tr key={k}><td>{MATERIAL_ETQ[k]}</td>{BANDAS.map(x => <td key={x}><Num v={prm.atenuacion[k][x]} on={v => editarWifi({ atenuacion: { [k]: { [x]: v } } })} /></td>)}</tr>)}</tbody></table>
      <div className="note">Puertas = madera; ventanas = vidrio. La asignación de material de cada muro está en el inspector del muro (haz clic en él).</div></details>
    <div className="note" style={{ color: '#854D0E' }}>Estimación simplificada en línea recta, sin reflexiones ni interferencias reales. No es una certificación normativa ni sustituye un estudio de radiofrecuencia profesional.</div></>}</div>
}
