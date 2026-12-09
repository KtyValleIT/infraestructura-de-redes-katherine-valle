import { useEffect, useRef, useState } from 'react'
import { useStore } from '../store'
import { useSim } from './useSim'
import type { Cable, Dispositivo } from '../engine/types'
import { vlans, poeDemandaSwitch, puertosUsados } from '../engine/calc'
import { modelo, CATALOGO } from '../engine/catalog'
import { esInfraRack, enlacesInfra } from '../engine/enlaces'
import { Pill } from './Paginas'
import { PanelPing, usePing } from './Ping'
const clp = (n: number) => '$' + Math.round(n).toLocaleString('es-CL')
const VC = ['#2563EB', '#0F766E', '#7C3AED', '#0891B2', '#52525B', '#A1A1AA']

export function Topologia() {
  const { p, select, sel, fallas, editarRed, ping: pg, setPing } = useStore(); const vs = vlans(p), pr = usePing(), hl = new Set(pr.activo ? pr.r!.saltos.map(s => s.cableId) : [])
  const infra = p.dispositivos.filter(esInfraRack), ups = enlacesInfra(p), sim = useSim(), { toggleOff } = useStore()
  const [exp, setExp] = useState<Record<string, boolean>>({}), [hv, setHv] = useState<string | null>(null), PER = 6
  useEffect(() => { // «Mostrar en la topología»: si el equipo seleccionado está en un grupo VLAN contraído, se expande
    const cs = p.cables.find(x => x.id === sel), d = p.dispositivos.find(x => x.id === (cs ? cs.origen : sel)); if (!d || d.vlan === undefined || d.rackId) return
    const c = cs ?? p.cables.find(x => x.origen === d.id && x.medio !== 'power'); if (c && c.medio !== 'power' && !exp[c.destino + '|' + d.vlan]) setExp(e => ({ ...e, [c.destino + '|' + d.vlan]: true })) }, [sel])
  const caja = useRef<HTMLDivElement>(null)
  useEffect(() => { if (!sel) return; const t = requestAnimationFrame(() => caja.current?.querySelector('[data-sel="1"]')?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'auto' })); return () => cancelAnimationFrame(t) }, [sel, exp]) // centra el elemento seleccionado (incluye el que acaba de expandirse)
  // Niveles: routers arriba y cada nivel siguiente = equipos a un enlace más de distancia (grafo de enlaces explícitos). Sin enlace: última fila.
  const nivel: Record<string, number> = {}, cola = infra.filter(d => modelo(d.modeloId).categoria === 'router').map(d => d.id); cola.forEach(i => (nivel[i] = 0))
  while (cola.length) { const v = cola.shift()!; for (const c of ups) { const w = c.origen === v ? c.destino : c.destino === v ? c.origen : null; if (w && nivel[w] === undefined) { nivel[w] = nivel[v] + 1; cola.push(w) } } }
  const maxN = Math.max(-1, ...Object.values(nivel)), filas: string[][] = Array.from({ length: maxN + 2 }, () => [])
  infra.forEach(d => filas[nivel[d.id] ?? maxN + 1].push(d.id))
  /** Equipos finales (con VLAN) conectados por cable de datos a cada switch, agrupados por VLAN. */
  const grupos = (id: string) => { const m = new Map<number, { d: Dispositivo; c: Cable }[]>()
    for (const c of p.cables) if (c.destino === id && c.medio !== 'power') { const d = p.dispositivos.find(x => x.id === c.origen); if (d && !esInfraRack(d) && d.vlan !== undefined) m.set(d.vlan, [...(m.get(d.vlan) ?? []), { d, c }]) }
    return [...m.entries()].sort((x, y) => x[0] - y[0]) }
  const abiertos = (id: string) => grupos(id).flatMap(([v, l]) => (exp[id + '|' + v] ? l.map(x => ({ ...x, v })) : []))
  const slotW = (id: string) => { const n = abiertos(id).length; return Math.max(200, grupos(id).length * 90 + 60, n ? Math.min(n, PER) * 100 + 20 : 0) }
  const extra = (id: string) => { const n = abiertos(id).length; return n ? Math.ceil(n / PER) * 38 + 16 : 0 }
  const pos: Record<string, { x: number; y: number }> = {}, anchoFila = filas.map(f => f.reduce((a, id) => a + slotW(id), 0)), ancho = Math.max(760, ...anchoFila.map(w => w + 40))
  let yy = 20; filas.forEach((f, r) => { if (!f.length) return; let x = (ancho - anchoFila[r]) / 2; f.forEach(id => { pos[id] = { x: x + (slotW(id) - 160) / 2, y: yy }; x += slotW(id) }); yy += 150 + Math.max(0, ...f.map(extra)) })
  const alto = yy + 10
  const elegir = (id: string) => { select(id); if (pg.pick) setPing({ [pg.pick]: id, pick: '', sent: null }) }
  const marca = (id: string) => (pg.o === id ? 'ORIGEN' : pg.d === id ? 'DESTINO' : '')
  const Poder = ({ id, x, y, r }: { id: string; x: number; y: number; r: number }) => <g onClick={e => { e.stopPropagation(); toggleOff(id) }} style={{ cursor: 'pointer' }}><title>{fallas.off.includes(id) ? 'Encender (falla simulada)' : 'Apagar (falla simulada)'}</title><circle cx={x} cy={y} r={r} fill={fallas.off.includes(id) ? '#DC2626' : '#fff'} stroke="#292D32" strokeWidth={1} /><text x={x} y={y + r * 0.4} textAnchor="middle" fontSize={r * 1.3} fill={fallas.off.includes(id) ? '#fff' : '#292D32'} pointerEvents="none">⏻</text></g>
  return <div className="pad" style={{ maxWidth: 1200 }}><h1>Topología lógica</h1><PanelPing />
    <p className="note">Haz clic en cualquier parte de un equipo o enlace para seleccionarlo y abrir el inspector; pulsa un bloque de VLAN (▸) para ver sus equipos finales conectados. ⏻ apaga o enciende un equipo (falla simulada).</p>
    <div ref={caja} style={{ overflowX: 'auto' }}><svg width={ancho} height={alto} style={{ background: '#FFFFFF', borderRadius: 8, display: 'block' }}>
      {ups.map(c => { const a = pos[c.origen], z = pos[c.destino]; if (!a || !z) return null; const cut = fallas.cut.includes(c.id), s = sel === c.id, h = hv === c.id, on = hl.has(c.id)
        return <g key={c.id} data-sel={s ? '1' : undefined} onClick={() => select(c.id)} onPointerEnter={() => setHv(c.id)} onPointerLeave={() => setHv(null)} style={{ cursor: 'pointer' }}>
          {s && <line x1={a.x + 80} y1={a.y} x2={z.x + 80} y2={z.y + 44} stroke="#EA580C" strokeOpacity={0.3} strokeWidth={12} pointerEvents="none" />}
          <line x1={a.x + 80} y1={a.y} x2={z.x + 80} y2={z.y + 44} stroke="transparent" strokeWidth={16} />
          <line x1={a.x + 80} y1={a.y} x2={z.x + 80} y2={z.y + 44} stroke={cut ? '#DC2626' : on ? '#2563EB' : '#EA580C'} strokeWidth={s || on || h ? 4 : 2} strokeDasharray={cut ? '6 4' : undefined} pointerEvents="none" />
          <text x={(a.x + z.x) / 2 + 84} y={(a.y + z.y + 44) / 2} fontSize={10} fill="#71717A" pointerEvents="none">{c.medio} · p{c.pOrigen ?? '?'}→p{c.pDestino ?? '?'}{cut ? ' · desconectado' : ''}</text></g> })}
      {infra.map(d => { const m = modelo(d.modeloId), q = pos[d.id], sw = m.categoria === 'switch', fin = !(d.id in nivel), gs = sw ? grupos(d.id) : [], ab = abiertos(d.id), c0 = Math.min(ab.length, PER), gx = q.x + 80 - (c0 * 100) / 2
        const col = (v: number) => VC[gs.findIndex(g => g[0] === v) % 6]
        return <g key={d.id}>
          {ab.map(({ d: e, c }, i) => { const ex = gx + (i % PER) * 100 + 4, ey = q.y + 124 + Math.floor(i / PER) * 38, cut = fallas.cut.includes(c.id)
            return <g key={'l' + c.id} data-sel={sel === c.id ? '1' : undefined} onClick={() => select(c.id)} onPointerEnter={() => setHv(c.id)} onPointerLeave={() => setHv(null)} style={{ cursor: 'pointer' }}>
              <line x1={ex + 46} y1={ey} x2={q.x + 80} y2={q.y + 44} stroke="transparent" strokeWidth={10} /><line x1={ex + 46} y1={ey} x2={q.x + 80} y2={q.y + 44} stroke={cut ? '#DC2626' : hv === c.id || sel === c.id ? '#2563EB' : '#B5714B'} strokeWidth={hv === c.id || sel === c.id ? 2.5 : 1} strokeDasharray={cut ? '5 3' : undefined} opacity={0.8} pointerEvents="none" /></g> })}
          <g data-sel={sel === d.id ? '1' : undefined} onClick={() => elegir(d.id)} onPointerEnter={() => setHv(d.id)} onPointerLeave={() => setHv(null)} style={{ cursor: 'pointer' }}>
            {sel === d.id && <rect x={q.x - 5} y={q.y - 5} width={170} height={54} rx={9} fill="#EA580C22" stroke="#EA580C" strokeWidth={3} pointerEvents="none" />}
            <rect x={q.x} y={q.y} width={160} height={44} rx={6} fill={m.categoria === 'switch' ? '#E5E7EB' : '#292D32'} stroke={marca(d.id) ? '#2563EB' : fin ? '#DC2626' : '#292D32'} strokeWidth={marca(d.id) || hv === d.id || sel === d.id ? 3 : 1} strokeDasharray={fin ? '5 3' : undefined} />
            <text x={q.x + 80} y={q.y + 19} textAnchor="middle" fontSize={12} fill={sw ? '#292D32' : '#F4F5F7'} pointerEvents="none">{d.id}{fin ? ' · sin enlace' : ''}{marca(d.id) ? ' · ' + marca(d.id) : ''}</text><text x={q.x + 80} y={q.y + 35} textAnchor="middle" fontSize={10} fill={sw ? '#292D32' : '#F4F5F7'} pointerEvents="none">{m.categoria === 'router' ? m.modelo : m.categoria === 'firewall' ? 'firewall' : `${puertosUsados(p, d.id)}/${m.puertos} puertos`}</text></g>
          <Poder id={d.id} x={q.x + 150} y={q.y + 10} r={7} />
          {gs.map(([v, l], k) => { const abierto = !!exp[d.id + '|' + v]; return <g key={v} onClick={() => setExp(x => ({ ...x, [d.id + '|' + v]: !abierto }))} style={{ cursor: 'pointer' }}><line x1={q.x + 80} y1={q.y + 44} x2={q.x - 40 + k * 90 + 40} y2={q.y + 75} stroke={VC[k % 6]} pointerEvents="none" /><rect x={q.x - 40 + k * 90} y={q.y + 75} width={80} height={36} rx={6} fill={VC[k % 6]} stroke={abierto ? '#292D32' : 'none'} strokeWidth={2} /><text x={q.x + k * 90} y={q.y + 91} textAnchor="middle" fontSize={10} fill="#fff" pointerEvents="none">{abierto ? '▾' : '▸'} VLAN {v}</text><text x={q.x + k * 90} y={q.y + 104} textAnchor="middle" fontSize={9} fill="#fff" pointerEvents="none">{l.length} equipo{l.length === 1 ? '' : 's'}</text></g> })}
          {ab.map(({ d: e, v }, i) => { const ex = gx + (i % PER) * 100 + 4, ey = q.y + 124 + Math.floor(i / PER) * 38, mal = sim.estado[e.id] && sim.estado[e.id] !== 'ok', mk = marca(e.id)
            return <g key={e.id} data-sel={sel === e.id ? '1' : undefined} onClick={() => elegir(e.id)} onPointerEnter={() => setHv(e.id)} onPointerLeave={() => setHv(null)} style={{ cursor: 'pointer' }}>
              {sel === e.id && <rect x={ex - 4} y={ey - 4} width={100} height={38} rx={8} fill="#EA580C33" stroke="#EA580C" strokeWidth={3} pointerEvents="none" />}
              <rect x={ex} y={ey} width={92} height={30} rx={5} fill={col(v)} stroke={mk ? '#2563EB' : mal ? '#DC2626' : '#292D32'} strokeWidth={mk || hv === e.id || sel === e.id ? 3 : mal ? 2 : 0.6} strokeDasharray={mal && !mk ? '4 3' : undefined} />
              <text x={ex + 46} y={ey + 13} textAnchor="middle" fontSize={10} fill="#fff" pointerEvents="none">{e.id}{mk ? ' · ' + mk[0] : ''}</text><text x={ex + 46} y={ey + 25} textAnchor="middle" fontSize={8} fill="#fff" pointerEvents="none">{e.ip ?? 'sin IP'}{mal ? ' ✕' : ''}</text>
              <Poder id={e.id} x={ex + 86} y={ey + 6} r={6} /></g> })}
        </g> })}
    </svg></div>
    <h3>VLAN y direccionamiento IPv4</h3>
    <table><thead><tr><th>VLAN</th><th>Subred (editable)</th><th>Gateway</th><th>Hosts</th><th>Requeridos (+crecimiento)</th><th>Capacidad</th><th>Estado</th></tr></thead><tbody>
      {vs.map(v => <tr key={v.vlan}><td>{v.vlan}</td><td>{v.red}/<input type="number" min={1} max={32} defaultValue={v.prefijo} key={v.vlan + '|' + v.prefijo} style={{ width: 48 }} onBlur={e => +e.target.value !== v.prefijo && editarRed(v.vlan, { prefijo: +e.target.value })} /></td><td><input defaultValue={v.gateway} key={v.vlan + '|' + v.gateway} style={{ width: 110 }} onBlur={e => e.target.value.trim() !== v.gateway && editarRed(v.vlan, { gateway: e.target.value })} /></td><td>{v.hosts}</td><td>{v.requeridos}</td><td>{v.capacidad}</td><td><Pill e={v.ok ? 'cumple' : 'no_cumple'} /></td></tr>)}</tbody></table>
    <p className="note">Topología derivada del inventario y de los enlaces explícitos entre equipos de infraestructura (haz clic en un enlace para consultarlo, cortarlo o eliminarlo). VLAN 10 usuarios, 20 WiFi/invitados, 30 cámaras: asignación de demostración. Modelo por grafos; no emula protocolos.</p></div>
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
      {filas.map(f => <tr key={f.m.id} style={f.m.id === rec?.m.id ? { background: '#DCFCE7' } : undefined}>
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
