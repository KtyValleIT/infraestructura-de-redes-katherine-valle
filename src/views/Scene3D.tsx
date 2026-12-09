import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls, Line, Html, Edges } from '@react-three/drei'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useStore } from '../store'
import { validar } from '../engine/validate'
import { modelo } from '../engine/catalog'
import { poeDemandaSwitch } from '../engine/calc'
import { ledsSwitch } from '../engine/simulacion'
import { useSim } from './useSim'
import { yPiso, focoPara } from './foco'
import type { Cable, PlantaPiso, Proyecto } from '../engine/types'
import { plantaDe, largoMuro, huellaDe } from '../engine/planta'

const H = 3, UH = 0.04445
export const COLOR: Record<string, string> = { cat5e: '#A39E94', cat6: '#C46B49', cat6a: '#849580', smf: '#D5BD91', mmf: '#9A8CC4', power: '#6B7F8C' }

// Presets de cámara reutilizables: 5 niveles de zoom sobre la MISMA escena.
const nivelCam = (nivel: number) => {
  const { p, explosion } = useStore.getState(), { w: W, d: D } = huellaDe(p)
  const k = Math.min(3, Math.max(0.35, Math.max(W, D) / 24)), cx = W / 2, cz = D / 2 // escala de las vistas generales con el lienzo
  const r = p.racks[0], rx = r?.x ?? 2, rz = r?.z ?? 2, ry = yPiso(r?.piso ?? 1, explosion)
  if (nivel >= 4 && r) {
    const sw = p.dispositivos.find(d => d.rackId && d.modeloId && modelo(d.modeloId).categoria === 'switch')
    const f = nivel === 4 ? focoPara(p, r.id, explosion) : sw ? focoPara(p, sw.id, explosion, 0.55) : null
    if (f) return f
  }
  if (nivel === 1) return { pos: [cx + 22 * k, 26 * k, cz + 27 * k], tgt: [cx, 3, cz] }
  if (nivel === 2) return { pos: [cx + 8 * k, 14 * k, cz + 19 * k], tgt: [cx, 1.5, cz] }
  return { pos: [rx + 4.5, ry + 2.0, rz + 5.5], tgt: [rx, ry + 0.7, rz] }
}
const V3 = (a: number[]) => new THREE.Vector3(a[0], a[1], a[2])
/** La cámara se anima SOLO al cambiar de nivel/foco (≈1,8 s) y luego se libera para que la rueda/arrastre del usuario funcionen. */
/** Plano invisible a la altura del piso que recoge el puntero mientras se arrastra un equipo o rack. */
function Arrastrar() {
  const { w: W, d: D } = huellaDe(useStore(s => s.p)), a = useStore(s => s.arrastre), setA = useStore(s => s.setArrastre), ex = useStore(s => s.explosion), activo = !!a
  useEffect(() => { if (!activo) return; const up = () => useStore.getState().soltar(); window.addEventListener('pointerup', up); return () => window.removeEventListener('pointerup', up) }, [activo])
  if (!a) return null
  return <mesh position={[W / 2, yPiso(a.piso, ex) + 0.02, D / 2]} rotation={[-Math.PI / 2, 0, 0]} onPointerMove={e => { const c = useStore.getState().arrastre; if (c) setA({ ...c, x: Math.min(W - 0.5, Math.max(0.5, e.point.x)), z: Math.min(D - 0.5, Math.max(0.5, e.point.z)), mov: true }) }}>
    <planeGeometry args={[300, 300]} /><meshBasicMaterial transparent opacity={0} depthWrite={false} /></mesh>
}
function Rig() {
  const nivel = useStore(s => s.nivel), foco = useStore(s => s.foco), explosion = useStore(s => (s.nivel >= 4 ? s.explosion : 0))
  const { camera, gl } = useThree(); const c = useRef<any>(null), t = useRef(0), primera = useRef(true)
  if (typeof location !== 'undefined' && location.search.includes('diag')) (window as any).__gl = gl // ?diag: expone el renderer para medir rendimiento
  const key = foco ? JSON.stringify(foco) : `n${nivel}:${explosion}`
  useEffect(() => { t.current = 0 }, [key])
  useFrame((_, dt) => {
    if (!c.current) return
    c.current.enabled = !useStore.getState().arrastre
    const n = foco ?? nivelCam(nivel)
    if (primera.current) { primera.current = false; camera.position.copy(V3(n.pos)); c.current.target.copy(V3(n.tgt)); c.current.update(); return }
    if (t.current > 1.8) return
    t.current += dt
    const k = 1 - Math.exp(-5 * dt)
    camera.position.lerp(V3(n.pos), k); c.current.target.lerp(V3(n.tgt), k); c.current.update()
  })
  return <OrbitControls ref={c} makeDefault enableDamping dampingFactor={0.12} zoomSpeed={1.1} minDistance={0.25} maxDistance={90} maxPolarAngle={Math.PI / 2.05} />
}
/** Cobertura WiFi ESTIMADA (radial idealizada): mapa de calor en el piso + anillos + cúpula truncada al piso. Se dibuja dentro del grupo del AP (x,z locales = 0). */
const WIFI = '#0E9F45', WIFI_OSC = '#0A6B2E'
let _tex: THREE.CanvasTexture | null = null
const wifiTex = () => {
  if (_tex) return _tex
  const c = document.createElement('canvas'); c.width = c.height = 256
  const g = c.getContext('2d')!, gr = g.createRadialGradient(128, 128, 0, 128, 128, 128)
  gr.addColorStop(0, 'rgba(14,159,69,0.95)'); gr.addColorStop(0.5, 'rgba(14,159,69,0.62)'); gr.addColorStop(1, 'rgba(14,159,69,0)')
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256); _tex = new THREE.CanvasTexture(c); return _tex
}
const ALTO_AP = 2.85
function Cobertura() {
  const R = 8.25, tex = useMemo(wifiTex, []), k = useStore(s => s.wifiOp), c1 = Math.min(1, k * 0.85)
  return <group>
    <mesh position={[0, 0.03 - 0, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}><planeGeometry args={[R * 2, R * 2]} /><meshBasicMaterial map={tex} transparent opacity={c1} depthWrite={false} /></mesh>
    {[R, R * 0.55].map((r, i) => <mesh key={r} position={[0, ALTO_AP, 0]} scale={[1, ALTO_AP / r, 1]} raycast={() => null}><sphereGeometry args={[r, 48, 20, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2]} /><meshBasicMaterial color={WIFI} transparent opacity={Math.min(0.55, (i ? 0.14 : 0.09) * k)} side={THREE.DoubleSide} depthWrite={false} /></mesh>)}
  </group>
}
const Muro = ({ a, b, h = H, y0 = 0, op, vidrio }: { a: [number, number]; b: [number, number]; h?: number; y0?: number; op: number; vidrio?: boolean }) => {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), ang = Math.atan2(b[1] - a[1], b[0] - a[0])
  if (L < 0.01 || h < 0.01) return null
  return <mesh position={[(a[0] + b[0]) / 2, y0 + h / 2, (a[1] + b[1]) / 2]} rotation={[0, -ang, 0]} castShadow>
    <boxGeometry args={[L, h, 0.15]} /><meshStandardMaterial color={vidrio ? '#BFD3D0' : '#FAF9F6'} emissive={vidrio ? '#000' : '#FAF9F6'} emissiveIntensity={vidrio ? 0 : 0.25} transparent opacity={op} depthWrite={!vidrio} /></mesh>
}
/** Muro del modelo de planta con sus puertas (dintel) y ventanas (antepecho + vidrio + dintel). */
function MuroPlanta({ m, abs, op }: { m: PlantaPiso['muros'][0]; abs: PlantaPiso['aberturas']; op: number }) {
  const L = largoMuro(m), ux = (m.x2 - m.x1) / L, uz = (m.z2 - m.z1) / L, P = (t: number): [number, number] => [m.x1 + ux * t, m.z1 + uz * t]
  const base = m.tipo === 'vidrio' ? 0.2 : m.tipo === 'interior' ? Math.min(op, 0.55) : op, vid = m.tipo === 'vidrio'
  const sorted = [...abs].sort((x, y) => x.pos - y.pos); const out: React.ReactNode[] = []; let t = 0
  sorted.forEach(a => {
    out.push(<Muro key={`s${a.id}`} a={P(t)} b={P(a.pos)} op={base} vidrio={vid} />)
    if (a.tipo === 'puerta') out.push(<Muro key={`d${a.id}`} a={P(a.pos)} b={P(a.pos + a.ancho)} y0={2.1} h={H - 2.1} op={base} vidrio={vid} />)
    else out.push(<Muro key={`i${a.id}`} a={P(a.pos)} b={P(a.pos + a.ancho)} h={0.9} op={base} vidrio={vid} />, <Muro key={`v${a.id}`} a={P(a.pos)} b={P(a.pos + a.ancho)} y0={0.9} h={1.2} op={0.2} vidrio />, <Muro key={`t${a.id}`} a={P(a.pos)} b={P(a.pos + a.ancho)} y0={2.1} h={H - 2.1} op={base} vidrio={vid} />)
    t = a.pos + a.ancho
  })
  out.push(<Muro key="fin" a={P(t)} b={P(L)} op={base} vidrio={vid} />)
  return <>{out}</>
}
function Piso({ n, p }: { n: number; p: Proyecto }) {
  const { w: W, d: D } = huellaDe(p)
  const { explosion, capas, piso, select, editar, herramienta, colocar, arrastre, setArrastre, hover, setHover } = useStore(); const sim = useSim(); const y = yPiso(n, explosion)
  const op = capas.xray || capas.auditoria ? 0.15 : 1
  const al = useAlertas(), pl = plantaDe(p, n)
  const edif = pl.muros.length ? { x0: Math.min(...pl.muros.flatMap(m => [m.x1, m.x2])), x1: Math.max(...pl.muros.flatMap(m => [m.x1, m.x2])), z0: Math.min(...pl.muros.flatMap(m => [m.z1, m.z2])), z1: Math.max(...pl.muros.flatMap(m => [m.z1, m.z2])) } : { x0: 0, x1: W, z0: 0, z1: D }
  const devs = p.dispositivos.filter(d => d.piso === n && !d.rackId && (!capas.auditoria || al[d.id]))
  return <group position={[0, y, 0]}>
    <mesh position={[W / 2, -0.07, D / 2]} receiveShadow onClick={e => { if (editar && herramienta) { e.stopPropagation(); colocar(n, e.point.x, e.point.z) } }}><boxGeometry args={[W, 0.06, D]} /><meshStandardMaterial color="#E3DAC8" /></mesh>
    <mesh position={[(edif.x0 + edif.x1) / 2, -0.05, (edif.z0 + edif.z1) / 2]} receiveShadow onClick={e => { if (editar && herramienta) { e.stopPropagation(); colocar(n, e.point.x, e.point.z) } }}><boxGeometry args={[Math.max(0.1, edif.x1 - edif.x0), 0.1, Math.max(0.1, edif.z1 - edif.z0)]} /><meshStandardMaterial color={n === 1 ? '#C9B79A' : '#D8C9AF'} /></mesh>
    {pl.muros.map(m => <MuroPlanta key={m.id} m={m} abs={pl.aberturas.filter(x => x.muroId === m.id)} op={op} />)}
    {n !== piso && <></>}
    {devs.map(d => {
      const m = d.modeloId ? modelo(d.modeloId) : null
      const ap = m?.categoria === 'ap'
      const q = arrastre?.id === d.id && arrastre.mov ? arrastre : d
      return <group key={d.id} position={[q.x, 0, q.z]} onClick={e => { e.stopPropagation(); select(d.id) }} onPointerOver={e => { e.stopPropagation(); setHover(d.id); document.body.style.cursor = 'pointer' }} onPointerOut={() => { setHover(null); document.body.style.cursor = '' }} onPointerDown={e => { if (!editar || herramienta) return; e.stopPropagation(); setArrastre({ id: d.id, rack: false, piso: n, x: d.x, z: d.z, mov: false }) }}>
        {(() => { const h = ap ? { p: [0, 2.85, 0], s: [0.45, 0.2, 0.45] } : d.id.includes('CAM') ? { p: [0, 2.5, 0], s: [0.36, 0.42, 0.36] } : { p: [0, 0.59, 0.24], s: [1.3, 1.18, 1.1] } // ajustada al equipo real + margen pequeño
          return <mesh position={h.p as [number, number, number]} userData={{ dev: true }}><boxGeometry args={h.s as [number, number, number]} /><meshBasicMaterial transparent opacity={0} depthWrite={false} />{hover === d.id && <Edges color="#C46B49" raycast={() => null} />}</mesh> })()}
        {!ap && !d.id.includes('CAM') && <>
          <mesh position={[0, 0.72, 0]} castShadow><boxGeometry args={[1.2, 0.05, 0.6]} /><meshStandardMaterial color="#E0C9A0" /></mesh>
          <mesh position={[0, 0.95, -0.1]}><boxGeometry args={[0.5, 0.3, 0.03]} /><meshStandardMaterial color="#252923" /></mesh>
          <mesh position={[0, 0.36, 0.55]}><boxGeometry args={[0.45, 0.05, 0.45]} /><meshStandardMaterial color="#849580" /></mesh></>}
        {d.id.includes('CAM') && <mesh position={[0, 2.5, 0]}><cylinderGeometry args={[0.07, 0.1, 0.18]} /><meshStandardMaterial color="#252923" /></mesh>}
        {ap && <mesh position={[0, 2.85, 0]}><cylinderGeometry args={[0.16, 0.16, 0.04]} /><meshStandardMaterial color="#FAF9F6" /></mesh>}
        {al[d.id] && <group position={[0, 1.9, 0]}><Badge a={al[d.id]} /></group>}
        {sim.estado[d.id] && sim.estado[d.id] !== 'ok' && <mesh position={[0, 1.6, 0]}><sphereGeometry args={[0.18]} /><meshBasicMaterial color="#B3321F" /></mesh>}
        {capas.etiquetas && <Html position={[0, 1.4, 0]} center distanceFactor={14} style={{ pointerEvents: 'none' }}><div style={{ pointerEvents: 'none', fontSize: 10, background: '#FAF9F6', padding: '1px 4px', borderRadius: 4 }}>{d.id}</div></Html>}
        {ap && capas.wifi && <Cobertura />}
      </group>
    })}
  </group>
}
export const useAlertas = () => {
  const p = useStore(s => s.p)
  return useMemo(() => { const m: Record<string, { e: 'no_cumple' | 'advertencia'; txt: string }> = {}
    validar(p).filter(h => h.estado === 'no_cumple' || h.estado === 'advertencia').forEach(h => {
      const prev = m[h.elemento]; if (prev?.e === 'no_cumple' && h.estado !== 'no_cumple') return
      m[h.elemento] = { e: h.estado as 'no_cumple' | 'advertencia', txt: `${h.estado === 'no_cumple' ? '✕' : '▲'} ${h.codigo}${h.calculado !== null && h.limite !== null ? ` ${h.calculado}/${h.limite} ${h.unidad}` : ''}` } })
    return m }, [p])
}
const AL = { no_cumple: '#B3321F', advertencia: '#C98A12' }
const Badge = ({ a, y = 0 }: { a?: { e: 'no_cumple' | 'advertencia'; txt: string }; y?: number }) => a ? <Html position={[0, y, 0]} center zIndexRange={[20, 0]}><div style={{ background: AL[a.e], color: '#fff', fontSize: 11, padding: '1px 6px', borderRadius: 8, whiteSpace: 'nowrap', fontWeight: 700 }}>{a.txt}</div></Html> : null
const cableColor = (c: Cable, bad: Set<string>) => (bad.has(c.id) ? '#B3321F' : COLOR[c.medio])
function Pulso({ pts }: { pts: THREE.Vector3[] }) {
  const ref = useRef<THREE.Mesh>(null); const curve = useMemo(() => new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.05), [pts])
  useFrame(({ clock }) => ref.current?.position.copy(curve.getPoint((clock.elapsedTime * 0.25) % 1)))
  return <mesh ref={ref}><sphereGeometry args={[0.12]} /><meshBasicMaterial color="#fff6c0" /></mesh>
}
function Cables({ p }: { p: Proyecto }) {
  const { explosion, capas, sel, traza, select, ver3d, hover, setHover } = useStore()
  const bad = useMemo(() => new Set(validar(p).filter(h => h.estado === 'no_cumple').map(h => h.elemento)), [p])
  if (!capas.cables) return null
  return <>{p.cables.filter(c => !capas.auditoria || bad.has(c.id)).filter(c => !ver3d.length || [c.origen, c.destino].every(i => ver3d.includes(p.dispositivos.find(d => d.id === i)?.piso ?? 0))).map(c => {
    const pa = p.dispositivos.find(d => d.id === c.origen)!, pb = p.dispositivos.find(d => d.id === c.destino)!
    const pts = c.ruta.map((q, i) => { const piso = i < 4 ? pa.piso : pb.piso; const yy = q[1] - (piso - 1) * H; return new THREE.Vector3(q[0], yy + yPiso(i < 4 ? pa.piso : pb.piso, explosion), q[2]) })
    const hot = sel === c.id || traza === c.origen || hover === c.id
    return <group key={c.id}>
      <Line points={pts} color={cableColor(c, bad)} lineWidth={hot ? 5 : bad.has(c.id) ? 3 : 1.4} raycast={() => null} />
      <Line points={pts} color="#000" transparent opacity={0} depthWrite={false} lineWidth={18} userData={{ cableId: c.id }} onClick={e => { e.stopPropagation(); const ids: string[] = []; for (const i of e.intersections) { if (i.object.userData?.dev) break; const k = i.object.userData?.cableId; if (k && !ids.includes(k)) ids.push(k) }
        if (ids.length > 1) useStore.getState().setCandidatos({ x: e.nativeEvent.clientX, y: e.nativeEvent.clientY, ids }); else { useStore.getState().setCandidatos(null); select(c.id) } }} onPointerOver={e => { e.stopPropagation(); setHover(c.id); document.body.style.cursor = 'pointer' }} onPointerOut={() => { setHover(null); document.body.style.cursor = '' }} />
      {traza === c.origen && <Pulso pts={pts} />}
    </group>
  })}</>
}
function Rack({ p }: { p: Proyecto }) { return <>{p.racks.map(r => <RackUno key={r.id} p={p} r={r} />)}</> }
function RackUno({ p, r }: { p: Proyecto; r: Proyecto['racks'][0] }) {
  const { select, sel, explosion, editar, herramienta, arrastre, setArrastre } = useStore(); const h = r.uTotal * UH, al = useAlertas()[r.id]
  const q = arrastre?.id === r.id && arrastre.mov ? arrastre : r
  const ds = p.dispositivos.filter(d => d.rackId === r.id)
  return <group position={[q.x, yPiso(r.piso, explosion), q.z]}>
    <mesh position={[0, h / 2 + 0.05, 0]} onClick={e => { e.stopPropagation(); select(r.id) }} onPointerDown={e => { if (!editar || herramienta) return; e.stopPropagation(); setArrastre({ id: r.id, rack: true, piso: r.piso, x: r.x, z: r.z, mov: false }) }}>
      <boxGeometry args={[0.62, h + 0.1, 0.65]} /><meshStandardMaterial color={al ? AL[al.e] : '#FAF9F6'} transparent opacity={al ? 0.28 : 0.07} depthWrite={false} /><Edges color={al ? AL[al.e] : '#252923'} /></mesh>
    <group position={[0, h + 0.2, 0]}><Badge a={al} /></group>
    {Array.from({ length: r.uTotal }, (_, i) => <mesh key={i} position={[0.29, 0.05 + (i + 0.5) * UH, 0.33]}><boxGeometry args={[0.02, 0.002, 0.002]} /><meshBasicMaterial color="#D5BD91" /></mesh>)}
    {ds.map(d => <Equipo key={d.id} d={d} p={p} sel={sel === d.id} />)}
  </group>
}
function Equipo({ d, p, sel }: { d: Proyecto['dispositivos'][0]; p: Proyecto; sel: boolean }) {
  const m = modelo(d.modeloId), { select, fallas } = useStore(), sim = useSim()
  const hovered = useStore(s => s.hover === d.id)
  const detalle = useStore(s => s.nivel >= 4 || !!s.foco || s.sel === d.id || !!s.sel?.startsWith(d.id + '-p')) // puertos y LED solo cuando se ven (ahorra cientos de llamadas de dibujo)
  const leds = m.categoria === 'switch' ? ledsSwitch(p, sim, fallas, d.id) : []
  const encendido = sim.infraUp[d.id] ?? !fallas.off.includes(d.id), al = useAlertas()[d.id]; const hh = m.u * UH - 0.004
  const y = 0.05 + ((d.uPos ?? 1) - 1) * UH + hh / 2
  const col = m.categoria === 'ups' ? '#3b3f38' : m.categoria === 'patch' ? '#A39E94' : m.categoria === 'switch' ? '#E6D7C8' : '#C9C3B6'
  const poe = m.categoria === 'switch' ? poeDemandaSwitch(p, d.id) : 0
  const ports = detalle && (m.categoria === 'switch' || m.categoria === 'patch') ? m.puertos : 0
  return <group position={[0, y, 0.1]}>
    <mesh onClick={e => { e.stopPropagation(); select(d.id) }} onPointerOver={e => { e.stopPropagation(); useStore.getState().setHover(d.id); document.body.style.cursor = 'pointer' }} onPointerOut={() => { useStore.getState().setHover(null); document.body.style.cursor = '' }}><boxGeometry args={[0.6, hh, 0.45]} /><meshStandardMaterial color={col} emissive={al ? AL[al.e] : sel || hovered ? '#C46B49' : '#000'} emissiveIntensity={al ? 0.7 : sel || hovered ? 0.4 : 0} /></mesh>
    <group position={[0, hh * 0.9 + 0.02, 0.3]}><Badge a={al} /></group>
    {Array.from({ length: ports }, (_, i) => {
      const row = i % 2, col2 = Math.floor(i / 2), x = -0.25 + col2 * (0.5 / Math.max(1, ports / 2)) * 1
      const st = m.categoria === 'switch' ? leds[i] : 'off', used = st !== 'off' && st !== undefined
      return <group key={i} position={[x, row ? -hh * 0.18 : hh * 0.12, 0.226]} onClick={e => { e.stopPropagation(); select(`${d.id}-p${i + 1}`) }}>
        <mesh><boxGeometry args={[0.014, 0.011, 0.004]} /><meshStandardMaterial color="#111" /></mesh>
        {m.categoria === 'switch' && <mesh position={[0, 0.009, 0.003]}><boxGeometry args={[0.004, 0.003, 0.002]} />
          <meshStandardMaterial color={used ? (st === 'poe' ? '#E0A800' : '#2ecc71') : '#222'} emissive={used ? (st === 'poe' ? '#E0A800' : '#2ecc71') : '#000'} emissiveIntensity={used ? 2 : 0} /></mesh>}
      </group>
    })}
    {m.categoria !== 'patch' && m.categoria !== 'organizador' && <mesh position={[-0.28, hh * 0.3, 0.226]}><boxGeometry args={[0.01, 0.01, 0.004]} /><meshStandardMaterial color={encendido ? '#2ecc71' : '#222'} emissive={encendido ? '#2ecc71' : '#000'} emissiveIntensity={encendido ? 2 : 0} /></mesh>}
    <Html position={[0.36, 0, 0.25]} distanceFactor={0.9}><div style={{ fontSize: 9, whiteSpace: 'nowrap', background: '#FAF9F6cc', padding: '0 3px' }}>{d.id}</div></Html>
  </group>
}
/** Crea el renderer con antialias y, si el navegador no logra el contexto WebGL, reintenta con opciones más livianas (sin antialias, bajo consumo). */
const LIVIANO = typeof location !== 'undefined' && new URLSearchParams(location.search).has('liviano') // ?liviano=1: sin sombras ni antialias, para equipos con GPU justa
const crearRenderer = (d: any) => {
  if (LIVIANO) return new THREE.WebGLRenderer({ canvas: d.canvas, antialias: false, alpha: true, powerPreference: 'low-power', preserveDrawingBuffer: true })
  try { return new THREE.WebGLRenderer({ ...d, preserveDrawingBuffer: true }) }
  catch (e) { console.warn('WebGL: reintento con opciones livianas', e); return new THREE.WebGLRenderer({ canvas: d.canvas, antialias: false, alpha: true, powerPreference: 'low-power', preserveDrawingBuffer: true }) }
}
export default function Scene3D() {
  const p = useStore(s => s.p), piso = useStore(s => s.piso), n0 = nivelCam(useStore.getState().nivel)
  const nivel = useStore(s => s.nivel), explosion = useStore(s => s.explosion), ver3d = useStore(s => s.ver3d)
  // Al acercarse a la sala/rack se ocultan los pisos superiores (no se puede entrar a la sala con una losa encima).
  const pisos = Array.from({ length: Math.max(...p.dispositivos.map(d => d.piso), 1) }, (_, i) => i + 1).filter(n => ver3d.length ? ver3d.includes(n) : (nivel < 3 || n <= (p.racks[0]?.piso ?? 1) || explosion > 0.5))
  return <Canvas shadows={!LIVIANO} gl={crearRenderer} camera={{ position: n0.pos as [number, number, number], fov: 40 }} style={{ background: '#F5F2EB' }}>
    <ambientLight intensity={1.15} /><directionalLight position={[20, 30, 10]} intensity={1.2} castShadow />
    <mesh position={[huellaDe(p).w / 2, -0.2, huellaDe(p).d / 2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow><planeGeometry args={[Math.max(120, Math.max(huellaDe(p).w, huellaDe(p).d) * 3), Math.max(120, Math.max(huellaDe(p).w, huellaDe(p).d) * 3)]} /><meshStandardMaterial color="#EFE8DA" /></mesh>
    {pisos.map(n => <Piso key={n} n={n} p={p} />)}
    {(!ver3d.length || p.racks.some(r => ver3d.includes(r.piso))) && <Rack p={p} />}<Cables p={p} /><Arrastrar /><Rig />
    <Html position={[0, 0, 0]}><span /></Html>
  </Canvas>
}
