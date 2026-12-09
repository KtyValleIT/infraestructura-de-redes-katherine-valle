import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { mapaWifi, paramsDe, radioAbierto } from '../engine/wifi'
import { mapaCanvas } from './mapaWifi'
import { OrbitControls, Line, Html, Edges } from '@react-three/drei'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useStore } from '../store'
import { validar } from '../engine/validate'
import { modelo } from '../engine/catalog'
import { poeDemandaSwitch } from '../engine/calc'
import { ledsSwitch } from '../engine/simulacion'
import { useSim } from './useSim'
import { yPiso, focoPara, inspeccionaRack, idPuerto } from './foco'
import type { Cable, PlantaPiso, Proyecto } from '../engine/types'
import { pisoDeAltura } from '../engine/vistaPiso'
import { useConexionPrevia } from './Conexion'
import { plantaDe, largoMuro, huellaDe } from '../engine/planta'
import { altoInterior, altoMuro, cotaPiso } from '../engine/alturas'
import { espesorVisual } from '../engine/wifi'

const UH = 0.04445
export const COLOR: Record<string, string> = { cat5e: '#71717A', cat6: '#2563EB', cat6a: '#0F766E', smf: '#7C3AED', mmf: '#C026D3', power: '#52525B' }

// Presets de cámara reutilizables: 5 niveles de zoom sobre la MISMA escena.
const nivelCam = (nivel: number) => {
  const { p, explosion } = useStore.getState(), { w: W, d: D } = huellaDe(p)
  const k = Math.min(3, Math.max(0.35, Math.max(W, D) / 24)), cx = W / 2, cz = D / 2 // escala de las vistas generales con el lienzo
  const r = p.racks[0], rx = r?.x ?? 2, rz = r?.z ?? 2, ry = yPiso(p, r?.piso ?? 1, explosion)
  if (nivel >= 4 && r) {
    const sw = p.dispositivos.find(d => d.rackId && d.modeloId && modelo(d.modeloId).categoria === 'switch')
    const sp = useStore.getState().sel, f = nivel === 4 ? focoPara(p, r.id, explosion) : (sp && idPuerto(sp) ? focoPara(p, sp, explosion, 0.5) : null) ?? (sw ? focoPara(p, sw.id, explosion, 0.55) : null)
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
  const pp = useStore(s => s.p), { w: W, d: D } = huellaDe(pp), a = useStore(s => s.arrastre), setA = useStore(s => s.setArrastre), ex = useStore(s => s.explosion), activo = !!a
  useEffect(() => { if (!activo) return; const up = () => useStore.getState().soltar(); window.addEventListener('pointerup', up); return () => window.removeEventListener('pointerup', up) }, [activo])
  if (!a) return null
  return <mesh position={[W / 2, yPiso(pp, a.piso, ex) + 0.02, D / 2]} rotation={[-Math.PI / 2, 0, 0]} onPointerMove={e => { const c = useStore.getState().arrastre; if (c) setA({ ...c, x: Math.min(W - 0.5, Math.max(0.5, e.point.x)), z: Math.min(D - 0.5, Math.max(0.5, e.point.z)), mov: true }) }}>
    <planeGeometry args={[300, 300]} /><meshBasicMaterial transparent opacity={0} depthWrite={false} /></mesh>
}
function Rig() {
  const nivel = useStore(s => s.nivel), foco = useStore(s => s.foco), explosion = useStore(s => (s.nivel >= 4 ? s.explosion : 0)), pSel = useStore(s => (s.nivel >= 5 && idPuerto(s.sel ?? '') ? s.sel : ''))
  const { camera, gl } = useThree(); const c = useRef<any>(null), t = useRef(0), primera = useRef(true)
  if (typeof location !== 'undefined' && location.search.includes('diag')) (window as any).__gl = gl // ?diag: expone el renderer para medir rendimiento
  const key = foco ? JSON.stringify(foco) : `n${nivel}:${explosion}:${pSel}`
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
/** Volúmenes 3D: hemisferios con el alcance en espacio libre (sin muros) de los niveles aceptable y fuerte del modelo. El efecto de los muros se ve en el mapa del piso. */
function Cobertura({ ra, rf, ya }: { ra: number; rf: number; ya: number }) {
  const k = useStore(s => s.wifiUI.opVol), ALTO_AP = ya
  return <group>{[[ra, 0.07], [rf, 0.12]].map(([r, o], i) => <mesh key={i} position={[0, ALTO_AP, 0]} scale={[1, ALTO_AP / r, 1]} raycast={() => null}><sphereGeometry args={[r, 48, 20, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2]} /><meshBasicMaterial color={i ? '#2E9E5B' : '#A7C957'} transparent opacity={Math.min(0.3, o * k)} depthWrite={false} side={THREE.FrontSide} /></mesh>)}</group>
}
/** Mapa de intensidad estimada sobre el piso (misma imagen que el plano 2D). */
function MapaPiso({ n, W, D }: { n: number; W: number; D: number }) {
  const p = useStore(s => s.p), f = useStore(s => s.fallas), b = useStore(s => s.wifiUI.banda), k = useStore(s => s.wifiOp)
  const tex = useMemo(() => { const t = new THREE.CanvasTexture(mapaCanvas(mapaWifi(p, f, n, b), paramsDe(p).umbrales, k)); t.colorSpace = THREE.SRGBColorSpace; return t }, [p, f, n, b, k])
  return <mesh position={[W / 2, 0.035, D / 2]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}><planeGeometry args={[W, D]} /><meshBasicMaterial map={tex} transparent depthWrite={false} /></mesh>
}
const Muro = ({ a, b, h, y0 = 0, op, vidrio, esp = 0.15, onClick }: { a: [number, number]; b: [number, number]; h: number; y0?: number; op: number; vidrio?: boolean; esp?: number; onClick?: () => void }) => {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), ang = Math.atan2(b[1] - a[1], b[0] - a[0])
  if (L < 0.01 || h < 0.01) return null
  return <mesh position={[(a[0] + b[0]) / 2, y0 + h / 2, (a[1] + b[1]) / 2]} rotation={[0, -ang, 0]} castShadow onClick={onClick ? e => { e.stopPropagation(); onClick() } : undefined}>
    <boxGeometry args={[L, h, esp]} /><meshStandardMaterial color={vidrio ? '#BFD3D0' : '#FFFFFF'} emissive={vidrio ? '#000' : '#FFFFFF'} emissiveIntensity={vidrio ? 0 : 0.25} transparent opacity={op} depthWrite={!vidrio} /></mesh>
}
/** Muro del modelo de planta con sus puertas (dintel) y ventanas (antepecho + vidrio + dintel). */
function MuroPlanta({ m, abs, op, alt }: { m: PlantaPiso['muros'][0]; abs: PlantaPiso['aberturas']; op: number; alt: number }) {
  const sel = useStore(s => s.select), esp = espesorVisual(m), hm = Math.min(m.alto ?? alt, alt), tope = Math.min(hm, alt) // altura propia del muro (media altura) acotada a la del piso
  const click = () => { const st = useStore.getState(); if (!(st.editar && st.herramienta)) sel(m.id) }
  const L = largoMuro(m), ux = (m.x2 - m.x1) / L, uz = (m.z2 - m.z1) / L, P = (t: number): [number, number] => [m.x1 + ux * t, m.z1 + uz * t]
  const base = m.tipo === 'vidrio' ? 0.2 : m.tipo === 'interior' ? Math.min(op, 0.55) : op, vid = m.tipo === 'vidrio'
  const sorted = [...abs].sort((x, y) => x.pos - y.pos); const out: React.ReactNode[] = []; let t = 0
  sorted.forEach(a => {
    out.push(<Muro key={`s${a.id}`} a={P(t)} b={P(a.pos)} h={hm} op={base} vidrio={vid} esp={esp} onClick={click} />)
    if (a.tipo === 'puerta') out.push(<Muro key={`d${a.id}`} a={P(a.pos)} b={P(a.pos + a.ancho)} y0={Math.min(2.1, tope)} h={Math.max(0, hm - 2.1)} op={base} vidrio={vid} esp={esp} onClick={click} />)
    else out.push(<Muro key={`i${a.id}`} a={P(a.pos)} b={P(a.pos + a.ancho)} h={Math.min(0.9, hm)} op={base} vidrio={vid} esp={esp} onClick={click} />, <Muro key={`v${a.id}`} a={P(a.pos)} b={P(a.pos + a.ancho)} y0={0.9} h={Math.max(0, Math.min(1.2, hm - 0.9))} op={0.2} vidrio esp={esp} onClick={click} />, <Muro key={`t${a.id}`} a={P(a.pos)} b={P(a.pos + a.ancho)} y0={2.1} h={Math.max(0, hm - 2.1)} op={base} vidrio={vid} esp={esp} onClick={click} />)
    t = a.pos + a.ancho
  })
  out.push(<Muro key="fin" a={P(t)} b={P(L)} h={hm} op={base} vidrio={vid} esp={esp} onClick={click} />)
  return <>{out}</>
}
function Piso({ n, p }: { n: number; p: Proyecto }) {
  const { w: W, d: D } = huellaDe(p)
  const { explosion, capas, piso, select, editar, herramienta, colocar, arrastre, setArrastre, hover, setHover } = useStore(); const sim = useSim(); const y = yPiso(p, n, explosion), alt = altoInterior(p, n)
  const op = capas.xray || capas.auditoria ? 0.15 : 1
  const al = useAlertas(), pl = plantaDe(p, n)
  const edif = pl.muros.length ? { x0: Math.min(...pl.muros.flatMap(m => [m.x1, m.x2])), x1: Math.max(...pl.muros.flatMap(m => [m.x1, m.x2])), z0: Math.min(...pl.muros.flatMap(m => [m.z1, m.z2])), z1: Math.max(...pl.muros.flatMap(m => [m.z1, m.z2])) } : { x0: 0, x1: W, z0: 0, z1: D }
  const devs = p.dispositivos.filter(d => d.piso === n && !d.rackId && (!capas.auditoria || al[d.id]))
  const enRack = useStore(s => inspeccionaRack(s.p, s.sel, s.nivel)), vol = useStore(s => s.wifiUI.vol), fallasW = useStore(s => s.fallas), banda = useStore(s => s.wifiUI.banda), prm = paramsDe(p), emisores = useMemo(() => new Set(capas.wifi ? mapaWifi(p, fallasW, n, banda).aps.map(a => a.id) : []), [p, fallasW, n, banda, capas.wifi])
  return <group position={[0, y, 0]}>
    <mesh position={[W / 2, -0.07, D / 2]} receiveShadow onClick={e => { if (editar && herramienta) { e.stopPropagation(); colocar(n, e.point.x, e.point.z) } }}><boxGeometry args={[W, 0.06, D]} /><meshStandardMaterial color="#E5E7EB" /></mesh>
    <mesh position={[(edif.x0 + edif.x1) / 2, -0.05, (edif.z0 + edif.z1) / 2]} receiveShadow onClick={e => { if (editar && herramienta) { e.stopPropagation(); colocar(n, e.point.x, e.point.z) } }}><boxGeometry args={[Math.max(0.1, edif.x1 - edif.x0), 0.1, Math.max(0.1, edif.z1 - edif.z0)]} /><meshStandardMaterial color={n === 1 ? '#A1A1AA' : '#D4D4D8'} /></mesh>
    {capas.wifi && !enRack && vol !== 'volumen' && <MapaPiso n={n} W={W} D={D} />}
    {pl.muros.map(m => <MuroPlanta key={m.id} m={m} abs={pl.aberturas.filter(x => x.muroId === m.id)} op={op} alt={alt} />)}
    {n !== piso && <></>}
    {devs.map(d => {
      const m = d.modeloId ? modelo(d.modeloId) : null
      const ap = m?.categoria === 'ap'
      const q = arrastre?.id === d.id && arrastre.mov ? arrastre : d
      return <group key={d.id} position={[q.x, 0, q.z]} onClick={e => { e.stopPropagation(); if (herramienta === 'cable') useStore.getState().elegirConexion(d.id); else select(d.id) }} onPointerOver={e => { e.stopPropagation(); setHover(d.id); document.body.style.cursor = 'pointer' }} onPointerOut={() => { setHover(null); document.body.style.cursor = '' }} onPointerDown={e => { if (!editar || herramienta) return; e.stopPropagation(); setArrastre({ id: d.id, rack: false, piso: n, x: d.x, z: d.z, mov: false }) }}>
        {(() => { const h = ap ? { p: [0, alt + 0.15, 0], s: [0.45, 0.2, 0.45] } : d.id.includes('CAM') ? { p: [0, alt - 0.2, 0], s: [0.36, 0.42, 0.36] } : { p: [0, 0.59, 0.24], s: [1.3, 1.18, 1.1] } // ajustada al equipo real + margen pequeño
          return <mesh position={h.p as [number, number, number]} userData={{ dev: true }}><boxGeometry args={h.s as [number, number, number]} /><meshBasicMaterial transparent opacity={0} depthWrite={false} />{hover === d.id && <Edges color="#EA580C" raycast={() => null} />}</mesh> })()}
        {!ap && !d.id.includes('CAM') && <>
          <mesh position={[0, 0.72, 0]} castShadow><boxGeometry args={[1.2, 0.05, 0.6]} /><meshStandardMaterial color="#D4D4D8" /></mesh>
          <mesh position={[0, 0.95, -0.1]}><boxGeometry args={[0.5, 0.3, 0.03]} /><meshStandardMaterial color="#292D32" /></mesh>
          <mesh position={[0, 0.36, 0.55]}><boxGeometry args={[0.45, 0.05, 0.45]} /><meshStandardMaterial color="#71717A" /></mesh></>}
        {d.id.includes('CAM') && <mesh position={[0, alt - 0.2, 0]}><cylinderGeometry args={[0.07, 0.1, 0.18]} /><meshStandardMaterial color="#292D32" /></mesh>}
        {ap && <mesh position={[0, alt + 0.15, 0]}><cylinderGeometry args={[0.16, 0.16, 0.04]} /><meshStandardMaterial color="#FFFFFF" /></mesh>}
        {al[d.id] && <group position={[0, 1.9, 0]}><Badge a={al[d.id]} /></group>}
        {sim.estado[d.id] && sim.estado[d.id] !== 'ok' && <mesh position={[0, 1.6, 0]}><sphereGeometry args={[0.18]} /><meshBasicMaterial color="#DC2626" /></mesh>}
        {capas.etiquetas && <HtmlEstable position={[0, 1.4, 0]} center distanceFactor={14} style={{ pointerEvents: 'none' }}><div style={{ pointerEvents: 'none', fontSize: 10, background: '#FFFFFF', padding: '1px 4px', borderRadius: 4 }}>{d.id}</div></HtmlEstable>}
        {ap && capas.wifi && !enRack && vol !== 'mapa' && emisores.has(d.id) && <Cobertura ya={alt + 0.15} ra={Math.min(40, radioAbierto(prm, banda, prm.umbrales.aceptable))} rf={Math.min(40, radioAbierto(prm, banda, prm.umbrales.fuerte))} />}
      </group>
    })}
  </group>
}
export const useAlertas = () => {
  const p = useStore(s => s.p), f = useStore(s => s.fallas)
  return useMemo(() => { const m: Record<string, { e: 'no_cumple' | 'advertencia'; txt: string }> = {}
    validar(p, f).filter(h => h.estado === 'no_cumple' || h.estado === 'advertencia').forEach(h => {
      const prev = m[h.elemento]; if (prev?.e === 'no_cumple' && h.estado !== 'no_cumple') return
      m[h.elemento] = { e: h.estado as 'no_cumple' | 'advertencia', txt: `${h.estado === 'no_cumple' ? '✕' : '▲'} ${h.codigo}${h.calculado !== null && h.limite !== null ? ` ${h.calculado}/${h.limite} ${h.unidad}` : ''}` } })
    return m }, [p, f])
}
/** Html de drei con contenedor estable. drei vuelve a crear su raíz React cuando `events.connected` aparece un render después del montaje; quedan dos raíces sobre el mismo nodo y al salir de la vista la raíz antigua intenta quitar un nodo que ya no está (NotFoundError en removeChild). Se monta solo cuando el contenedor ya existe y se le fija como `portal`. */
function HtmlEstable(props: React.ComponentProps<typeof Html>) {
  const c = useThree(s => s.events.connected) as HTMLElement | undefined, portal = useMemo(() => (c ? { current: c } : null), [c])
  return portal ? <Html {...props} portal={portal} /> : null
}
const AL = { no_cumple: '#DC2626', advertencia: '#CA8A04' }
const Badge = ({ a, y = 0 }: { a?: { e: 'no_cumple' | 'advertencia'; txt: string }; y?: number }) => a ? <HtmlEstable position={[0, y, 0]} center zIndexRange={[20, 0]}><div style={{ background: AL[a.e], color: '#fff', fontSize: 11, padding: '1px 6px', borderRadius: 8, whiteSpace: 'nowrap', fontWeight: 700 }}>{a.txt}</div></HtmlEstable> : null
const cableColor = (c: Cable, bad: Set<string>) => (bad.has(c.id) ? '#DC2626' : COLOR[c.medio])
function Pulso({ pts }: { pts: THREE.Vector3[] }) {
  const ref = useRef<THREE.Mesh>(null); const curve = useMemo(() => new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.05), [pts])
  useFrame(({ clock }) => ref.current?.position.copy(curve.getPoint((clock.elapsedTime * 0.25) % 1)))
  return <mesh ref={ref}><sphereGeometry args={[0.12]} /><meshBasicMaterial color="#fff6c0" /></mesh>
}
function Cables({ p }: { p: Proyecto }) {
  const { explosion, capas, sel, traza, select, ver3d, hover, setHover, editar, herramienta } = useStore(), soloHerr = editar && !!herramienta, prev = useConexionPrevia()
  const v3 = (c: Cable) => c.ruta.map(q => { const piso = pisoDeAltura(q[1], p); return new THREE.Vector3(q[0], q[1] - cotaPiso(p, piso) + yPiso(p, piso, explosion), q[2]) }) // con herramienta de colocación los cables no interceptan clics
  const bad = useMemo(() => new Set(validar(p).filter(h => h.estado === 'no_cumple').map(h => h.elemento)), [p])
  if (!capas.cables) return null
  return <>{p.cables.filter(c => !capas.auditoria || bad.has(c.id)).filter(c => !ver3d.length || [c.origen, c.destino].every(i => ver3d.includes(p.dispositivos.find(d => d.id === i)?.piso ?? 0))).map(c => {
    const pa = p.dispositivos.find(d => d.id === c.origen)!, pb = p.dispositivos.find(d => d.id === c.destino)!
    const pts = v3(c)
    const hot = sel === c.id || traza === c.origen || hover === c.id
    return <group key={c.id}>
      <Line points={pts} color={cableColor(c, bad)} lineWidth={hot ? 5 : bad.has(c.id) ? 3 : 1.4} raycast={() => null} />
      <Line points={pts} color="#000" transparent opacity={0} depthWrite={false} lineWidth={18} userData={{ cableId: c.id }} {...(soloHerr ? { raycast: () => null } : {})} onClick={e => { e.stopPropagation(); const ids: string[] = []; for (const i of e.intersections) { if (i.object.userData?.dev) break; const k = i.object.userData?.cableId; if (k && !ids.includes(k)) ids.push(k) }
        if (ids.length > 1) useStore.getState().setCandidatos({ x: e.nativeEvent.clientX, y: e.nativeEvent.clientY, ids }); else { useStore.getState().setCandidatos(null); select(c.id) } }} onPointerOver={e => { e.stopPropagation(); setHover(c.id); document.body.style.cursor = 'pointer' }} onPointerOut={() => { setHover(null); document.body.style.cursor = '' }} />
      {sel === c.id && [pts[0], pts[pts.length - 1]].map((q, i) => <mesh key={i} position={q}><sphereGeometry args={[0.2]} /><meshBasicMaterial color={i ? '#2563EB' : '#16A34A'} /></mesh>)}
      {traza === c.origen && <Pulso pts={pts} />}
    </group>
  })}{herramienta === 'cable' && prev?.ok && prev.cable && <Line points={v3(prev.cable)} color={COLOR[prev.cable.medio]} lineWidth={4} dashed dashSize={0.3} gapSize={0.18} raycast={() => null} />}</>
}
function Rack({ p }: { p: Proyecto }) { return <>{p.racks.map(r => <RackUno key={r.id} p={p} r={r} />)}</> }
function RackUno({ p, r }: { p: Proyecto; r: Proyecto['racks'][0] }) {
  const { select, sel, explosion, editar, herramienta, arrastre, setArrastre } = useStore(); const h = r.uTotal * UH, al = useAlertas()[r.id]
  const q = arrastre?.id === r.id && arrastre.mov ? arrastre : r
  const ds = p.dispositivos.filter(d => d.rackId === r.id)
  return <group position={[q.x, yPiso(p, r.piso, explosion), q.z]}>
    <mesh position={[0, h / 2 + 0.05, 0]} onClick={e => { e.stopPropagation(); if (herramienta === 'cable') useStore.getState().elegirConexion(r.id); else select(r.id) }} onPointerDown={e => { if (!editar || herramienta) return; e.stopPropagation(); setArrastre({ id: r.id, rack: true, piso: r.piso, x: r.x, z: r.z, mov: false }) }}>
      <boxGeometry args={[0.62, h + 0.1, 0.65]} /><meshStandardMaterial color={al ? AL[al.e] : '#FFFFFF'} transparent opacity={al ? 0.28 : 0.07} depthWrite={false} /><Edges color={al ? AL[al.e] : '#292D32'} /></mesh>
    <group position={[0, h + 0.2, 0]}><Badge a={al} /></group>
    {Array.from({ length: r.uTotal }, (_, i) => <mesh key={i} position={[0.29, 0.05 + (i + 0.5) * UH, 0.33]}><boxGeometry args={[0.02, 0.002, 0.002]} /><meshBasicMaterial color="#D4D4D8" /></mesh>)}
    {ds.map(d => <Equipo key={d.id} d={d} p={p} sel={sel === d.id} />)}
  </group>
}
function Equipo({ d, p, sel }: { d: Proyecto['dispositivos'][0]; p: Proyecto; sel: boolean }) {
  const m = modelo(d.modeloId), { select, fallas } = useStore(), sim = useSim()
  const hovered = useStore(s => s.hover === d.id)
  const portSel = useStore(s => { const q = idPuerto(s.sel ?? ''); return q && q.dev === d.id ? q.n : 0 }), cerca = useStore(s => s.nivel >= 5) // puerto seleccionado y vista de puertos (numeración)
  const detalle = useStore(s => s.nivel >= 4 || !!s.foco || s.sel === d.id || !!s.sel?.startsWith(d.id + '-p')) // puertos y LED solo cuando se ven (ahorra cientos de llamadas de dibujo)
  const leds = m.categoria === 'switch' ? ledsSwitch(p, sim, fallas, d.id) : []
  const encendido = sim.infraUp[d.id] ?? !fallas.off.includes(d.id), al = useAlertas()[d.id]; const hh = m.u * UH - 0.004
  const y = 0.05 + ((d.uPos ?? 1) - 1) * UH + hh / 2
  const col = m.categoria === 'ups' ? '#52525B' : m.categoria === 'patch' ? '#71717A' : m.categoria === 'switch' ? '#E5E7EB' : '#A1A1AA'
  const poe = m.categoria === 'switch' ? poeDemandaSwitch(p, d.id) : 0
  const ports = detalle && (m.categoria === 'switch' || m.categoria === 'patch') ? m.puertos : 0
  return <group position={[0, y, 0.1]}>
    <mesh onClick={e => { e.stopPropagation(); select(d.id) }} onPointerOver={e => { e.stopPropagation(); useStore.getState().setHover(d.id); document.body.style.cursor = 'pointer' }} onPointerOut={() => { useStore.getState().setHover(null); document.body.style.cursor = '' }}><boxGeometry args={[0.6, hh, 0.45]} /><meshStandardMaterial color={col} emissive={al ? AL[al.e] : sel || hovered ? '#EA580C' : '#000'} emissiveIntensity={al ? 0.7 : sel || hovered ? 0.4 : 0} /></mesh>
    <group position={[0, hh * 0.9 + 0.02, 0.3]}><Badge a={al} /></group>
    {Array.from({ length: ports }, (_, i) => {
      const row = i % 2, col2 = Math.floor(i / 2), x = -0.25 + col2 * (0.5 / Math.max(1, ports / 2)) * 1
      const st = m.categoria === 'switch' ? leds[i] : 'off', used = st !== 'off' && st !== undefined
      return <group key={i} position={[x, row ? -hh * 0.18 : hh * 0.12, 0.226]} onClick={e => { e.stopPropagation(); select(`${d.id}-p${i + 1}`) }}>
        {portSel === i + 1 && <mesh position={[0, 0.002, -0.0015]} renderOrder={5}><boxGeometry args={[0.03, 0.028, 0.003]} /><meshBasicMaterial color="#2563EB" transparent opacity={0.9} depthTest={false} /></mesh>}
        <mesh renderOrder={6}><boxGeometry args={[0.014, 0.011, 0.004]} /><meshStandardMaterial color="#111" depthTest={portSel !== i + 1} /></mesh>
        {(cerca || portSel > 0) && <HtmlEstable position={[0, row ? -0.013 : 0.015, 0.004]} center distanceFactor={0.7}><div style={{ fontSize: 8, fontWeight: portSel === i + 1 ? 800 : 500, color: portSel === i + 1 ? '#fff' : '#292D32', background: portSel === i + 1 ? '#2563EB' : '#FFFFFFcc', padding: '0 2px', borderRadius: 2, pointerEvents: 'none', whiteSpace: 'nowrap' }}>{i + 1}</div></HtmlEstable>}
        {m.categoria === 'switch' && <mesh position={[0, 0.009, 0.003]}><boxGeometry args={[0.004, 0.003, 0.002]} />
          <meshStandardMaterial color={used ? (st === 'poe' ? '#CA8A04' : '#2ecc71') : '#222'} emissive={used ? (st === 'poe' ? '#CA8A04' : '#2ecc71') : '#000'} emissiveIntensity={used ? 2 : 0} /></mesh>}
      </group>
    })}
    {m.categoria !== 'patch' && m.categoria !== 'organizador' && <mesh position={[-0.28, hh * 0.3, 0.226]}><boxGeometry args={[0.01, 0.01, 0.004]} /><meshStandardMaterial color={encendido ? '#2ecc71' : '#222'} emissive={encendido ? '#2ecc71' : '#000'} emissiveIntensity={encendido ? 2 : 0} /></mesh>}
    <HtmlEstable position={[0.36, 0, 0.25]} distanceFactor={0.9}><div style={{ fontSize: 9, whiteSpace: 'nowrap', background: '#FFFFFFcc', padding: '0 3px' }}>{d.id}</div></HtmlEstable>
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
  return <Canvas shadows={!LIVIANO} gl={crearRenderer} camera={{ position: n0.pos as [number, number, number], fov: 40 }} style={{ background: '#F4F5F7' }}>
    <ambientLight intensity={1.15} /><directionalLight position={[20, 30, 10]} intensity={1.2} castShadow />
    <mesh position={[huellaDe(p).w / 2, -0.2, huellaDe(p).d / 2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow><planeGeometry args={[Math.max(120, Math.max(huellaDe(p).w, huellaDe(p).d) * 3), Math.max(120, Math.max(huellaDe(p).w, huellaDe(p).d) * 3)]} /><meshStandardMaterial color="#F4F5F7" /></mesh>
    {pisos.map(n => <Piso key={n} n={n} p={p} />)}
    {(!ver3d.length || p.racks.some(r => ver3d.includes(r.piso))) && <Rack p={p} />}<Cables p={p} /><Arrastrar /><Rig />
    <HtmlEstable position={[0, 0, 0]}><span /></HtmlEstable>
  </Canvas>
}
