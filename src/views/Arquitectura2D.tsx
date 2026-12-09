import type { PlantaPiso } from '../engine/types'
import { areaAmbiente, largoMuro } from '../engine/planta'
import { ALTO_INT_DEF } from '../engine/alturas'

const GRAF = '#252923', PISO = '#FBF9F4'
/** Dibuja ambientes, muros, puertas, ventanas y mobiliario desde el modelo de planta (m → px con S). */
export default function Arquitectura2D({ pl, S, f, editar, sel, onSelect, herr, alto = ALTO_INT_DEF }: { pl: PlantaPiso; S: number; f: number; editar: boolean; sel: string | null; onSelect: (id: string) => void; herr: boolean; alto?: number }) {
  const hit = (id: string) => ({ 'data-obj': true, onClick: () => editar && !herr && onSelect(id), style: { cursor: editar && !herr ? 'pointer' : undefined, pointerEvents: editar && !herr ? 'auto' : 'none' } as React.CSSProperties })
  const g = Math.max(0.6, f) // los textos escalan con el lienzo, con un mínimo legible
  const anchoMuro = (t: string) => (t === 'exterior' ? Math.max(3.5, 9 * f) : Math.max(2.2, 5 * f))
  return <g>
    {pl.ambientes.map(a => a.uso === 'ducto' ? <g key={a.id} {...hit(a.id)}>
      <circle cx={(a.x + a.w / 2) * S} cy={(a.z + a.d / 2) * S} r={0.65 * S} fill="#fff" stroke={sel === a.id ? '#C46B49' : GRAF} strokeWidth={1.2} strokeDasharray="4 3" />
      <text x={(a.x + a.w / 2) * S} y={(a.z + a.d / 2) * S + 4} textAnchor="middle" fontSize={11} fill={GRAF}>↓</text>
      <text x={(a.x + a.w + 0.25) * S} y={(a.z + a.d / 2) * S - 2} fontSize={9.5 * g} fill="#6b665c">Ducto / subida de backbone</text><text x={(a.x + a.w + 0.25) * S} y={(a.z + a.d / 2) * S + 9} fontSize={9.5 * g} fill="#6b665c">hacia el rack (piso 1)</text></g>
      : <g key={a.id}>
        {a.color !== 'transparent' && <rect x={a.x * S} y={a.z * S} width={a.w * S} height={a.d * S} fill={a.color} />}
        {sel === a.id && <rect x={a.x * S + 2} y={a.z * S + 2} width={a.w * S - 4} height={a.d * S - 4} fill="none" stroke="#C46B49" strokeWidth={2} strokeDasharray="6 4" />}
        <g {...hit(a.id)}>
          <text x={(a.lx ?? a.x + 0.25) * S} y={(a.lz ?? a.z + 0.55) * S} fontSize={10.5 * g} fontWeight={700} letterSpacing={g} fill="#8a8478">{a.nombre.toUpperCase()}</text>
          <text x={(a.lx ?? a.x + 0.25) * S} y={(a.lz ?? a.z + 0.55) * S + 12 * g} fontSize={9.5 * g} fill="#A39E94">{areaAmbiente(pl, a).toFixed(1).replace('.', ',')} m²</text></g>
        {a.uso === 'recepcion' && <g><rect x={(a.x + 0.6) * S} y={(a.z + 0.35) * S} width={3} height={0.8 * S} rx={3} fill="#E2CFA8" stroke={GRAF} strokeWidth={0.8} /><rect x={(a.x + 0.6) * S} y={(a.z + 0.35) * S} width={0.8 * S} height={0.8 * S + 8} fill="#E2CFA8" stroke={GRAF} strokeWidth={0.8} /></g>}
        {a.uso === 'reuniones' && a.w >= 6 && (() => { const x0 = a.x + (a.w - 5) / 2 + 0.1; return <g><rect x={x0 * S} y={(a.z + 0.55) * S} width={5 * S} height={1.4 * S} rx={12 * f} fill="#E2CFA8" stroke={GRAF} strokeWidth={0.8} />
          {Array.from({ length: 6 }, (_, i) => <g key={i}><circle cx={(x0 + 0.5 + i * 0.8) * S} cy={(a.z + 0.38) * S} r={5 * f} fill="#849580" /><circle cx={(x0 + 0.5 + i * 0.8) * S} cy={(a.z + 2.1) * S} r={5 * f} fill="#849580" /></g>)}</g> })()}
      </g>)}
    {/* muros */}
    {pl.muros.map(m => <g key={m.id}>
      <line x1={m.x1 * S} y1={m.z1 * S} x2={m.x2 * S} y2={m.z2 * S} stroke={sel === m.id ? '#C46B49' : m.tipo === 'vidrio' ? '#46606a' : GRAF} strokeWidth={anchoMuro(m.tipo)} strokeLinecap="square" strokeDasharray={m.alto !== undefined && m.alto < alto - 1e-6 ? '7 4' : undefined} strokeOpacity={m.alto !== undefined && m.alto < alto - 1e-6 ? 0.6 : 1} />
      {!herr && <line x1={m.x1 * S} y1={m.z1 * S} x2={m.x2 * S} y2={m.z2 * S} stroke="transparent" strokeWidth={14} data-obj onClick={() => onSelect(m.id)} style={{ cursor: 'pointer' }} />}
    </g>)}
    {/* aberturas */}
    {pl.aberturas.map(ab => {
      const m = pl.muros.find(k => k.id === ab.muroId); if (!m) return null
      const L = largoMuro(m), ux = (m.x2 - m.x1) / L, uz = (m.z2 - m.z1) / L, sx = (m.x1 + ux * ab.pos) * S, sz = (m.z1 + uz * ab.pos) * S, ex = sx + ux * ab.ancho * S, ez = sz + uz * ab.ancho * S
      const w = anchoMuro(m.tipo) + 2, resalte = sel === ab.id
      if (ab.tipo === 'ventana') return <g key={ab.id}>
        <line x1={sx} y1={sz} x2={ex} y2={ez} stroke="#CFE3E8" strokeWidth={Math.max(3, 8 * f)} /><line x1={sx} y1={sz} x2={ex} y2={ez} stroke={resalte ? '#C46B49' : GRAF} strokeWidth={resalte ? 2 : 0.8} />
        {editar && <line x1={sx} y1={sz} x2={ex} y2={ez} stroke="transparent" strokeWidth={14} {...hit(ab.id)} />}</g>
      const nx = uz === 0 ? 0 : 1, nz = uz === 0 ? -1 : 0, a = ab.ancho * S // normal: arriba (muro horizontal) o derecha (vertical)
      return <g key={ab.id}>
        <line x1={sx} y1={sz} x2={ex} y2={ez} stroke={PISO} strokeWidth={w} />
        <line x1={sx} y1={sz} x2={sx + nx * a} y2={sz + nz * a} stroke={resalte ? '#C46B49' : GRAF} strokeWidth={1.6} />
        <path d={`M${sx + nx * a} ${sz + nz * a} A${a} ${a} 0 0 1 ${ex} ${ez}`} fill="none" stroke={resalte ? '#C46B49' : '#6b665c'} strokeWidth={0.9} strokeDasharray="3 2" />
        {editar && <line x1={sx} y1={sz} x2={ex} y2={ez} stroke="transparent" strokeWidth={14} {...hit(ab.id)} />}</g>
    })}
  </g>
}
