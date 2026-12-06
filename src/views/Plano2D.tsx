import { useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from '../store'
import { validar } from '../engine/validate'
import { modelo } from '../engine/catalog'
import { largoPermanente } from '../engine/calc'
import { useSim } from './useSim'
import { COLOR, useAlertas } from './Scene3D'
import { Icono, ETIQUETA_ICONO, type TipoIcono } from './iconos'
import type { Dispositivo } from '../engine/types'
import { TIPOS_FINAL, eliminable, type TipoFinal } from '../engine/edicion'

const S = 34 // px por metro
const W = 24, D = 14 // planta tipo estimada (m)
const GRAF = '#252923', PISO = '#FBF9F4'
const tipoDe = (d: Dispositivo): TipoIcono => {
  if (d.modeloId) { const c = modelo(d.modeloId).categoria; return (['router', 'switch', 'ap', 'ups', 'patch', 'firewall'].includes(c) ? c : 'switch') as TipoIcono }
  return d.id.includes('-CAM') ? 'camara' : d.id.includes('-TEL') ? 'telefono' : d.id.includes('-IMP') ? 'impresora' : 'pc'
}
const Puerta = ({ x, z, w }: { x: number; z: number; w: number }) => <g>
  <rect x={x * S} y={z * S - 5} width={w * S} height={10} fill={PISO} />
  <line x1={x * S} y1={z * S} x2={x * S} y2={(z - w) * S} stroke={GRAF} strokeWidth={1.6} />
  <path d={`M${x * S} ${(z - w) * S} A${w * S} ${w * S} 0 0 1 ${(x + w) * S} ${z * S}`} fill="none" stroke="#6b665c" strokeWidth={0.9} strokeDasharray="3 2" />
</g>
const VentanaH = ({ x, z, w }: { x: number; z: number; w: number }) => <g>
  <rect x={x * S} y={z * S - 4} width={w * S} height={8} fill="#CFE3E8" stroke={GRAF} strokeWidth={0.8} /><line x1={x * S} y1={z * S} x2={(x + w) * S} y2={z * S} stroke={GRAF} strokeWidth={0.7} />
</g>
const VentanaV = ({ x, z, h }: { x: number; z: number; h: number }) => <g>
  <rect x={x * S - 4} y={z * S} width={8} height={h * S} fill="#CFE3E8" stroke={GRAF} strokeWidth={0.8} /><line x1={x * S} y1={z * S} x2={x * S} y2={(z + h) * S} stroke={GRAF} strokeWidth={0.7} />
</g>
const Sala = ({ x, z, t, a }: { x: number; z: number; t: string; a: number }) => <g>
  <text x={x * S} y={z * S} fontSize={10.5} fontWeight={700} letterSpacing={1} fill="#8a8478">{t.toUpperCase()}</text>
  <text x={x * S} y={z * S + 12} fontSize={9.5} fill="#A39E94">{a.toFixed(1).replace('.', ',')} m²</text>
</g>

export default function Plano2D() {
  const { p, piso, select, sel, capas, capa, setPiso, wifiOp, setWifiOp, herramienta, setHerramienta, colocar, moverFinal, moverRack, quitar } = useStore()
  const [editar, setEditar] = useState(false), svgRef = useRef<SVGSVGElement>(null)
  const [drag, setDrag] = useState<{ id: string; rack: boolean; x: number; z: number; mov: boolean } | null>(null)
  const bad = useMemo(() => new Set(validar(p).filter(h => h.estado === 'no_cumple').map(h => h.elemento)), [p])
  const sim = useSim(), al = useAlertas()
  const pisos = Array.from({ length: Math.max(...p.dispositivos.map(d => d.piso), 1) }, (_, i) => i + 1)
  const devs = p.dispositivos.filter(d => d.piso === piso)
  const fin = devs.filter(d => !d.rackId)
  const racksPiso = p.racks.filter(r => r.piso === piso)
  const chipsDe = (rackId: string) => Object.values(p.dispositivos.filter(d => d.rackId === rackId && d.modeloId && modelo(d.modeloId).categoria !== 'organizador')
    .reduce((a, d) => { const t = tipoDe(d); (a[t] ??= { t, n: 0, id: d.id }).n++; return a }, {} as Record<string, { t: TipoIcono; n: number; id: string }>))
  const pos = (id: string, x: number, z: number) => (drag?.id === id && drag.mov ? { x: drag.x, z: drag.z } : { x, z })
  const aM = (e: { clientX: number; clientY: number }) => { const sv = svgRef.current!, pt = sv.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; const q = pt.matrixTransform(sv.getScreenCTM()!.inverse()); return { x: (q.x - 60) / S, z: (q.y - 64) / S } }
  const iniciaArrastre = (e: React.PointerEvent, id: string, rack: boolean, x: number, z: number) => { if (!editar || herramienta) return; e.stopPropagation(); svgRef.current?.setPointerCapture(e.pointerId); setDrag({ id, rack, x, z, mov: false }) }
  const mueve = (e: React.PointerEvent) => { if (!drag) return; const m = aM(e); setDrag({ ...drag, x: Math.min(W - 0.5, Math.max(0.5, m.x)), z: Math.min(D - 0.5, Math.max(0.5, m.z)), mov: true }) }
  const suelta = () => { if (drag?.mov) (drag.rack ? moverRack : moverFinal)(drag.id, Math.round(drag.x * 2) / 2, Math.round(drag.z * 2) / 2); if (drag) select(drag.id); setDrag(null) }
  const clicPlano = (e: React.MouseEvent) => { if (!editar || !herramienta || (e.target as Element).closest('[data-obj]')) return; const m = aM(e); if (m.x < 0 || m.z < 0 || m.x > W || m.z > D) return; colocar(piso, m.x, m.z) }
  useEffect(() => { if (!editar) { setHerramienta(null); setDrag(null) } }, [editar, setHerramienta])
  useEffect(() => { if (!editar) return
    const k = (e: KeyboardEvent) => { if ((e.key === 'Delete' || e.key === 'Backspace') && sel && eliminable(p, sel) && !/INPUT|SELECT|TEXTAREA/.test((e.target as Element).tagName)) quitar(sel); if (e.key === 'Escape') setHerramienta(null) }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [editar, sel, p, quitar, setHerramienta])
  const cablesPiso = p.cables.filter(c => p.dispositivos.find(d => d.id === c.origen)!.piso === piso)
  const caso = (id: string) => sim.estado[id] && sim.estado[id] !== 'ok'
  const usados = new Set(p.dispositivos.map(tipoDe))
  const leyenda: TipoIcono[] = (['router', 'switch', 'ap', 'camara', 'pc', 'telefono', 'impresora', 'ups', 'rack'] as TipoIcono[]).filter(t => t === 'rack' || usados.has(t))
  const VW = W * S + 130, VH = D * S + 205

  return <div style={{ padding: 20, position: 'relative' }}>
    <div className="float noprint" style={{ position: 'static', display: 'flex' }}>
      {pisos.map(n => <button key={n} className={'btn' + (n === piso ? ' on' : '')} onClick={() => setPiso(n)}>Piso {n}</button>)}
      <button className={'btn' + (capas.cables ? ' on' : '')} onClick={() => capa('cables')}>Cables</button>
      <button className={'btn' + (capas.wifi ? ' on' : '')} onClick={() => capa('wifi')}>WiFi</button>
      <label style={{ fontSize: 12, alignSelf: 'center', opacity: capas.wifi ? 1 : 0.4 }}>Intensidad WiFi <input type="range" min={0.1} max={2} step={0.1} value={wifiOp} disabled={!capas.wifi} onChange={e => setWifiOp(+e.target.value)} style={{ width: 80 }} /></label>
      <button className={'btn' + (capas.etiquetas ? ' on' : '')} onClick={() => capa('etiquetas')}>Etiquetas</button>
      <button className={'btn' + (editar ? ' on' : '')} onClick={() => setEditar(!editar)} title="Agregar, mover y quitar equipos y racks">✎ Editar plano</button>
      {editar && <>
        {(Object.keys(TIPOS_FINAL) as TipoFinal[]).map(t => <button key={t} className={'btn' + (herramienta === t ? ' on' : '')} onClick={() => setHerramienta(herramienta === t ? null : t)} title={`Clic en el plano para colocar: ${TIPOS_FINAL[t].nombre}`}>+ {TIPOS_FINAL[t].nombre}</button>)}
        <button className={'btn' + (herramienta === 'rack' ? ' on' : '')} onClick={() => setHerramienta(herramienta === 'rack' ? null : 'rack')} title="Clic en el plano para colocar un rack vacío de 24 U">+ Rack</button>
        <button className="btn" disabled={!sel || !eliminable(p, sel)} onClick={() => sel && quitar(sel)} title="Elimina la selección (tecla Supr). Los equipos dentro de un rack y el último rack no se pueden eliminar aquí.">Eliminar{sel && eliminable(p, sel) ? ` ${sel}` : ''}</button>
      </>}
    </div>
    <svg ref={svgRef} onPointerMove={mueve} onPointerUp={suelta} onClick={clicPlano} viewBox={`0 0 ${VW} ${VH}`} width="100%" style={{ background: '#F5F2EB', marginTop: 12, touchAction: editar ? 'none' : undefined, cursor: editar && herramienta ? 'crosshair' : undefined, borderRadius: 8, maxWidth: VW * 1.4 }}>
      <defs>
        <pattern id="rejilla" width={S} height={S} patternUnits="userSpaceOnUse"><path d={`M${S} 0H0V${S}`} fill="none" stroke="#E8E0D0" strokeWidth={0.7} /></pattern>
        <radialGradient id="wifi"><stop offset="0%" stopColor="#849580" stopOpacity={0.34} /><stop offset="100%" stopColor="#849580" stopOpacity={0.02} /></radialGradient>
      </defs>
      <text x={60} y={26} fontSize={15} fontWeight={800} fill={GRAF}>Planta · piso {piso}</text>
      <text x={60} y={42} fontSize={10} fill={editar ? '#C46B49' : '#8a8478'} fontWeight={editar ? 700 : 400}>{editar ? (herramienta ? `Clic en el plano para colocar: ${herramienta === 'rack' ? 'Rack (vacío, 24 U)' : TIPOS_FINAL[herramienta].nombre} · Esc cancela` : 'Modo edición: arrastra equipos y racks · elige un tipo para agregar · selecciona y pulsa Eliminar') : 'Planta tipo estimada · cotas y distancias no calibradas con plano real'}</text>
      <g transform="translate(60,64)">
        {/* piso y rejilla */}
        <rect width={W * S} height={D * S} fill={PISO} /><rect width={W * S} height={D * S} fill="url(#rejilla)" />
        {/* cotas */}
        <g stroke="#6b665c" strokeWidth={1} fill="#6b665c" fontSize={10}>
          <line x1={0} y1={-16} x2={W * S} y2={-16} /><line x1={0} y1={-21} x2={0} y2={-11} /><line x1={W * S} y1={-21} x2={W * S} y2={-11} />
          <text x={W * S / 2 - 18} y={-20} stroke="none">24,0 m</text>
          <line x1={-18} y1={0} x2={-18} y2={D * S} /><line x1={-23} y1={0} x2={-13} y2={0} /><line x1={-23} y1={D * S} x2={-13} y2={D * S} />
          <text transform={`translate(-24,${D * S / 2 + 16}) rotate(-90)`} stroke="none">14,0 m</text>
        </g>
        {/* ambientes */}
        {piso === 1 ? <>
          <rect width={4.5 * S} height={4.5 * S} fill="#EFE2D2" /><rect x={4.5 * S} width={4.5 * S} height={2.6 * S} fill="#F3EBDD" /><rect x={15 * S} width={9 * S} height={2.6 * S} fill="#EAF0EC" />
          <Sala x={0.25} z={0.55} t="Sala telecom." a={4.5 * 4.5} /><Sala x={4.75} z={2.15} t="Recepción" a={4.5 * 2.6} /><Sala x={15.25} z={0.85} t="Reuniones" a={9 * 2.6} />
          <Sala x={9.5} z={5.8} t="Área de trabajo" a={W * D - 4.5 * 4.5 - 4.5 * 2.6 - 9 * 2.6 - 9 * 5} />
          {/* tabiques interiores */}
          <g stroke={GRAF} strokeWidth={5} strokeLinecap="square" fill="none">
            <path d={`M0 ${4.5 * S}H${4.5 * S}V0`} /><path d={`M${4.5 * S} ${2.6 * S}H${9 * S}`} strokeWidth={3} /><path d={`M${15 * S} 0V${2.6 * S}H${W * S}`} strokeWidth={3} />
          </g>
          <Puerta x={3} z={4.5} w={1.1} /><Puerta x={15.3} z={2.6} w={1} />
          {/* mobiliario */}
          <rect x={5.1 * S} y={0.35 * S} width={3} height={0.8 * S} rx={3} fill="#E2CFA8" stroke={GRAF} strokeWidth={0.8} /><rect x={5.1 * S} y={0.35 * S} width={0.8 * S} height={0.8 * S + 8} fill="#E2CFA8" stroke={GRAF} strokeWidth={0.8} />
          <rect x={17.6 * S} y={0.55 * S} width={5 * S} height={1.4 * S} rx={12} fill="#E2CFA8" stroke={GRAF} strokeWidth={0.8} />
          {Array.from({ length: 6 }, (_, i) => <g key={i}><circle cx={(18.1 + i * 0.8) * S} cy={0.38 * S} r={5} fill="#849580" /><circle cx={(18.1 + i * 0.8) * S} cy={2.1 * S} r={5} fill="#849580" /></g>)}
        </> : <>
          <Sala x={0.25} z={0.9} t="Oficinas" a={W * D} />
          <g><circle cx={2 * S} cy={2 * S} r={0.65 * S} fill="#fff" stroke={GRAF} strokeWidth={1.2} strokeDasharray="4 3" /><text x={2 * S} y={2 * S + 4} textAnchor="middle" fontSize={11} fill={GRAF}>↓</text>
            <text x={2.9 * S} y={1.85 * S} fontSize={9.5} fill="#6b665c">Ducto / subida de backbone</text><text x={2.9 * S} y={1.85 * S + 11} fontSize={9.5} fill="#6b665c">hacia RACK-01 (piso 1)</text></g>
        </>}
        {/* muros exteriores */}
        <rect width={W * S} height={D * S} fill="none" stroke={GRAF} strokeWidth={9} />
        <Puerta x={10} z={D} w={1.6} />
        <VentanaH x={11} z={0} w={3} />{<VentanaH x={19} z={0} w={3.5} />}<VentanaV x={W} z={5} h={3} /><VentanaV x={W} z={9.5} h={2.5} /><VentanaV x={0} z={7} h={3} />
        {/* cobertura WiFi */}
        {capas.wifi && fin.filter(d => tipoDe(d) === 'ap').map(d => [8.25, 5.5, 3.3].map((r, i) => <circle key={d.id + i} cx={pos(d.id, d.x, d.z).x * S} cy={pos(d.id, d.x, d.z).z * S} r={r * S} fill="url(#wifi)" opacity={Math.min(1, (0.3 + i * 0.05) * wifiOp)} pointerEvents="none" />))}
        {/* conos de cámaras */}
        {fin.filter(d => tipoDe(d) === 'camara').map(d => <polygon key={d.id} points={`${d.x * S},${d.z * S} ${(d.x - 1.4) * S},${(d.z - 2.8) * S} ${(d.x + 1.4) * S},${(d.z - 2.8) * S}`} fill="#C46B49" opacity={0.1} pointerEvents="none" />)}
        {/* cables */}
        {capas.cables && cablesPiso.map(c => {
          const pts = c.ruta.map(q => `${q[0] * S},${q[2] * S}`).join(' '), malo = bad.has(c.id), hot = sel === c.id
          return <g key={c.id}><polyline points={pts} fill="none" stroke={malo ? '#B3321F' : COLOR[c.medio]} strokeWidth={hot ? 4 : malo ? 3 : 1.2} strokeOpacity={malo || hot ? 1 : 0.7} strokeLinejoin="round" data-obj onClick={() => select(c.id)} style={{ cursor: 'pointer' }} />
            {(hot || malo) && <text x={c.ruta[c.ruta.length - 3][0] * S + (c.ruta[c.ruta.length - 3][0] > 18 ? -6 : 6)} y={c.ruta[c.ruta.length - 3][2] * S - 6} textAnchor={c.ruta[c.ruta.length - 3][0] > 18 ? 'end' : 'start'} fontSize={10} fontWeight={700} fill={malo ? '#B3321F' : GRAF} stroke="#FBF9F4" strokeWidth={3} paintOrder="stroke">{c.id} · {largoPermanente(c).toFixed(1)} m</text>}</g>
        })}
        {/* equipos finales */}
        {fin.map(d => {
          const t = tipoDe(d), q = pos(d.id, d.x, d.z), s = t === 'ap' ? 26 : t === 'camara' ? 22 : t === 'pc' ? 18 : 17, a = al[d.id]
          return <g key={d.id} data-obj onPointerDown={e => iniciaArrastre(e, d.id, false, d.x, d.z)} onClick={() => select(d.id)} style={{ cursor: editar && !herramienta ? 'grab' : 'pointer' }}>
            {(t === 'pc' || t === 'telefono') && <rect x={q.x * S - 0.6 * S} y={q.z * S - 0.26 * S} width={1.2 * S} height={0.62 * S} rx={2} fill="#E2CFA8" stroke={GRAF} strokeWidth={0.7} opacity={t === 'pc' ? 1 : 0} />}
            {t === 'pc' && <circle cx={q.x * S} cy={q.z * S + 0.66 * S} r={5.5} fill="#849580" stroke={GRAF} strokeWidth={0.6} />}
            {sel === d.id && <circle cx={q.x * S} cy={q.z * S} r={s / 2 + 5} fill="none" stroke="#C46B49" strokeWidth={2.2} />}
            {a && <circle cx={q.x * S} cy={q.z * S} r={s / 2 + 7} fill="none" stroke={a.e === 'no_cumple' ? '#B3321F' : '#C98A12'} strokeWidth={2} strokeDasharray="4 3" />}
            <Icono tipo={t} x={q.x * S} y={q.z * S - (t === 'pc' ? 2 : 0)} size={s} titulo={`${d.id} · ${ETIQUETA_ICONO[t]}`} />
            {caso(d.id) && <g><circle cx={q.x * S + s / 2} cy={q.z * S - s / 2} r={6.5} fill="#B3321F" stroke="#fff" strokeWidth={1.2} /><text x={q.x * S + s / 2} y={q.z * S - s / 2 + 3.5} textAnchor="middle" fontSize={9} fontWeight={700} fill="#fff">✕</text></g>}
            {capas.etiquetas && <text x={q.x * S} y={q.z * S + s / 2 + 11} textAnchor="middle" fontSize={8.5} fill={GRAF} stroke="#FBF9F4" strokeWidth={2.5} paintOrder="stroke">{d.id}</text>}
          </g>
        })}
        {/* rack y equipos instalados */}
        {racksPiso.map(rack => { const q = pos(rack.id, rack.x, rack.z); return <g key={rack.id}>
          <g data-obj onPointerDown={e => iniciaArrastre(e, rack.id, true, rack.x, rack.z)} onClick={() => select(rack.id)} style={{ cursor: editar && !herramienta ? 'grab' : 'pointer' }}>
            {sel === rack.id && <rect x={q.x * S - 23} y={q.z * S - 28} width={46} height={56} rx={6} fill="none" stroke="#C46B49" strokeWidth={2.2} />}
            {al[rack.id] && <rect x={q.x * S - 26} y={q.z * S - 31} width={52} height={62} rx={8} fill="none" stroke={al[rack.id].e === 'no_cumple' ? '#B3321F' : '#C98A12'} strokeWidth={2} strokeDasharray="4 3" />}
            <Icono tipo="rack" x={q.x * S} y={q.z * S} size={50} titulo={`${rack.id} · ${rack.uTotal} U`} />
            <text x={q.x * S} y={q.z * S + 40} textAnchor="middle" fontSize={9.5} fontWeight={700} fill={GRAF}>{rack.id}</text>
          </g>
          {chipsDe(rack.id).map((c, i) => <g key={c.t} data-obj onClick={() => select(c.id)} style={{ cursor: 'pointer' }} transform={`translate(${q.x * S + 1.05 * S},${(q.z - 0.85 + i * 0.85) * S})`}>
            <Icono tipo={c.t} x={0} y={0} size={20} titulo={ETIQUETA_ICONO[c.t]} /><text x={13} y={3.5} fontSize={8} fill={GRAF}>{ETIQUETA_ICONO[c.t].split(' ')[0]}{c.n > 1 ? `×${c.n}` : ''}</text></g>)}
        </g> })}
        {/* norte */}
        <g transform={`translate(${W * S + 50},20)`}><circle r={15} fill="#fff" stroke={GRAF} strokeWidth={1} /><polygon points="0,-12 4.5,4 0,1 -4.5,4" fill={GRAF} /><text y={-19} textAnchor="middle" fontSize={10} fontWeight={700}>N</text></g>
        {/* escala gráfica */}
        <g transform={`translate(0,${D * S + 24})`} fontSize={9.5} fill={GRAF}>
          {[0, 1, 2, 3, 4].map(i => <rect key={i} x={i * S} y={0} width={S} height={6} fill={i % 2 ? '#fff' : GRAF} stroke={GRAF} strokeWidth={0.8} />)}
          <text x={0} y={19}>0</text><text x={2.5 * S - 6} y={19}>2,5</text><text x={5 * S - 8} y={19}>5 m</text>
          <text x={6.4 * S} y={8} fill="#6b665c">Escala gráfica · cobertura WiFi = estimación radial idealizada</text>
        </g>
        {/* leyenda */}
        <g transform={`translate(0,${D * S + 62})`}>
          <text x={0} y={0} fontSize={10} fontWeight={800} letterSpacing={1} fill="#8a8478">LEYENDA</text>
          {leyenda.map((t, i) => <g key={t} transform={`translate(${(i % 5) * 150 + 12},${14 + Math.floor(i / 5) * 24})`}><Icono tipo={t} x={0} y={6} size={20} /><text x={18} y={10} fontSize={10.5} fill={GRAF}>{ETIQUETA_ICONO[t]}</text></g>)}
          <g transform={`translate(${5 * 150 + 8},6)`} fontSize={10}>
            {([['cat6', 'Cat 6'], ['cat6a', 'Cat 6A'], ['smf', 'Fibra SM'], ['mmf', 'Fibra MM']] as const).map(([m, n], i) => <g key={m} transform={`translate(0,${i * 14})`}><line x1={0} y1={0} x2={22} y2={0} stroke={COLOR[m]} strokeWidth={2.4} /><text x={28} y={3.5} fill={GRAF}>{n}</text></g>)}
            <g transform="translate(0,56)"><line x1={0} y1={0} x2={22} y2={0} stroke="#B3321F" strokeWidth={3} /><text x={28} y={3.5} fill="#B3321F">No cumple</text></g>
          </g>
        </g>
      </g>
    </svg>
    <p className="note">Plano esquemático paramétrico (datos de demostración). Símbolos propios de NEXORA, no son marcas ni símbolos registrados de fabricantes. Medidas no calibradas con plano real: no válidas para cumplimiento dimensional definitivo. Colores de cables = convención gráfica del programa.</p>
  </div>
}
