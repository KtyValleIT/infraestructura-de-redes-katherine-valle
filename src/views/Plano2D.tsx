import { useMemo } from 'react'
import { useStore } from '../store'
import { validar } from '../engine/validate'
import { modelo } from '../engine/catalog'
import { useSim } from './useSim'
import { COLOR } from './Scene3D'
const S = 28 // px por metro
export default function Plano2D() {
  const { p, piso, select, sel, capas, setPiso } = useStore()
  const bad = useMemo(() => new Set(validar(p).filter(h => h.estado === 'no_cumple').map(h => h.elemento)), [p])
  const sim = useSim()
  const devs = p.dispositivos.filter(d => d.piso === piso)
  return <div style={{ padding: 20 }}>
    <div className="float noprint">{Array.from({ length: Math.max(...p.dispositivos.map(d => d.piso), 1) }, (_, i) => i + 1).map(n => <button key={n} className={'btn' + (n === piso ? ' on' : '')} onClick={() => setPiso(n)}>Piso {n}</button>)}</div>
    <svg width={24 * S + 60} height={14 * S + 80} style={{ background: '#FAF9F6', marginTop: 56 }}>
      <g transform="translate(30,20)">
        <rect width={24 * S} height={14 * S} fill="none" stroke="#252923" strokeWidth={5} />
        <rect width={4.5 * S} height={4.5 * S} fill="#E6D7C8" stroke="#252923" strokeWidth={3} />
        <text x={8} y={20} fontSize={11} fill="#6b665c">Sala telecom.</text>
        {[[5, 3, 'Recepción'], [10, 6, 'Oficinas'], [18, 3, 'Reuniones']].map(([x, y, t]) => <text key={t as string} x={(x as number) * S} y={(y as number) * S} fontSize={11} fill="#A39E94">{t}</text>)}
        {capas.wifi && devs.filter(d => d.modeloId && modelo(d.modeloId).categoria === 'ap').map(d => [15, 10, 6].map((r, i) => <circle key={d.id + i} cx={d.x * S} cy={d.z * S} r={r * S * 0.55} fill="#849580" opacity={0.12} />))}
        {capas.cables && p.cables.filter(c => p.dispositivos.find(d => d.id === c.origen)!.piso === piso).map(c => {
          const pts = c.ruta.map(q => `${q[0] * S},${q[2] * S}`).join(' ')
          return <polyline key={c.id} points={pts} fill="none" stroke={bad.has(c.id) ? '#B3321F' : COLOR[c.medio]} strokeWidth={sel === c.id ? 4 : bad.has(c.id) ? 2.5 : 1} onClick={() => select(c.id)} style={{ cursor: 'pointer' }} />
        })}
        {devs.filter(d => !d.rackId).map(d => <g key={d.id} onClick={() => select(d.id)} style={{ cursor: 'pointer' }}>
          <rect x={d.x * S - 7} y={d.z * S - 7} width={14} height={14} fill={sel === d.id ? '#C46B49' : sim.estado[d.id] && sim.estado[d.id] !== 'ok' ? '#B3321F' : '#252923'} rx={2} />{sim.estado[d.id] && sim.estado[d.id] !== 'ok' && <text x={d.x * S - 3} y={d.z * S + 4} fontSize={10} fill="#fff">✕</text>}
          {capas.etiquetas && <text x={d.x * S + 9} y={d.z * S + 4} fontSize={9}>{d.id}</text>}</g>)}
        {piso === 1 && <rect x={2 * S - 9} y={2 * S - 9} width={18} height={18} fill="#C46B49" onClick={() => select('RACK-01')} style={{ cursor: 'pointer' }} />}
        <line x1={0} x2={5 * S} y1={14 * S + 22} y2={14 * S + 22} stroke="#252923" strokeWidth={2} /><text x={0} y={14 * S + 38} fontSize={10}>0 – 5 m</text>
        <text x={24 * S - 60} y={14 * S + 38} fontSize={10}>N ↑ · cotas estimadas</text>
      </g>
    </svg>
    <p className="note">Plano esquemático paramétrico (datos de demostración). Medidas no calibradas con plano real: no válidas para cumplimiento dimensional definitivo.</p>
  </div>
}
