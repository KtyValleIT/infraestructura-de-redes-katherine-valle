import { useStore } from '../store'
import { vlans, poeDemandaSwitch, puertosUsados } from '../engine/calc'
import { modelo, CATALOGO } from '../engine/catalog'
import { Pill } from './Paginas'
const clp = (n: number) => '$' + Math.round(n).toLocaleString('es-CL')
const VC = ['#C46B49', '#849580', '#D5BD91', '#9A8CC4', '#6B7F8C', '#A39E94']

export function Topologia() {
  const { p, select } = useStore(); const vs = vlans(p)
  const sws = p.dispositivos.filter(d => d.modeloId && modelo(d.modeloId).categoria === 'switch')
  const rt = p.dispositivos.find(d => d.modeloId && modelo(d.modeloId).categoria === 'router')
  const sx = (i: number) => 140 + i * 300
  return <div className="pad" style={{ maxWidth: 1200 }}><h1>Topología lógica</h1>
    <svg width={760} height={330} style={{ background: '#FAF9F6', borderRadius: 8 }}>
      {rt && <g><rect x={290} y={20} width={160} height={44} rx={6} fill="#252923" /><text x={370} y={47} fill="#F5F2EB" textAnchor="middle" fontSize={12}>{rt.id} · {modelo(rt.modeloId).modelo}</text></g>}
      {sws.map((s, i) => { const vl = [...new Set(p.cables.filter(c => c.destino === s.id).map(c => p.dispositivos.find(d => d.id === c.origen)?.vlan).filter(v => v !== undefined))] as number[]
        return <g key={s.id}>
          <line x1={370} y1={64} x2={sx(i) + 80} y2={130} stroke="#C46B49" strokeWidth={2} /><text x={(370 + sx(i) + 80) / 2} y={96} fontSize={10} fill="#6b665c">trunk</text>
          <rect x={sx(i)} y={130} width={160} height={44} rx={6} fill="#E6D7C8" stroke="#252923" onClick={() => select(s.id)} style={{ cursor: 'pointer' }} />
          <text x={sx(i) + 80} y={150} textAnchor="middle" fontSize={12}>{s.id}</text><text x={sx(i) + 80} y={166} textAnchor="middle" fontSize={10}>{puertosUsados(p, s.id)}/{modelo(s.modeloId).puertos} puertos</text>
          {vl.map((v, k) => <g key={v}><line x1={sx(i) + 80} y1={174} x2={sx(i) - 40 + k * 90} y2={240} stroke={VC[k % 6]} /><rect x={sx(i) - 80 + k * 90} y={240} width={80} height={40} rx={6} fill={VC[k % 6]} /><text x={sx(i) - 40 + k * 90} y={264} textAnchor="middle" fontSize={11} fill="#fff">VLAN {v} · access</text></g>)}
        </g> })}
    </svg>
    <h3>VLAN y direccionamiento IPv4</h3>
    <table><thead><tr><th>VLAN</th><th>Subred</th><th>Hosts</th><th>Requeridos (+crecimiento)</th><th>Capacidad</th><th>Estado</th></tr></thead><tbody>
      {vs.map(v => <tr key={v.vlan}><td>{v.vlan}</td><td>{v.subred}</td><td>{v.hosts}</td><td>{v.requeridos}</td><td>{v.capacidad}</td><td><Pill e={v.ok ? 'cumple' : 'no_cumple'} /></td></tr>)}</tbody></table>
    <p className="note">Topología derivada del inventario (VLAN 10 usuarios, 20 WiFi/invitados, 30 cámaras: asignación de demostración). Modelo lógico por grafos; no emula protocolos.</p></div>
}

export function Comparador() {
  const { p, cambiarModelo, setVista } = useStore()
  const sw1 = p.dispositivos.find(d => d.id === 'P01-SW01')!
  const dem = poeDemandaSwitch(p, sw1.id), usados = puertosUsados(p, sw1.id)
  const need = Math.ceil(usados * (1 + p.crecimiento))
  const filas = CATALOGO.filter(m => m.categoria === 'switch').map(m => {
    const poeOk = m.poeBudgetW >= dem * 1.2, portOk = m.puertos >= need
    return { m, poeOk, portOk, ok: poeOk && portOk, sobre: m.puertos >= need * 2 || m.poeBudgetW > dem * 4 }
  })
  const rec = filas.filter(f => f.ok && !f.sobre).sort((a, b) => a.m.precioCLPNeto - b.m.precioCLPNeto)[0] ?? filas.filter(f => f.ok).sort((a, b) => a.m.precioCLPNeto - b.m.precioCLPNeto)[0]
  return <div className="pad" style={{ maxWidth: 1200 }}><h1>Comparador de switches</h1>
    <p>Requisito para <b>{sw1.id}</b>: ≥ {need} puertos ({usados} usados + {(p.crecimiento * 100).toFixed(0)} % crecimiento) y PoE ≥ {(dem * 1.2).toFixed(0)} W (demanda {dem} W + 20 % margen, criterio de diseño).</p>
    <table><thead><tr><th>Modelo</th><th>Puertos</th><th>PoE</th><th>Consumo</th><th>Precio neto*</th><th>Evaluación</th><th></th></tr></thead><tbody>
      {filas.map(f => <tr key={f.m.id} style={f.m.id === rec?.m.id ? { background: '#dfe8dc' } : undefined}>
        <td>{f.m.fabricante} {f.m.modelo}</td><td>{f.m.puertos}</td><td>{f.m.poeBudgetW} W</td><td>{f.m.consumoW} W</td><td>{clp(f.m.precioCLPNeto)}</td>
        <td>{!f.portOk && 'Puertos insuficientes. '}{!f.poeOk && 'PoE insuficiente. '}{f.ok && (f.sobre ? 'Cumple, sobredimensionado. ' : 'Cumple. ')}{f.m.id === rec?.m.id && <b>Recomendado: menor costo que cumple sin sobredimensionar.</b>}</td>
        <td><button className="btn" onClick={() => { cambiarModelo(sw1.id, f.m.id); setVista('auditoria') }}>Usar</button></td></tr>)}</tbody></table>
    <p className="note">*Precios estimados (no cotización). Reglas de puntuación deterministas: puertos, PoE con margen, costo, sobredimensionamiento. Al usar un modelo se recalculan rack, UPS, presupuesto y auditoría.</p></div>
}

export const PASOS: { t: string; d: string; vista: any; nivel?: number; capas?: Record<string, boolean>; ex?: number }[] = [
  { t: 'Requerimientos', d: 'Oficina de 2 pisos, 30 % de crecimiento, respaldo energético.', vista: 'resumen' },
  { t: 'Edificio 3D', d: 'Maqueta paramétrica de dos niveles.', vista: '3d', nivel: 1, ex: 0 },
  { t: 'Vista explosionada', d: 'Pisos separados: enlaces troncales entre niveles.', vista: '3d', nivel: 1, ex: 0.8 },
  { t: 'Cobertura WiFi', d: 'Esferas estimadas de cobertura (no alcance garantizado).', vista: '3d', nivel: 2, capas: { wifi: true, cables: false }, ex: 0 },
  { t: 'Cableado', d: 'Recorridos físicos; rojo = incumple límite.', vista: '3d', nivel: 2, capas: { cables: true, wifi: false } },
  { t: 'Sala de telecomunicaciones y rack', d: 'Acercamiento a RACK-01.', vista: '3d', nivel: 4 },
  { t: 'Puertos y LED', d: 'Puertos seleccionables, LED según estado simulado.', vista: '3d', nivel: 5 },
  { t: 'Topología lógica', d: 'VLAN, subredes y troncales.', vista: 'topologia' },
  { t: 'Comparación de equipos', d: 'Recomendación justificada por reglas.', vista: 'comparador' },
  { t: 'Validación normativa', d: 'Reglas activas con valor calculado vs límite.', vista: 'auditoria' },
  { t: 'Presupuesto', d: 'CLP neto + IVA 19 %, precios estimados.', vista: 'presupuesto' },
]
