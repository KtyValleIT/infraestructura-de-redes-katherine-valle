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
import { yPiso, focoPara, inspeccionaRack, idPuerto, distanciaEncuadre, type Foco } from './foco'
import { validarColocacion } from '../engine/rack'
import type { Cable, Dispositivo, PlantaPiso, Proyecto } from '../engine/types'
import { pisoDeAltura } from '../engine/vistaPiso'
import { useConexionPrevia } from './Conexion'
import { plantaDe, largoMuro, huellaDe } from '../engine/planta'
import { altoInterior, altoMuro, cotaPiso } from '../engine/alturas'
import { espesorVisual, materialDe } from '../engine/wifi'
import { Cobertura3D } from './Cobertura3D'
import { Mobiliario3D } from './Mobiliario3D'
import { Recorrido } from './Recorrido3D'
import { RutaEd3D } from './RutaEd3D'
import { camRec } from './camRec'
import { MuroPieza, Puerta, Ventana, Puesto, PisosAmbiente, CieloRaso, matPiso } from './Arquitectura3D'
import { Cuerpo, Gabinete, PatchCord, AP3D, Camara3D, ContornoSuelo, RelojLeds, dispPuertos, posPuerto, UH, type EstPuerto } from './Telecom3D'
import { ping, claveRes } from '../engine/conectividad'
import type { Fallas } from '../engine/simulacion'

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
  if (typeof location !== 'undefined' && location.search.includes('diag')) (window as any).__gl = gl, (window as any).__cam = camera // ?diag: expone el renderer para medir rendimiento
  const key = foco ? JSON.stringify(foco) : `n${nivel}:${explosion}:${pSel}`
  useEffect(() => { t.current = 0 }, [key])
  const vo = useRef('')
  useFrame((_, dt) => {
    if (!c.current) return
    // Encuadre en el área realmente visible: la barra superior tapa parte del lienzo, así que el centro de proyección baja la mitad de su alto.
    const cv = gl.domElement, ctl = document.querySelector('.ctrl .tb, .ctrl .bar-restaurar') as HTMLElement | null, W = cv.clientWidth, H = cv.clientHeight
    const inset = ctl && H > 200 ? Math.max(0, Math.min(H * 0.45, ctl.getBoundingClientRect().bottom - cv.getBoundingClientRect().top + 6)) : 0, kv = `${W}x${H}:${Math.round(inset)}`
    if (kv !== vo.current && (camera as THREE.PerspectiveCamera).isPerspectiveCamera) { vo.current = kv; const pc = camera as THREE.PerspectiveCamera; if (inset > 1) pc.setViewOffset(W, H, 0, -inset / 2, W, H); else pc.clearViewOffset(); pc.updateProjectionMatrix() }
    c.current.enabled = !useStore.getState().arrastre && !useStore.getState().rackDrag && !useStore.getState().rutaDrag
    let n: Foco = (foco ?? nivelCam(nivel)) as Foco
    if (n.caja && n.dir) { // distancia según el tamaño real del objeto, el FOV y el área visible (descontando la barra de herramientas)
      const pc = camera as THREE.PerspectiveCamera, dd = distanciaEncuadre(n.caja, pc.fov, W / Math.max(1, H), (H - inset) / Math.max(1, H)), m = Math.hypot(...n.dir), t0 = n.tgt
      n = { tgt: t0, pos: [t0[0] + n.dir[0] / m * dd, Math.max(0.12, t0[1] + n.dir[1] / m * dd), t0[2] + n.dir[2] / m * dd] } }
    if (primera.current) { primera.current = false; const g = camRec.restaurar; if (g && !useStore.getState().rec.on) { camRec.restaurar = null; camera.position.copy(V3(g.pos)); c.current.target.copy(V3(g.tgt)); c.current.update(); t.current = 99; return } camera.position.copy(V3(n.pos)); c.current.target.copy(V3(n.tgt)); c.current.update(); return } // al salir del recorrido vuelve la cámara orbital guardada
    if (t.current > 1.8) return
    t.current += dt
    const k = 1 - Math.exp(-5 * dt)
    camera.position.lerp(V3(n.pos), k); c.current.target.lerp(V3(n.tgt), k); c.current.update()
  })
  useFrame(() => { if (c.current && !useStore.getState().rec.on) camRec.actual = { pos: camera.position.toArray(), tgt: c.current.target.toArray() } })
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
/** Muro del modelo de planta con sus puertas (marco y hoja) y ventanas (antepecho, marco, cristal y dintel). Solo cambia la apariencia: las dimensiones son las del modelo. */
function MuroPlanta({ m, abs, op, alt, corte, centro }: { m: PlantaPiso['muros'][0]; abs: PlantaPiso['aberturas']; op: number; alt: number; corte: boolean; centro: [number, number] }) {
  const puertas = useStore(s => s.puertas), togglePuerta = useStore(s => s.togglePuerta)
  const sel = useStore(s => s.select), esp = espesorVisual(m), hm = Math.min(m.alto ?? alt, alt), tope = Math.min(hm, alt) // altura propia del muro (media altura) acotada a la del piso
  const click = () => { const st = useStore.getState(); if (!(st.editar && st.herramienta)) sel(m.id) }
  const L = largoMuro(m), ux = (m.x2 - m.x1) / L, uz = (m.z2 - m.z1) / L, P = (t: number): [number, number] => [m.x1 + ux * t, m.z1 + uz * t]
  const mat = materialDe(m), z = true, nx = -uz, nz = ux
  const pz = (k: string, a: [number, number], b: [number, number], y0: number, h: number, extra: object = {}) => <MuroPieza key={k} a={a} b={b} y0={y0} h={h} op={op} mat={mat} esp={esp} onClick={click} corte={corte} zocalo={z && y0 === 0} color={m.color} {...extra} />
  const sorted = [...abs].sort((x, y) => x.pos - y.pos); const out: React.ReactNode[] = []; let t = 0
  sorted.forEach(a => {
    const A = P(a.pos), B = P(a.pos + a.ancho), dint = Math.min(2.1, tope)
    out.push(pz(`s${a.id}`, P(t), A, 0, hm))
    if (a.tipo === 'puerta') out.push(pz(`d${a.id}`, A, B, dint, Math.max(0, hm - 2.1)), <Puerta key={`p${a.id}`} a={A} b={B} esp={esp} alto={tope} op={op} abierta={!!puertas[a.id]} onToggle={() => { const st = useStore.getState(); if (!(st.editar && st.herramienta)) togglePuerta(a.id) }} />)
    else out.push(pz(`i${a.id}`, A, B, 0, Math.min(0.9, hm)), <Ventana key={`v${a.id}`} a={A} b={B} y0={0.9} h={Math.max(0, Math.min(1.2, hm - 0.9))} esp={esp} op={op} luz={(nx * (centro[0] - (A[0] + B[0]) / 2) + nz * (centro[1] - (A[1] + B[1]) / 2)) >= 0 ? 1 : -1} />, pz(`t${a.id}`, A, B, 2.1, Math.max(0, hm - 2.1)))
    t = a.pos + a.ancho
  })
  out.push(pz('fin', P(t), P(L), 0, hm))
  return <>{out}</>
}
function Piso({ n, p }: { n: number; p: Proyecto }) {
  const { w: W, d: D } = huellaDe(p)
  const { explosion, capas, piso, select, editar, herramienta, colocar, arrastre, setArrastre, hover, setHover } = useStore(); const sim = useSim(); const y = yPiso(p, n, explosion), alt = altoInterior(p, n)
  const modo = useStore(s => s.modoMuros), op = capas.xray || capas.auditoria ? 0.15 : modo === 'transparentes' ? 0.25 : 1, corte = modo === 'corte' && op >= 0.9
  const al = useAlertas(), pl = plantaDe(p, n), selId = useStore(s => s.sel)
  const edif = pl.muros.length ? { x0: Math.min(...pl.muros.flatMap(m => [m.x1, m.x2])), x1: Math.max(...pl.muros.flatMap(m => [m.x1, m.x2])), z0: Math.min(...pl.muros.flatMap(m => [m.z1, m.z2])), z1: Math.max(...pl.muros.flatMap(m => [m.z1, m.z2])) } : { x0: 0, x1: W, z0: 0, z1: D }
  const devs = p.dispositivos.filter(d => d.piso === n && !d.rackId && (!capas.auditoria || al[d.id]))
  const enRack = useStore(s => inspeccionaRack(s.p, s.sel, s.nivel)), vol = useStore(s => s.wifiUI.vol), fallasW = useStore(s => s.fallas), banda = useStore(s => s.wifiUI.banda), prm = paramsDe(p), emisores = useMemo(() => new Set(capas.wifi ? mapaWifi(p, fallasW, n, banda).aps.map(a => a.id) : []), [p, fallasW, n, banda, capas.wifi])
  const evitar = useMemo<[number, number, number][]>(() => [...p.dispositivos.filter(d => d.piso === n).map(d => [d.x, d.z, 1.3] as [number, number, number]), ...p.racks.filter(r => r.piso === n).map(r => [r.x, r.z, 1.5] as [number, number, number]),
    ...pl.aberturas.filter(a => a.tipo === 'puerta').flatMap(a => { const m = pl.muros.find(k => k.id === a.muroId); if (!m) return []; const L = largoMuro(m) || 1, t = (a.pos + a.ancho / 2) / L; return [[m.x1 + (m.x2 - m.x1) * t, m.z1 + (m.z2 - m.z1) * t, 1.5 + a.ancho / 2] as [number, number, number]] })], [p, n, pl])
  return <group position={[0, y, 0]}>
    <mesh position={[W / 2, -0.07, D / 2]} receiveShadow onClick={e => { if (editar && herramienta) { e.stopPropagation(); colocar(n, e.point.x, e.point.z) } }} onPointerMove={e => { if (editar && herramienta === 'mobiliario') useStore.getState().setMobPrev({ piso: n, x: e.point.x, z: e.point.z }) }}><boxGeometry args={[W, 0.06, D]} /><meshStandardMaterial color="#DADCE0" roughness={0.95} /></mesh>
    <mesh position={[(edif.x0 + edif.x1) / 2, -0.05, (edif.z0 + edif.z1) / 2]} receiveShadow onClick={e => { if (editar && herramienta) { e.stopPropagation(); colocar(n, e.point.x, e.point.z) } }} onPointerMove={e => { if (editar && herramienta === 'mobiliario') useStore.getState().setMobPrev({ piso: n, x: e.point.x, z: e.point.z }) }}><boxGeometry args={[Math.max(0.1, edif.x1 - edif.x0), 0.1, Math.max(0.1, edif.z1 - edif.z0)]} /><primitive object={matPiso('hormigon', n === 1 ? '#C9CBD0' : '#E6E7EA', 0.9)} attach="material" /></mesh>
    <PisosAmbiente ambientes={pl.ambientes} W={W} D={D} />{!capas.xray && capas.mobiliario && <Mobiliario3D n={n} />}
    {capas.wifi && !enRack && vol !== 'volumen' && <MapaPiso n={n} W={W} D={D} />}
    {pl.muros.map(m => <MuroPlanta key={m.id} m={m} abs={pl.aberturas.filter(x => x.muroId === m.id)} op={op} alt={alt} corte={corte} centro={[(edif.x0 + edif.x1) / 2, (edif.z0 + edif.z1) / 2]} />)}
    {capas.cielo && <CieloRaso x0={edif.x0} x1={edif.x1} z0={edif.z0} z1={edif.z1} alt={alt} />}
    {n !== piso && <></>}
    {devs.map(d => {
      const m = d.modeloId ? modelo(d.modeloId) : null
      const ap = m?.categoria === 'ap'
      const q = arrastre?.id === d.id && arrastre.mov ? arrastre : d
      return <group key={d.id} position={[q.x, 0, q.z]} onClick={e => { e.stopPropagation(); if (herramienta === 'cable') useStore.getState().elegirConexion(d.id); else select(d.id) }} onPointerOver={e => { e.stopPropagation(); setHover(d.id); document.body.style.cursor = 'pointer' }} onPointerOut={() => { setHover(null); document.body.style.cursor = '' }} onPointerDown={e => { if (!editar || herramienta) return; e.stopPropagation(); setArrastre({ id: d.id, rack: false, piso: n, x: d.x, z: d.z, mov: false }) }}>
        {(() => { const h = ap ? { p: [0, alt - 0.25, 0], s: [0.45, 0.2, 0.45] } : d.id.includes('CAM') ? { p: [0, alt - 0.2, 0], s: [0.36, 0.42, 0.36] } : { p: [0, 0.59, 0.24], s: [1.3, 1.18, 1.1] } // ajustada al equipo real + margen pequeño
          return <mesh position={h.p as [number, number, number]} userData={{ dev: true }}><boxGeometry args={h.s as [number, number, number]} /><meshBasicMaterial transparent opacity={0} depthWrite={false} /></mesh> })()}
        {!ap && !d.id.includes('CAM') && <Puesto tipo={d.id.includes('-IMP') ? 'impresora' : d.id.includes('-TEL') ? 'telefono' : 'pc'} />}
        {!ap && !d.id.includes('CAM') && (selId === d.id || hover === d.id) && <ContornoSuelo />}
        {d.id.includes('CAM') && <group position={[0, alt - 0.118, 0]} scale={1.3}><Camara3D estado={sim.estado[d.id] ?? 'ok'} sel={selId === d.id || hover === d.id} /></group>}
        {ap && <group position={[0, alt - 0.222, 0]} scale={1.3}><AP3D estado={sim.estado[d.id] ?? 'ok'} sel={selId === d.id || hover === d.id} /></group>}
        {al[d.id] && <group position={[0, 1.9, 0]}><Badge a={al[d.id]} /></group>}
        {sim.estado[d.id] && sim.estado[d.id] !== 'ok' && <mesh position={[0, 1.6, 0]}><sphereGeometry args={[0.18]} /><meshBasicMaterial color="#DC2626" /></mesh>}
        {capas.etiquetas && <HtmlEstable position={[0, 1.4, 0]} center distanceFactor={14} style={{ pointerEvents: 'none' }}><div style={{ pointerEvents: 'none', fontSize: 10, background: '#FFFFFF', padding: '1px 4px', borderRadius: 4 }}>{d.id}</div></HtmlEstable>}
        {ap && capas.wifi && !enRack && vol !== 'mapa' && emisores.has(d.id) && <Cobertura3D ap={d} ya={alt - 0.222} banda={banda} />}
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
const BANDEJA = new THREE.BoxGeometry(1, 1, 1), MAT_BANDEJA = new THREE.MeshStandardMaterial({ color: '#9CA3AF', roughness: 0.5, metalness: 0.6, transparent: true, opacity: 0.55 })
function Cables({ p }: { p: Proyecto }) {
  const { explosion, capas, sel, traza, select, ver3d, hover, setHover, editar, herramienta } = useStore(), soloHerr = editar && !!herramienta, prev = useConexionPrevia()
  const v3 = (c: Cable) => c.ruta.map(q => { const piso = pisoDeAltura(q[1], p); return new THREE.Vector3(q[0], q[1] - cotaPiso(p, piso) + yPiso(p, piso, explosion), q[2]) }) // con herramienta de colocación los cables no interceptan clics
  const bad = useMemo(() => new Set(validar(p).filter(h => h.estado === 'no_cumple').map(h => h.elemento)), [p])
  const bandejas = useMemo(() => { // canaletas ilustrativas: tramos horizontales compartidos por cables (no se miden, cotizan ni inventarían)
    const g = new Map<string, [number, number][]>()
    p.cables.forEach(c => { const q = v3(c); for (let i = 0; i < q.length - 1; i++) { const a = q[i], b = q[i + 1]; if (Math.abs(a.y - b.y) > 1e-6 || a.y < 1.5) continue
      const x = Math.abs(a.z - b.z) < 1e-6 && Math.abs(a.x - b.x) > 0.3, z = Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.z - b.z) > 0.3; if (!x && !z) continue
      const k = `${x ? 'x' : 'z'}|${a.y.toFixed(2)}|${(x ? a.z : a.x).toFixed(2)}`, v = x ? [a.x, b.x] : [a.z, b.z]; g.set(k, [...(g.get(k) ?? []), [Math.min(...v), Math.max(...v)]]) } })
    const out: { ax: 'x' | 'z'; y: number; o: number; a: number; b: number }[] = []
    g.forEach((iv, k) => { const [ax, y, o] = k.split('|'); iv.sort((m, n) => m[0] - n[0]); let cur = [...iv[0]]; const push = () => out.push({ ax: ax as 'x' | 'z', y: +y, o: +o, a: cur[0], b: cur[1] }); iv.slice(1).forEach(t => { if (t[0] <= cur[1] + 0.05) cur[1] = Math.max(cur[1], t[1]); else { push(); cur = [...t] } }); push() })
    return out.slice(0, 80) }, [p, explosion])
  if (!capas.cables) return null
  return <>{bandejas.map((t, i) => <mesh key={`bd${i}`} position={t.ax === 'x' ? [(t.a + t.b) / 2, t.y - 0.05, t.o] : [t.o, t.y - 0.05, (t.a + t.b) / 2]} scale={t.ax === 'x' ? [t.b - t.a, 0.012, 0.16] : [0.16, 0.012, t.b - t.a]} geometry={BANDEJA} material={MAT_BANDEJA} raycast={() => null} />)}{p.cables.filter(c => !capas.auditoria || bad.has(c.id)).filter(c => !ver3d.length || [c.origen, c.destino].every(i => ver3d.includes(p.dispositivos.find(d => d.id === i)?.piso ?? 0))).map(c => {
    const pa = p.dispositivos.find(d => d.id === c.origen)!, pb = p.dispositivos.find(d => d.id === c.destino)!
    const pts = v3(c)
    const trz = !!traza && (traza === c.id || traza === c.origen), hot = sel === c.id || trz || hover === c.id, atenuado = !!traza && !trz && sel !== c.id // con un rastreo activo, el resto de los cables se atenúa
    return <group key={c.id}>
      <Line points={pts} color={cableColor(c, bad)} lineWidth={hot ? 5 : bad.has(c.id) ? 3 : c.medio === 'power' ? 1.1 : c.medio === 'smf' || c.medio === 'mmf' ? 2 : 1.4} transparent opacity={atenuado ? 0.13 : 1} raycast={() => null} {...(c.medio === 'smf' || c.medio === 'mmf' ? { dashed: true, dashSize: 0.28, gapSize: 0.1 } : c.medio === 'power' ? { dashed: true, dashSize: 0.06, gapSize: 0.08 } : {})} />
      <Line points={pts} color="#000" transparent opacity={0} depthWrite={false} lineWidth={18} userData={{ cableId: c.id }} {...(soloHerr ? { raycast: () => null } : {})} onClick={e => { e.stopPropagation(); const ids: string[] = []; for (const i of e.intersections) { if (i.object.userData?.dev) break; const k = i.object.userData?.cableId; if (k && !ids.includes(k)) ids.push(k) }
        if (ids.length > 1) useStore.getState().setCandidatos({ x: e.nativeEvent.clientX, y: e.nativeEvent.clientY, ids }); else { useStore.getState().setCandidatos(null); select(c.id) } }} onPointerOver={e => { e.stopPropagation(); setHover(c.id); document.body.style.cursor = 'pointer' }} onPointerOut={() => { setHover(null); document.body.style.cursor = '' }} />
      {(sel === c.id || trz) && [pts[0], pts[pts.length - 1]].map((q, i) => <mesh key={i} position={q}><sphereGeometry args={[0.2]} /><meshBasicMaterial color={i ? '#2563EB' : '#16A34A'} /></mesh>)}
      {trz && <Pulso pts={pts} />}
    </group>
  })}{herramienta === 'cable' && prev?.ok && prev.cable && <Line points={v3(prev.cable)} color={COLOR[prev.cable.medio]} lineWidth={4} dashed dashSize={0.3} gapSize={0.18} raycast={() => null} />}</>
}
function Rack({ p }: { p: Proyecto }) { return <>{p.racks.map(r => <RackUno key={r.id} p={p} r={r} />)}</> }
/** Puertos RJ45 por equipo → cable que los ocupa (patch panel: por ppId/ppPuerto). Solo lectura de datos existentes. */
const mapaPuertos = (p: Proyecto) => { const m = new Map<string, Cable>(); p.cables.forEach(c => { if (c.medio === 'power' || c.medio === 'smf' || c.medio === 'mmf') return
  if (c.pDestino) m.set(`${c.destino}:${c.pDestino}`, c); if (c.pOrigen) m.set(`${c.origen}:${c.pOrigen}`, c); if (c.ppId && c.ppPuerto) m.set(`${c.ppId}:${c.ppPuerto}`, c) }); return m }
/** Equipos y puertos del recorrido del ping simulado vigente: solo ellos muestran actividad. */
function useActividad(p: Proyecto) {
  const f = useStore(s => s.fallas), pg = useStore(s => s.ping)
  return useMemo(() => { const puertos = new Set<string>(), cables = new Set<string>(); if (!pg.o || !pg.d || !pg.sent) return { puertos, cables }
    const r = ping(p, f, pg.o, pg.d); if (!r || pg.sent !== claveRes(r)) return { puertos, cables }
    r.saltos.slice(0, r.recorridos).forEach(s => { cables.add(s.cableId); const c = p.cables.find(x => x.id === s.cableId); if (s.pDe) puertos.add(`${s.de}:${s.pDe}`); if (s.pA) puertos.add(`${s.a}:${s.pA}`); if (c?.ppId && c.ppPuerto) puertos.add(`${c.ppId}:${c.ppPuerto}`) })
    return { puertos, cables } }, [p, f, pg.o, pg.d, pg.sent])
}
type Act = ReturnType<typeof useActividad>
const estPuerto = (p: Proyecto, sim: ReturnType<typeof useSim>, f: Fallas, devId: string, n: number, mapa: Map<string, Cable>, cat: string): EstPuerto => {
  const c = mapa.get(`${devId}:${n}`); if (!c) return 'libre'
  if (cat !== 'patch' && !(sim.infraUp[devId] ?? !f.off.includes(devId))) return 'apagado'
  if (f.cut.includes(c.id)) return 'corte'
  const otro = c.origen === devId ? c.destino : c.origen
  if (sim.estado[otro] === 'apagado') return 'inactivo'
  return cat === 'switch' && p.dispositivos.find(d => d.id === otro)?.cargaPoeW ? 'poe' : 'activo'
}
function RackUno({ p, r }: { p: Proyecto; r: Proyecto['racks'][0] }) {
  const { select, sel, explosion, editar, herramienta, arrastre, setArrastre } = useStore(); const h = r.uTotal * UH, al = useAlertas()[r.id]
  const hov = useStore(s => s.hover === r.id), detRack = useStore(s => s.nivel >= 4 || !!s.foco), sim = useSim(), fallas = useStore(s => s.fallas)
  const q = arrastre?.id === r.id && arrastre.mov ? arrastre : r
  const rackEd = useStore(s => s.rackEd), libre = useStore(s => s.libreSel), arr = useStore(s => s.rackDrag)
  const ds = p.dispositivos.filter(d => d.rackId === r.id), mapa = useMemo(() => mapaPuertos(p), [p]), act = useActividad(p)
  const ocup = useMemo(() => { const o: boolean[] = []; ds.forEach(d => { const u = modelo(d.modeloId).u; for (let k = 0; k < u; k++) o[(d.uPos ?? 1) + k] = true }); return o }, [p, r.id])
  const pos = (d: Dispositivo, n: number): [number, number, number] | null => { if (!d.modeloId) return null; const m = modelo(d.modeloId), hh = m.u * UH - 0.004, [x, y] = posPuerto(dispPuertos(m.categoria, m.puertos, m.sfp), n - 1, hh); return [x, 0.05 + ((d.uPos ?? 1) - 1) * UH + hh / 2 + y, 0.1 + 0.232] }
  const cords = useMemo(() => !detRack ? [] : p.cables.filter(c => c.ppId && c.ppPuerto && c.pDestino).map(c => { const pp = ds.find(d => d.id === c.ppId), sw = ds.find(d => d.id === c.destino), a = pp && pos(pp, c.ppPuerto!), b = sw && pos(sw, c.pDestino!); return a && b ? { c, a, b } : null }).filter(Boolean) as { c: Cable; a: [number, number, number]; b: [number, number, number] }[], [p, r.id, detRack])
  return <group position={[q.x, yPiso(p, r.piso, explosion), q.z]}>
    <mesh position={[0, h / 2 + 0.05, 0]} onClick={e => { e.stopPropagation(); if (herramienta === 'cable') useStore.getState().elegirConexion(r.id); else select(r.id) }} onPointerDown={e => { if (!editar || herramienta) return; e.stopPropagation(); setArrastre({ id: r.id, rack: true, piso: r.piso, x: r.x, z: r.z, mov: false }) }} onPointerOver={e => { e.stopPropagation(); useStore.getState().setHover(r.id) }} onPointerOut={() => useStore.getState().setHover(null)}>
      <boxGeometry args={[0.62, h + 0.1, 0.65]} /><meshBasicMaterial color={al ? AL[al.e] : '#FFFFFF'} transparent opacity={al ? 0.22 : 0} depthWrite={false} /></mesh>
    <pointLight position={[0, h / 2 + 0.05, 0.95]} intensity={0.9} distance={3.4} decay={2} color="#FFF3DF" />
    <Gabinete uTotal={r.uTotal} ocupadas={ocup} alerta={al ? AL[al.e] : null} resalte={hov || sel === r.id} editando={rackEd} libreSel={libre?.rackId === r.id ? libre.u : null} onLibre={u => useStore.getState().setLibreSel({ rackId: r.id, u })} />
    {arr && (() => { const dv = ds.find(x => x.id === arr.id); if (!dv?.modeloId || arr.u === dv.uPos) return null; const hh = modelo(dv.modeloId).u * UH
      return <mesh position={[0, 0.05 + (arr.u - 1) * UH + hh / 2, 0.325]} raycast={() => null} renderOrder={7}><boxGeometry args={[0.6, hh, 0.07]} /><meshBasicMaterial color={arr.ok ? '#16A34A' : '#DC2626'} transparent opacity={0.42} depthWrite={false} /></mesh> })()}
    <group position={[0, h + 0.2, 0]}><Badge a={al} /></group>
    {ds.map(d => <Equipo key={d.id} d={d} p={p} sel={sel === d.id} mapa={mapa} act={act} />)}
    {cords.map(({ c, a, b }) => <PatchCord key={c.id} a={a} b={b} color={fallas.cut.includes(c.id) ? '#9CA3AF' : COLOR[c.medio]} activo={act.cables.has(c.id)} />)}
  </group>
}
function Equipo({ d, p, sel, mapa, act }: { d: Proyecto['dispositivos'][0]; p: Proyecto; sel: boolean; mapa: Map<string, Cable>; act: Act }) {
  const m = modelo(d.modeloId), { select, fallas } = useStore(), sim = useSim()
  const hovered = useStore(s => s.hover === d.id), etiquetasOn = useStore(s => s.capas.etiquetas)
  const portSel = useStore(s => { const q = idPuerto(s.puertoRes ?? '') ?? idPuerto(s.sel ?? ''); return q && q.dev === d.id ? q.n : 0 }), cerca = useStore(s => s.nivel >= 5) // puerto seleccionado y vista de puertos (numeración)
  const detalle = useStore(s => s.nivel >= 4 || !!s.foco || s.sel === d.id || !!s.sel?.startsWith(d.id + '-p') || !!s.puertoRes?.startsWith(d.id + '-p')) // puertos y LED solo cuando se ven (ahorra cientos de llamadas de dibujo)
  const encendido = sim.infraUp[d.id] ?? !fallas.off.includes(d.id), al = useAlertas()[d.id]; const hh = m.u * UH - 0.004
  const rackEd = useStore(s => s.rackEd), uVis = useStore(s => (s.rackDrag?.id === d.id ? s.rackDrag.u : d.uPos ?? 1)), { camera, gl } = useThree(), controls = useThree(s => s.controls) as any
  const y = 0.05 + (uVis - 1) * UH + hh / 2
  /** Arrastre vertical con snap a U entera: la vista previa vive en el store (rackDrag); solo al soltar se confirma UNA acción (una entrada de deshacer). */
  const iniciar = (e: any) => {
    if (!rackEd || e.nativeEvent.button !== 0) return
    const st = useStore.getState(), r = st.p.racks.find(k => k.id === d.rackId); if (!r || !d.modeloId) return
    e.stopPropagation()
    const base = yPiso(st.p, r.piso, st.explosion), u0 = d.uPos ?? 1, rc = new THREE.Raycaster(), plano = new THREE.Plane(new THREE.Vector3(0, 0, 1), -(r.z + 0.1 + 0.2255)), pt = new THREE.Vector3()
    const yDe = (cx: number, cy: number) => { const b = gl.domElement.getBoundingClientRect(); rc.setFromCamera(new THREE.Vector2(((cx - b.left) / b.width) * 2 - 1, -((cy - b.top) / b.height) * 2 + 1), camera); return rc.ray.intersectPlane(plano, pt) ? pt.y - base : null }
    const y0 = yDe(e.nativeEvent.clientX, e.nativeEvent.clientY), x0 = e.nativeEvent.clientX, yc0 = e.nativeEvent.clientY, ctl = controls
    if (y0 == null) return
    let activo = false
    st.setRackDrag({ id: d.id, u: u0, ok: true }); if (ctl) ctl.enabled = false
    const fin = (ok: boolean, msg?: string) => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('keydown', kd); const q = useStore.getState().rackDrag; if (ok && activo && q && q.ok && q.u !== u0) { useStore.getState().moverU(d.id, q.u); useStore.getState().setAvisoRack(`${d.id} movido a U${q.u}.`) } else { useStore.getState().setRackDrag(null); if (activo) useStore.getState().setAvisoRack(msg ?? (q && !q.ok ? 'Posición no válida: el equipo vuelve a su lugar.' : '')) } if (ctl) ctl.enabled = true
      if (activo) { const frena = (ev: Event) => ev.stopPropagation(); window.addEventListener('click', frena, { capture: true, once: true }); setTimeout(() => window.removeEventListener('click', frena, true), 50) } } // soltar tras arrastrar no debe seleccionar lo que quede bajo el puntero
    const mv = (ev: PointerEvent) => {
      if (!activo && Math.hypot(ev.clientX - x0, ev.clientY - yc0) < 5) return
      activo = true; const yy = yDe(ev.clientX, ev.clientY); if (yy == null) return
      const u = Math.max(1, Math.min(r.uTotal - modelo(d.modeloId).u + 1, Math.round(u0 + (yy - y0) / UH))), cur = useStore.getState().rackDrag
      if (!cur || cur.u !== u) useStore.getState().setRackDrag({ id: d.id, u, ok: validarColocacion(useStore.getState().p, r, d.modeloId, u, d.id).ok })
    }
    const up = () => fin(true), kd = (ev: KeyboardEvent) => { if (ev.key === 'Escape') fin(false, 'Movimiento cancelado (Esc).') }
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('keydown', kd)
  }
  const conPuertos = ['switch', 'patch', 'router', 'firewall'].includes(m.categoria), np = conPuertos ? m.puertos : 0
  const ests = useMemo(() => detalle && np ? Array.from({ length: np }, (_, i) => estPuerto(p, sim, fallas, d.id, i + 1, mapa, m.categoria)) : [], [detalle, np, p, sim, fallas, mapa])
  const actv = detalle && np ? Array.from({ length: np }, (_, i) => act.puertos.has(`${d.id}:${i + 1}`)) : []
  const etq = (i: number) => (cerca || portSel > 0) ? <HtmlEstable position={[0, i % 2 ? -0.013 : 0.015, 0.004]} center distanceFactor={0.7} zIndexRange={[2, 0]}><div style={{ fontSize: 8, fontWeight: portSel === i + 1 ? 800 : 500, color: portSel === i + 1 ? '#fff' : '#292D32', background: portSel === i + 1 ? '#2563EB' : '#FFFFFFcc', padding: '0 2px', borderRadius: 2, pointerEvents: 'none', whiteSpace: 'nowrap' }}>{i + 1}</div></HtmlEstable> : null
  return <group position={[0, y, 0.1]}>
    <Cuerpo cat={m.categoria} idEq={d.id} hh={hh} puertos={np} sfp={m.sfp} resalte={sel || hovered} alerta={al ? AL[al.e] : null} encendido={encendido} estado={sim.estado[d.id] ?? 'ok'} detalle={detalle} cerca={cerca} ests={ests} act={actv} portSel={portSel} etiquetaPuerto={etq}
      onPuerto={n => select(`${d.id}-p${n}`)} onCuerpo={e => { e.stopPropagation(); select(d.id) }} onPress={iniciar} onOver={e => { e.stopPropagation(); useStore.getState().setHover(d.id); document.body.style.cursor = 'pointer' }} onOut={() => { useStore.getState().setHover(null); document.body.style.cursor = '' }} />
    <group position={[0, hh * 0.9 + 0.02, 0.3]}><Badge a={al} /></group>
    {(hovered || etiquetasOn) && <HtmlEstable position={[0.36, 0, 0.25]} distanceFactor={0.9} zIndexRange={[2, 0]}><div style={{ fontSize: 9, whiteSpace: 'nowrap', background: '#FFFFFFcc', padding: '0 3px' }}>{d.id}</div></HtmlEstable>}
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
  const nivel = useStore(s => s.nivel), explosion = useStore(s => s.explosion), ver3d = useStore(s => s.ver3d), rec = useStore(s => s.rec), caminando = rec.on && !rec.rack
  // Al acercarse a la sala/rack se ocultan los pisos superiores (no se puede entrar a la sala con una losa encima).
  const pisos = Array.from({ length: Math.max(...p.dispositivos.map(d => d.piso), 1) }, (_, i) => i + 1).filter(n => caminando ? n <= rec.piso : ver3d.length ? ver3d.includes(n) : (nivel < 3 || n <= (p.racks[0]?.piso ?? 1) || explosion > 0.5)) // recorrido: sin los pisos de arriba (no hay losa sobre la cabeza)
  return <Canvas shadows={LIVIANO ? false : 'soft'} gl={crearRenderer} camera={{ position: n0.pos as [number, number, number], fov: 40 }} style={{ background: '#F4F5F7' }}>
    <ambientLight intensity={0.28} color="#FFF8F0" /><hemisphereLight args={['#E8F0FF', '#8A8378', 0.78]} />
    <directionalLight position={[18, 30, 12]} color="#FFF2DC" intensity={1.7} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.03} shadow-radius={4} shadow-camera-left={-30} shadow-camera-right={30} shadow-camera-top={30} shadow-camera-bottom={-30} shadow-camera-far={90} />
    <directionalLight position={[-14, 10, -10]} color="#CFE0FF" intensity={0.45} />{/* relleno frío: luz de cielo entrando por las ventanas; sin sombras (una sola luz para toda la escena) */}
    <mesh position={[huellaDe(p).w / 2, -0.2, huellaDe(p).d / 2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow><planeGeometry args={[Math.max(120, Math.max(huellaDe(p).w, huellaDe(p).d) * 3), Math.max(120, Math.max(huellaDe(p).w, huellaDe(p).d) * 3)]} /><meshStandardMaterial color="#C4C7CC" roughness={0.95} /></mesh>
    {pisos.map(n => <Piso key={n} n={n} p={p} />)}
    {(!ver3d.length || p.racks.some(r => ver3d.includes(r.piso))) && <Rack p={p} />}<Cables p={p} /><RutaEd3D /><Arrastrar />{caminando ? <Recorrido /> : <Rig />}<RelojLeds />
    <HtmlEstable position={[0, 0, 0]}><span /></HtmlEstable>
  </Canvas>
}
