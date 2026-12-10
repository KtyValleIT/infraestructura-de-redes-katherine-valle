import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Barra, Grupo, Seg, Tgl, Desliz, BotonEditar, Lienzo, PanelHerramientas, NOMBRE_HERR } from './Controles'
import { altoInterior } from '../engine/alturas'
import { Cable, Wifi, Tag, ZoomIn, ZoomOut, Maximize } from 'lucide-react'
import Arquitectura2D from './Arquitectura2D'
import { plantaDe, huellaDe } from '../engine/planta'
import { useStore } from '../store'
import { mapaWifi, paramsDe } from '../engine/wifi'
import { mapaCanvas } from './mapaWifi'
import { PanelWifi } from './PanelWifi'
import { tramoEnPiso, distanciaTramo, pisoDeAltura } from '../engine/vistaPiso'
import { useConexionPrevia } from './Conexion'
import { ruta } from '../engine/demo'
import { conViaNueva } from '../engine/recorrido'
import { validar } from '../engine/validate'
import { modelo } from '../engine/catalog'
import { largoPermanente } from '../engine/calc'
import { useSim } from './useSim'
import { COLOR, useAlertas } from './Scene3D'
import { Icono, ETIQUETA_ICONO, type TipoIcono } from './iconos'
import type { Dispositivo } from '../engine/types'
import { TIPOS_FINAL } from '../engine/edicion'
import { huellaMueble, advertencias } from '../engine/mobiliario'

const GRAF = '#292D32', PISO = '#FFFFFF'
const tipoDe = (d: Dispositivo): TipoIcono => {
  if (d.modeloId) { const c = modelo(d.modeloId).categoria; return (['router', 'switch', 'ap', 'ups', 'patch', 'firewall'].includes(c) ? c : 'switch') as TipoIcono }
  return d.id.includes('-CAM') ? 'camara' : d.id.includes('-TEL') ? 'telefono' : d.id.includes('-IMP') ? 'impresora' : 'pc'
}
export default function Plano2D({ fijo = false }: { fijo?: boolean }) { // fijo: incrustado en el informe (sin adaptarse al espacio disponible)
  const traza = useStore(s => s.traza)
  const { p, piso, select, sel, capas, capa, setPiso, wifiOp, setWifiOp, herramienta, colocar, trazar, moverFinal, moverRack, editar, elegirConexion, conexion, rutaEd, setRutaEd, setRutaDrag, fijarVias, moverMob, setMobPrev, mobPrev, mobTipo, mobRot } = useStore(), prevCon = useConexionPrevia()
  const [trazo, setTrazo] = useState<{ x: number; z: number } | null>(null), [hover, setHover] = useState<{ x: number; z: number } | null>(null), hv = useStore(s => s.hover), setHv = useStore(s => s.setHover), setCandidatos = useStore(s => s.setCandidatos)
  const { w: W, d: D } = huellaDe(p), S = Math.max(14, Math.min(60, 820 / W, 470 / D)) // px por metro: el lienzo siempre cabe
  const f = Math.min(1.5, Math.max(0.45, S / 34)) // los símbolos escalan con el lienzo
  const fm = (v: number) => v.toFixed(1).replace('.', ',')
  const svgRef = useRef<SVGSVGElement>(null)
  const caja = useRef<HTMLDivElement>(null), [cs, setCs] = useState({ w: 0, h: 0 }) // espacio disponible para el lienzo; se actualiza al plegar/ensanchar paneles
  useLayoutEffect(() => { const el = caja.current; if (!el || fijo) return
    const ro = new ResizeObserver(([e]) => { const r = e.contentRect; setCs(c => (Math.abs(c.w - r.width) < 1 && Math.abs(c.h - r.height) < 1 ? c : { w: r.width, h: r.height })) }); ro.observe(el); return () => ro.disconnect() }, [fijo])
  const [vz, setVz] = useState({ k: 1, x: 0, y: 0 }) // zoom y desplazamiento de la vista
  const [vd, setVd] = useState<{ i: number; x: number; z: number } | null>(null), [errVia, setErrVia] = useState('') // arrastre local de un punto intermedio: el almacén solo se toca al soltar
  const capVia = useRef(false)
  const cabSel = p.cables.find(c => c.id === sel)
  const pan = useRef<{ x: number; y: number; vx: number; vy: number; moved: boolean } | null>(null), panMovido = useRef(false)
  const [drag, setDrag] = useState<{ id: string; rack: boolean; mob?: boolean; x: number; z: number; mov: boolean } | null>(null)
  const bad = useMemo(() => new Set(validar(p).filter(h => h.estado === 'no_cumple').map(h => h.elemento)), [p])
  const sim = useSim(), al = useAlertas()
  const pisos = Array.from({ length: Math.max(...p.dispositivos.map(d => d.piso), 1) }, (_, i) => i + 1)
  const devs = p.dispositivos.filter(d => d.piso === piso)
  const fin = devs.filter(d => !d.rackId)
  const racksPiso = p.racks.filter(r => r.piso === piso)
  const rackSel = p.dispositivos.find(d => d.id === (sel?.match(/^(.*)-p\d+$/)?.[1] ?? sel))?.rackId // el equipo o puerto seleccionado está dentro de este rack: se resalta el rack en el plano
  const chipsDe = (rackId: string) => Object.values(p.dispositivos.filter(d => d.rackId === rackId && d.modeloId && modelo(d.modeloId).categoria !== 'organizador')
    .reduce((a, d) => { const t = tipoDe(d); (a[t] ??= { t, n: 0, id: d.id }).n++; return a }, {} as Record<string, { t: TipoIcono; n: number; id: string }>))
  const pos = (id: string, x: number, z: number) => (drag?.id === id && drag.mov ? { x: drag.x, z: drag.z } : { x, z })
  const aM = (e: { clientX: number; clientY: number }) => { const sv = svgRef.current!, pt = sv.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; const q = pt.matrixTransform(sv.getScreenCTM()!.inverse()); return { x: (q.x - 60) / S, z: (q.y - 64) / S } }
  const iniciaArrastre = (e: React.PointerEvent, id: string, rack: boolean, x: number, z: number) => { if (!editar || herramienta) return; e.stopPropagation(); svgRef.current?.setPointerCapture(e.pointerId); setDrag({ id, rack, x, z, mov: false }) }
  const iniciaMob = (e: React.PointerEvent, id: string, x: number, z: number) => { if (!editar || herramienta !== 'mobiliario') return; e.stopPropagation(); svgRef.current?.setPointerCapture(e.pointerId); setDrag({ id, rack: false, mob: true, x, z, mov: false }) }
  const dim = useRef({ VW: 1, VH: 1 }) // dimensiones del viewBox, para el manejador de rueda registrado una sola vez
  /** Zoom multiplicativo anclado al punto (fx, fy) ∈ [0,1]² del elemento: ese punto del plano queda bajo el cursor. */
  const zoomPor = (fx: number, fy: number, factor: number) => setVz(v => { const { VW: w, VH: h } = dim.current, k = Math.min(10, Math.max(0.6, v.k * factor)); if (k === v.k) return v
    const px = v.x + fx * w / v.k, py = v.y + fy * h / v.k; return { k, x: px - fx * w / k, y: py - fy * h / k } })
  useEffect(() => { const el = svgRef.current; if (!el) return
    const w = (e: WheelEvent) => { e.preventDefault(); const r = el.getBoundingClientRect(), d = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaMode === 2 ? e.deltaY * 400 : e.deltaY
      zoomPor((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height, Math.exp(-Math.max(-300, Math.min(300, d)) * 0.0015)) }
    el.addEventListener('wheel', w, { passive: false }); return () => el.removeEventListener('wheel', w) }, [])
  useEffect(() => { setVz({ k: 1, x: 0, y: 0 }) }, [W, D])
  const alPresionar = (e: React.PointerEvent) => { if (e.button > 1 || (e.button === 0 && (herramienta || (e.target as Element).closest('[data-obj]')))) return
    svgRef.current?.setPointerCapture(e.pointerId); pan.current = { x: e.clientX, y: e.clientY, vx: vz.x, vy: vz.y, moved: false } }
  const mueve = (e: React.PointerEvent) => {
    if (vd) { if (!capVia.current) { capVia.current = true; svgRef.current?.setPointerCapture(e.pointerId) } const m = aM(e); setVd({ ...vd, x: Math.round(Math.min(W - 0.5, Math.max(0.5, m.x)) * 2) / 2, z: Math.round(Math.min(D - 0.5, Math.max(0.5, m.z)) * 2) / 2 }); return }
    if (pan.current) { const r = svgRef.current!.getBoundingClientRect(), dx = e.clientX - pan.current.x, dy = e.clientY - pan.current.y; if (Math.hypot(dx, dy) > 4) pan.current.moved = true
      if (pan.current.moved) setVz({ k: vz.k, x: pan.current.vx - dx * (VW / vz.k) / r.width, y: pan.current.vy - dy * (VH / vz.k) / r.height }); return }
    if (!drag) { if (herramienta === 'mobiliario' && editar) { const m = aM(e); setMobPrev({ piso, x: m.x, z: m.z }) } if (trazo) { const m = aM(e); setHover({ x: Math.round(m.x * 2) / 2, z: Math.round(m.z * 2) / 2 }) } return }; const m = aM(e); setDrag({ ...drag, x: Math.min(W - 0.5, Math.max(0.5, m.x)), z: Math.min(D - 0.5, Math.max(0.5, m.z)), mov: true }) }
  const suelta = () => { if (vd && cabSel) { const nv = viaPrev!; const ant = cabSel.via?.[vd.i]; setVd(null); setRutaDrag(false); if (!ant || ant[0] !== vd.x || ant[1] !== vd.z) setErrVia(fijarVias(cabSel.id, nv) ?? ''); return }
    if (pan.current) { panMovido.current = pan.current.moved; pan.current = null; return }
    if (drag?.mob) { if (drag.mov) { moverMob(drag.id, drag.x, drag.z); panMovido.current = true; setTimeout(() => { panMovido.current = false }, 80) } select(drag.id); setDrag(null); return }
    if (drag?.mov) (drag.rack ? moverRack : moverFinal)(drag.id, Math.round(drag.x * 2) / 2, Math.round(drag.z * 2) / 2); if (drag) select(drag.id); setDrag(null) }
  const clicPlano = (e: React.MouseEvent) => { if (panMovido.current) { panMovido.current = false; return }
    if (!editar || !herramienta || (e.target as Element).closest('[data-obj]')) return; const m = aM(e); if (m.x < 0 || m.z < 0 || m.x > W || m.z > D) return
    if (herramienta === 'muro' || herramienta === 'ambiente') { const q = { x: Math.round(m.x * 2) / 2, z: Math.round(m.z * 2) / 2 }; if (!trazo) { setTrazo(q); setHover(q) } else { trazar(piso, trazo.x, trazo.z, q.x, q.z); setTrazo(null) } return }
    colocar(piso, m.x, m.z) }
  useEffect(() => { if (!editar) setDrag(null) }, [editar])
  useEffect(() => { if (rutaEd && !cabSel) setRutaEd(false) }, [rutaEd, cabSel])
  useEffect(() => { setVd(null); setRutaDrag(false); setErrVia('') }, [sel, rutaEd])
  useEffect(() => { if (!vd) return; const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { setVd(null); setRutaDrag(false) } }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [!!vd])
  const iniciaVia = (e: React.PointerEvent, i: number, x: number, z: number) => { if (e.button !== 0) return; e.stopPropagation(); e.preventDefault(); capVia.current = false; setRutaDrag(true); setErrVia(''); setVd({ i, x, z }) }
  const nuevaVia = (e: React.MouseEvent, c: NonNullable<typeof cabSel>) => { e.stopPropagation(); const m = aM(e), q: [number, number] = [Math.round(Math.min(W - 0.5, Math.max(0.5, m.x)) * 2) / 2, Math.round(Math.min(D - 0.5, Math.max(0.5, m.z)) * 2) / 2]; setErrVia(fijarVias(c.id, conViaNueva(p, c, q[0], q[1])) ?? '') }
  const quitaVia = (e: React.MouseEvent, c: NonNullable<typeof cabSel>, i: number) => { e.stopPropagation(); setErrVia(fijarVias(c.id, (c.via ?? []).filter((_, k) => k !== i)) ?? '') }
  useEffect(() => { setTrazo(null) }, [herramienta, piso])
  // Solo cables con tramo en planta en este piso (por altura de sus puntos); el seleccionado o resaltado se dibuja al final
  const viaPrev = vd && cabSel ? (cabSel.via ?? []).map((v, k) => (k === vd.i ? [vd.x, vd.z] as [number, number] : v)) : null
  const cabPrev = useMemo(() => { if (!viaPrev || !cabSel) return null; const a = p.dispositivos.find(d => d.id === cabSel.origen), b = p.dispositivos.find(d => d.id === cabSel.destino); return a && b ? { ...cabSel, via: viaPrev, ruta: ruta(a, b, p, viaPrev) } : null }, [vd?.x, vd?.z, vd?.i, cabSel?.id]) // vista previa local, sin tocar el proyecto
  const tramos = p.cables.map(c => (cabPrev && c.id === cabPrev.id ? cabPrev : c)).map(c => ({ c, pts: tramoEnPiso(c, piso, p) })).filter((x): x is { c: typeof x.c; pts: [number, number, number][] } => !!x.pts).sort((a, b) => Number(a.c.id === sel || a.c.id === hv) - Number(b.c.id === sel || b.c.id === hv))
  const elegirCable = (e: React.MouseEvent, id: string) => { e.stopPropagation(); if (rutaEd && sel === id) return; const q = aM(e), tol = 11 / (vz.k * S)
    const ids = tramos.filter(t => t.c.id === id || distanciaTramo(t.pts, q.x, q.z) <= tol).map(t => t.c.id)
    if (ids.length <= 1) { setCandidatos(null); select(id) } else setCandidatos({ x: e.clientX, y: e.clientY, ids }) }
  const wifiUI = useStore(s => s.wifiUI), setWifiUI = useStore(s => s.setWifiUI), fallasW = useStore(s => s.fallas), tick = useStore(s => s.p)
  const mapaUrl = useMemo(() => { if (!capas.wifi) return ''; const m = mapaWifi(tick, fallasW, piso, wifiUI.banda); return mapaCanvas(m, paramsDe(tick).umbrales, wifiOp).toDataURL() }, [capas.wifi, tick, fallasW, piso, wifiUI.banda, wifiOp])
  const consultar = (e: React.MouseEvent) => { if (!wifiUI.consulta) return; e.stopPropagation(); const m = aM(e); if (m.x < 0 || m.z < 0 || m.x > W || m.z > D) return; setWifiUI({ punto: { piso, x: m.x, z: m.z }, consulta: false }) }
  const caso = (id: string) => sim.estado[id] && sim.estado[id] !== 'ok'
  const usados = new Set(p.dispositivos.map(tipoDe))
  const leyenda: TipoIcono[] = (['router', 'switch', 'ap', 'camara', 'pc', 'telefono', 'impresora', 'ups', 'rack'] as TipoIcono[]).filter(t => t === 'rack' || usados.has(t))
  const VW = Math.max(W * S + 130, 560), VH = D * S + 205
  dim.current = { VW, VH }
  const soloHerr = (editar && !!herramienta) || wifiUI.consulta // con una herramienta activa los cables no interceptan clics: se prioriza colocar/dibujar/medir

  const esc = !fijo && cs.w > 0 && cs.h > 0 ? Math.min(cs.w / VW, cs.h / VH) : 0 // escala del lienzo: cabe entero en el espacio libre, sin tope
  return <div style={fijo ? { padding: 20, position: 'relative' } : { padding: 20, position: 'relative', display: 'flex', flexDirection: 'column', height: '100%', boxSizing: 'border-box' }}>
    <div className="ctrl" style={{ position: 'static', marginBottom: 12 }}>
      {errVia && <div role="alert" className="warn" style={{ margin: '0 0 6px' }}>{errVia}</div>}
      <Barra>
        <Grupo t="Piso"><Seg items={pisos.map(n => ({ k: n, t: `Piso ${n}` }))} activo={k => k === piso} onPick={setPiso} /></Grupo>
        <Grupo t="Capas">
          <Tgl on={capas.cables} onClick={() => capa('cables')} icon={<Cable size={14} />} t="Cables" />
          <Tgl on={capas.wifi} onClick={() => capa('wifi')} icon={<Wifi size={14} />} t="WiFi" />
          <Tgl on={capas.etiquetas} onClick={() => capa('etiquetas')} icon={<Tag size={14} />} t="Etiquetas" />
        </Grupo>
        <Grupo t="Ajustes"><Desliz icon={<Wifi size={13} />} t="Intensidad" tip="Intensidad visual de la cobertura WiFi estimada" value={wifiOp} min={0.1} max={2} step={0.1} onChange={setWifiOp} off={!capas.wifi} /></Grupo>
        <Grupo t="Vista"><Tgl on={false} onClick={() => zoomPor(0.5, 0.5, 1 / 1.25)} icon={<ZoomOut size={14} />} t="" tip="Alejar (o rueda del mouse)" /><span style={{ fontSize: 12, minWidth: 38, textAlign: 'center' }}>{Math.round(vz.k * 100)}%</span><Tgl on={false} onClick={() => zoomPor(0.5, 0.5, 1.25)} icon={<ZoomIn size={14} />} t="" tip="Acercar (o rueda del mouse)" /><Tgl on={false} onClick={() => setVz({ k: 1, x: 0, y: 0 })} icon={<Maximize size={14} />} t="Ajustar" tip="Ver todo el lienzo. Arrastra el fondo para mover la vista." /></Grupo>
        <Grupo t="Lienzo"><Lienzo /></Grupo>
            <Grupo t="Edición"><BotonEditar /></Grupo>
      </Barra>
    </div>
    {capas.wifi && <PanelWifi />}
    <div style={fijo ? { display: 'flex', gap: 12, alignItems: 'flex-start' } : { display: 'flex', gap: 12, alignItems: 'stretch', flex: '1 1 0', minHeight: 380 }}>
    <PanelHerramientas arquitectura pista={herramienta === 'cable' ? 'Clic en el origen y luego en el destino (o usa el panel).' : herramienta === 'muro' || herramienta === 'ambiente' ? (trazo ? 'Clic para fijar el punto final.' : 'Clic para fijar el punto inicial.') : herramienta === 'puerta' || herramienta === 'ventana' ? 'Clic sobre un muro.' : undefined} />
    <div ref={caja} style={fijo ? { display: 'contents' } : { flex: 1, minWidth: 0, display: 'flex', justifyContent: 'center', alignItems: 'flex-start', overflow: 'hidden' }}>
    <svg ref={svgRef} onPointerDown={alPresionar} onPointerMove={mueve} onPointerUp={suelta} onClickCapture={consultar} onClick={clicPlano} viewBox={`${vz.x} ${vz.y} ${VW / vz.k} ${VH / vz.k}`} width={esc ? VW * esc : '100%'} height={esc ? VH * esc : undefined} style={{ flex: esc ? 'none' : 1, minWidth: 0, background: '#F4F5F7', touchAction: 'none', cursor: pan.current ? 'grabbing' : herramienta ? 'crosshair' : 'grab', borderRadius: 8, maxWidth: esc ? undefined : VW * 1.4 }}>
      <defs>
        <pattern id="rejilla" width={S} height={S} patternUnits="userSpaceOnUse"><path d={`M${S} 0H0V${S}`} fill="none" stroke="#E5E7EB" strokeWidth={0.7} /></pattern>
        <radialGradient id="wifi"><stop offset="0%" stopColor="#0E9F45" stopOpacity={0.62} /><stop offset="100%" stopColor="#0E9F45" stopOpacity={0.14} /></radialGradient>
      </defs>
      <text x={60} y={20} fontSize={15} fontWeight={800} fill={GRAF}>Planta · piso {piso}</text>
      <text x={60} y={35} fontSize={10} fill={editar ? '#EA580C' : '#71717A'} fontWeight={editar ? 700 : 400}>{editar ? (p.huella ? `Lienzo ${fm(W)} × ${fm(D)} m · ${fm(W * D)} m² · modo edición` : 'Planta tipo estimada · modo edición') : (p.huella ? `Lienzo ${fm(W)} × ${fm(D)} m (${fm(W * D)} m²) · medidas del usuario, no levantadas` : 'Planta tipo estimada · cotas y distancias no calibradas con plano real')}</text>
      <g transform="translate(60,64)">
        {/* piso y rejilla */}
        <rect width={W * S} height={D * S} fill={PISO} />{(() => { const ms = plantaDe(p, piso).muros; if (!ms.length) return null; const x0 = Math.min(...ms.flatMap(m => [m.x1, m.x2])), x1 = Math.max(...ms.flatMap(m => [m.x1, m.x2])), z0 = Math.min(...ms.flatMap(m => [m.z1, m.z2])), z1 = Math.max(...ms.flatMap(m => [m.z1, m.z2])); return (x0 > 0 || z0 > 0 || x1 < W || z1 < D) ? <g><rect width={W * S} height={D * S} fill="#E5E7EB" /><rect x={x0 * S} y={z0 * S} width={(x1 - x0) * S} height={(z1 - z0) * S} fill={PISO} /></g> : null })()}<rect width={W * S} height={D * S} fill="url(#rejilla)" />
        {/* cotas */}
        <g stroke="#71717A" strokeWidth={1} fill="#71717A" fontSize={10}>
          <line x1={0} y1={-16} x2={W * S} y2={-16} /><line x1={0} y1={-21} x2={0} y2={-11} /><line x1={W * S} y1={-21} x2={W * S} y2={-11} />
          <text x={W * S / 2 - 18} y={-20} stroke="none">{fm(W)} m</text>
          <line x1={-18} y1={0} x2={-18} y2={D * S} /><line x1={-23} y1={0} x2={-13} y2={0} /><line x1={-23} y1={D * S} x2={-13} y2={D * S} />
          <text transform={`translate(-24,${D * S / 2 + 16}) rotate(-90)`} stroke="none">{fm(D)} m</text>
        </g>
        <Arquitectura2D pl={plantaDe(p, piso)} S={S} f={f} editar={editar} sel={sel} onSelect={select} herr={!!herramienta || wifiUI.consulta || rutaEd} alto={altoInterior(p, piso)} />
        {trazo && hover && herramienta === 'muro' && (() => { const h = Math.abs(hover.x - trazo.x) >= Math.abs(hover.z - trazo.z); return <line x1={trazo.x * S} y1={trazo.z * S} x2={(h ? hover.x : trazo.x) * S} y2={(h ? trazo.z : hover.z) * S} stroke="#EA580C" strokeWidth={5} strokeDasharray="8 5" pointerEvents="none" /> })()}
        {trazo && hover && herramienta === 'ambiente' && <rect x={Math.min(trazo.x, hover.x) * S} y={Math.min(trazo.z, hover.z) * S} width={Math.abs(hover.x - trazo.x) * S} height={Math.abs(hover.z - trazo.z) * S} fill="#EA580C22" stroke="#EA580C" strokeWidth={2} strokeDasharray="6 4" pointerEvents="none" />}
        {/* cobertura WiFi */}
        {capas.wifi && mapaUrl && <image href={mapaUrl} x={0} y={0} width={W * S} height={D * S} preserveAspectRatio="none" opacity={0.62} pointerEvents="none" />}
        {wifiUI.consulta && wifiUI.punto && wifiUI.punto.piso === piso && <g pointerEvents="none"><circle cx={wifiUI.punto.x * S} cy={wifiUI.punto.z * S} r={7} fill="none" stroke="#292D32" strokeWidth={2} /><circle cx={wifiUI.punto.x * S} cy={wifiUI.punto.z * S} r={2} fill="#292D32" /></g>}
        {/* conos de cámaras */}
        {fin.filter(d => tipoDe(d) === 'camara').map(d => <polygon key={d.id} points={`${d.x * S},${d.z * S} ${(d.x - 1.4) * S},${(d.z - 2.8) * S} ${(d.x + 1.4) * S},${(d.z - 2.8) * S}`} fill="#EA580C" opacity={0.1} pointerEvents="none" />)}
        {capas.mobiliario && (p.mobiliario ?? []).filter(m => m.piso === piso).map(m => { const q = drag?.mob && drag.id === m.id ? { ...m, x: drag.x, z: drag.z } : m, h = huellaMueble(q), act = editar && herramienta === 'mobiliario', planta = m.tipo.startsWith('planta')
          return <g key={m.id} data-obj={act ? '' : undefined} data-mueble={m.id} pointerEvents={act ? 'auto' : 'none'} onPointerDown={e => iniciaMob(e, m.id, m.x, m.z)} onClick={() => act && select(m.id)} style={{ cursor: act ? 'grab' : 'default' }}>
            {planta ? <circle cx={q.x * S} cy={q.z * S} r={h.w * S / 2} fill="#9BC79B" stroke={sel === m.id ? '#EA580C' : '#4F8A52'} strokeWidth={sel === m.id ? 2.5 : 1} /> : <rect x={(q.x - h.w / 2) * S} y={(q.z - h.d / 2) * S} width={h.w * S} height={h.d * S} rx={2} fill={sel === m.id ? '#FED7AA' : '#EFE6D8'} stroke={sel === m.id ? '#EA580C' : '#B9A88F'} strokeWidth={sel === m.id ? 2.5 : 0.8} opacity={0.92} />}
          </g> })}
        {herramienta === 'mobiliario' && editar && mobPrev && mobPrev.piso === piso && (() => { const m = { id: '__p', tipo: mobTipo, piso, rot: mobRot, x: Math.round(mobPrev.x * 4) / 4, z: Math.round(mobPrev.z * 4) / 4 } as const, h = huellaMueble(m), av = advertencias(p, m)
          return <rect data-testid="mob-fantasma-2d" pointerEvents="none" x={(m.x - h.w / 2) * S} y={(m.z - h.d / 2) * S} width={h.w * S} height={h.d * S} rx={2} fill={av.length ? '#DC262655' : '#16A34A44'} stroke={av.length ? '#DC2626' : '#16A34A'} strokeWidth={1.5} strokeDasharray="5 3" /> })()}
        {/* cables */}
        {capas.cables && tramos.map(({ c, pts: tp }) => {
          const pts = tp.map(q => `${q[0] * S},${q[2] * S}`).join(' '), malo = bad.has(c.id), hot = sel === c.id || traza === c.id
          return <g key={c.id} opacity={traza && traza !== c.id && sel !== c.id ? 0.2 : 1} onPointerEnter={() => setHv(c.id)} onPointerLeave={() => setHv(null)}><polyline points={pts} fill="none" stroke="transparent" strokeWidth={22 / vz.k} strokeLinejoin="round" data-obj onClick={e => elegirCable(e, c.id)} onDoubleClick={rutaEd && hot ? e => nuevaVia(e, c) : undefined} style={{ cursor: rutaEd && hot ? 'copy' : 'pointer' }} pointerEvents={soloHerr || (rutaEd && !hot) ? 'none' : undefined} />{(hot || hv === c.id) && <polyline points={pts} fill="none" stroke="#EA580C" strokeOpacity={0.35} strokeWidth={9} strokeLinejoin="round" pointerEvents="none" />}<polyline points={pts} fill="none" stroke={malo ? '#DC2626' : COLOR[c.medio]} strokeWidth={hot || hv === c.id ? 4 : malo ? 3 : 1.2} strokeOpacity={malo || hot || hv === c.id ? 1 : 0.7} strokeLinejoin="round" pointerEvents="none" />
            {hot && [[c.ruta[0], 'O'], [c.ruta[c.ruta.length - 1], 'D']].filter(([q]) => pisoDeAltura((q as number[])[1], p) === piso).map(([q, l]) => <g key={l as string} pointerEvents="none"><circle cx={(q as number[])[0] * S} cy={(q as number[])[2] * S} r={9} fill="#FFFFFF" stroke="#EA580C" strokeWidth={2} /><text x={(q as number[])[0] * S} y={(q as number[])[2] * S + 3.5} textAnchor="middle" fontSize={10} fontWeight={700} fill="#292D32">{l as string}</text></g>)}
            {hot && !rutaEd && pisoDeAltura(c.ruta[0][1], p) === piso && c.via?.map(([x, z], i) => <rect key={i} pointerEvents="none" x={x * S - 4} y={z * S - 4} width={8} height={8} fill="#292D32" transform={`rotate(45 ${x * S} ${z * S})`} />)}
            {(hot || malo) && <text pointerEvents="none" x={tp[Math.max(0, tp.length - 3)][0] * S + (tp[Math.max(0, tp.length - 3)][0] > 18 ? -6 : 6)} y={tp[Math.max(0, tp.length - 3)][2] * S - 6} textAnchor={tp[Math.max(0, tp.length - 3)][0] > 18 ? 'end' : 'start'} fontSize={10 * Math.max(0.6, f)} fontWeight={700} fill={malo ? '#DC2626' : GRAF} stroke="#FFFFFF" strokeWidth={3} paintOrder="stroke">{c.id} · {largoPermanente(c).toFixed(1)} m</text>}</g>
        })}
        {herramienta === 'cable' && prevCon?.ok && prevCon.cable && (() => { const t = tramoEnPiso(prevCon.cable!, piso, p); return t ? <polyline data-testid="previa-2d" points={t.map(q => `${q[0] * S},${q[2] * S}`).join(' ')} fill="none" stroke={COLOR[prevCon.cable!.medio]} strokeWidth={3.5} strokeDasharray="8 5" strokeLinejoin="round" pointerEvents="none" /> : null })()}
        {herramienta === 'cable' && [conexion.origen, conexion.destino].map((id, k) => { const d = p.dispositivos.find(x => x.id === id); return d && d.piso === piso ? <circle key={k} cx={d.x * S} cy={d.z * S} r={20} fill="none" stroke={k ? '#2563EB' : '#16A34A'} strokeWidth={2.5} strokeDasharray="5 3" pointerEvents="none" /> : null })}
        {/* equipos finales */}
        {fin.map(d => {
          const t = tipoDe(d), q = pos(d.id, d.x, d.z), s = (t === 'ap' ? 26 : t === 'camara' ? 22 : t === 'pc' ? 18 : 17) * f, a = al[d.id]
          return <g key={d.id} data-obj onPointerDown={e => iniciaArrastre(e, d.id, false, d.x, d.z)} onClick={() => (herramienta === 'cable' ? elegirConexion(d.id) : select(d.id))} onPointerEnter={() => setHv(d.id)} onPointerLeave={() => setHv(null)} style={{ cursor: editar && !herramienta ? 'grab' : 'pointer' }}>
            <circle cx={q.x * S} cy={q.z * S} r={Math.max(s / 2 + 8, 16)} fill="transparent" />{hv === d.id && <circle cx={q.x * S} cy={q.z * S} r={s / 2 + 4} fill="#EA580C22" stroke="#EA580C" strokeWidth={1.5} strokeDasharray="3 2" pointerEvents="none" />}
            {(t === 'pc' || t === 'telefono') && <rect x={q.x * S - 0.6 * S} y={q.z * S - 0.26 * S} width={1.2 * S} height={0.62 * S} rx={2} fill="#D4D4D8" stroke={GRAF} strokeWidth={0.7} opacity={t === 'pc' ? 1 : 0} />}
            {t === 'pc' && <circle cx={q.x * S} cy={q.z * S + 0.66 * S} r={5.5 * f} fill="#71717A" stroke={GRAF} strokeWidth={0.6} />}
            {sel === d.id && <circle cx={q.x * S} cy={q.z * S} r={s / 2 + 5} fill="none" stroke="#EA580C" strokeWidth={2.2} />}
            {a && <circle cx={q.x * S} cy={q.z * S} r={s / 2 + 7} fill="none" stroke={a.e === 'no_cumple' ? '#DC2626' : '#CA8A04'} strokeWidth={2} strokeDasharray="4 3" />}
            <Icono tipo={t} x={q.x * S} y={q.z * S - (t === 'pc' ? 2 : 0)} size={s} titulo={`${d.id} · ${ETIQUETA_ICONO[t]}`} />
            {caso(d.id) && <g><circle cx={q.x * S + s / 2} cy={q.z * S - s / 2} r={6.5} fill="#DC2626" stroke="#fff" strokeWidth={1.2} /><text x={q.x * S + s / 2} y={q.z * S - s / 2 + 3.5} textAnchor="middle" fontSize={9} fontWeight={700} fill="#fff">✕</text></g>}
            {capas.etiquetas && <text pointerEvents="none" x={q.x * S} y={q.z * S + s / 2 + 11} textAnchor="middle" fontSize={8.5 * Math.max(0.6, f)} fill={GRAF} stroke="#FFFFFF" strokeWidth={2.5} paintOrder="stroke">{d.id}</text>}
          </g>
        })}
        {/* rack y equipos instalados */}
        {racksPiso.map(rack => { const q = pos(rack.id, rack.x, rack.z); return <g key={rack.id}>
          <g data-obj onPointerDown={e => iniciaArrastre(e, rack.id, true, rack.x, rack.z)} onClick={() => (herramienta === 'cable' ? elegirConexion(rack.id) : select(rack.id))} style={{ cursor: editar && !herramienta ? 'grab' : 'pointer' }}>
            {(sel === rack.id || rackSel === rack.id) && <rect x={q.x * S - 23 * f} y={q.z * S - 28 * f} width={46 * f} height={56 * f} rx={6} fill="none" stroke="#EA580C" strokeWidth={2.2} />}
            {al[rack.id] && <rect x={q.x * S - 26 * f} y={q.z * S - 31 * f} width={52 * f} height={62 * f} rx={8} fill="none" stroke={al[rack.id].e === 'no_cumple' ? '#DC2626' : '#CA8A04'} strokeWidth={2} strokeDasharray="4 3" />}
            <Icono tipo="rack" x={q.x * S} y={q.z * S} size={50 * f} titulo={`${rack.id} · ${rack.uTotal} U`} />
            <text x={q.x * S} y={q.z * S + 40 * f} textAnchor="middle" fontSize={9.5 * Math.max(0.6, f)} fontWeight={700} fill={GRAF}>{rack.id}</text>
          </g>
          {chipsDe(rack.id).map((c, i) => <g key={c.t} data-obj onClick={() => select(c.id)} style={{ cursor: 'pointer' }} transform={`translate(${q.x * S + 34 * f},${q.z * S + (-26 + i * 26) * f})`}>
            <Icono tipo={c.t} x={0} y={0} size={20 * f} titulo={ETIQUETA_ICONO[c.t]} /><text x={13 * f} y={3.5} fontSize={8 * Math.max(0.6, f)} fill={GRAF}>{ETIQUETA_ICONO[c.t].split(' ')[0]}{c.n > 1 ? `×${c.n}` : ''}</text></g>)}
        </g> })}
        {/* norte */}
        <g transform={`translate(${W * S + 50},20)`}><circle r={15} fill="#fff" stroke={GRAF} strokeWidth={1} /><polygon points="0,-12 4.5,4 0,1 -4.5,4" fill={GRAF} /><text y={-19} textAnchor="middle" fontSize={10} fontWeight={700}>N</text></g>
        {/* escala gráfica */}
        <g transform={`translate(0,${D * S + 24})`} fontSize={9.5} fill={GRAF}>
          {[0, 1, 2, 3, 4].map(i => <rect key={i} x={i * S} y={0} width={S} height={6} fill={i % 2 ? '#fff' : GRAF} stroke={GRAF} strokeWidth={0.8} />)}
          <text x={0} y={19}>0</text><text x={2.5 * S - 6} y={19}>2,5</text><text x={5 * S - 8} y={19}>5 m</text>
          <text x={6.4 * S} y={8} fill="#71717A">Escala gráfica · cobertura WiFi = estimación por distancia y obstáculos</text>
        </g>
        {/* leyenda */}
        <g transform={`translate(0,${D * S + 62})`}>
          <text x={0} y={0} fontSize={10} fontWeight={800} letterSpacing={1} fill="#71717A">LEYENDA</text>
          {leyenda.map((t, i) => <g key={t} transform={`translate(${(i % 5) * 150 + 12},${14 + Math.floor(i / 5) * 24})`}><Icono tipo={t} x={0} y={6} size={20} /><text x={18} y={10} fontSize={10.5} fill={GRAF}>{ETIQUETA_ICONO[t]}</text></g>)}
          <g transform={`translate(${5 * 150 + 8},6)`} fontSize={10}>
            {([['cat6', 'Cat 6'], ['cat6a', 'Cat 6A'], ['smf', 'Fibra SM'], ['mmf', 'Fibra MM']] as const).map(([m, n], i) => <g key={m} transform={`translate(0,${i * 14})`}><line x1={0} y1={0} x2={22} y2={0} stroke={COLOR[m]} strokeWidth={2.4} /><text x={28} y={3.5} fill={GRAF}>{n}</text></g>)}
            <g transform="translate(0,56)"><line x1={0} y1={0} x2={22} y2={0} stroke="#DC2626" strokeWidth={3} /><text x={28} y={3.5} fill="#DC2626">No cumple</text></g>
          </g>
        </g>
      </g>
        {rutaEd && cabSel && pisoDeAltura(cabSel.ruta[0][1], p) === piso && (cabPrev ?? cabSel).via?.map(([x, z], i) => <g key={i} data-obj data-testid={`via-${i}`} style={{ cursor: 'grab' }} onPointerDown={e => iniciaVia(e, i, x, z)} onClick={e => e.stopPropagation()} onDoubleClick={e => quitaVia(e, cabSel, i)}><circle cx={x * S} cy={z * S} r={14 / vz.k} fill="transparent" /><rect x={x * S - 6} y={z * S - 6} width={12} height={12} fill="#FFFFFF" stroke="#EA580C" strokeWidth={2.2} transform={`rotate(45 ${x * S} ${z * S})`} /><text pointerEvents="none" x={x * S} y={z * S + 3.2} textAnchor="middle" fontSize={8} fontWeight={700} fill="#292D32">{i + 1}</text></g>)}
    </svg>
    </div></div>
    <p className="note">Plano esquemático paramétrico{p.demo ? " (datos de demostración)" : ""}. Símbolos propios de NEXORA, no son marcas ni símbolos registrados de fabricantes. {p.huella ? "Medidas ingresadas por el usuario, no levantadas en terreno: no válidas para cumplimiento dimensional definitivo." : "Medidas no calibradas con plano real: no válidas para cumplimiento dimensional definitivo."} Colores de cables = convención gráfica del programa.</p>
  </div>
}
