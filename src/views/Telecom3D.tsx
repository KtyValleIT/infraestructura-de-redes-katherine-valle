/** Equipamiento de telecomunicaciones 3D (etapa 9.2). Componentes visuales puros: reciben el estado ya calculado y no leen ni modifican datos de ingeniería. */
import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import { matTipo, texEtiqueta } from './identidad'
import * as THREE from 'three'
import { BOX, CIL, ESF, std } from './Arquitectura3D'

export const UH = 0.04445
type V3 = [number, number, number]
const bas = (c: string) => new THREE.MeshBasicMaterial({ color: c, toneMapped: false })
/** LEDs (sin iluminación propia, pequeños) y materiales compartidos. */
export const LED = { activo: bas('#22C55E'), poe: bas('#EAB308'), corte: bas('#EF4444'), apagado: bas('#2D3036'), act: bas('#22D3EE'), aviso: bas('#F59E0B'), ok: bas('#22C55E') }
const M = {
  chasis: std('#B9BEC6', 0.45, 0.7), chasisOsc: std('#3B3E44', 0.5, 0.6), frente: std('#C9CDD3', 0.4, 0.55), frenteOsc: std('#2A2C31', 0.5, 0.4), oreja: std('#8B9098', 0.4, 0.8), tornillo: std('#E5E7EB', 0.3, 0.9),
  cavidad: std('#08090B', 0.9), conector: std('#4B5563', 0.5, 0.3), conectorMal: std('#B91C1C', 0.5, 0.3), contacto: std('#D4A72C', 0.3, 1), rejilla: std('#15171A', 0.8), etiqueta: std('#F4F5F7', 0.6),
  pantalla: std('#0F766E', 0.3, 0, { emissive: '#14B8A6', emissiveIntensity: 0.6 }), pantallaOff: std('#10151A', 0.3), poste: std('#52565E', 0.4, 0.8), posteSel: std('#EA580C', 0.4, 0.5, { emissive: '#EA580C', emissiveIntensity: 0.35 }),
  vidrioRack: std('#BFD7DE', 0.05, 0.1, { transparent: true, opacity: 0.1, depthWrite: false }), panelLat: std('#2A2C31', 0.6, 0.3, { transparent: true, opacity: 0.2, depthWrite: false }), vacio: std('#0B0C0E', 0.9, 0, { transparent: true, opacity: 0.55, depthWrite: false }),
  contorno: new THREE.MeshBasicMaterial({ color: '#38BDF8', toneMapped: false, depthTest: false }), bordeSup: std('#E3E6EB', 0.35, 0.8), bordeInf: std('#050607', 0.9), grilla: new THREE.LineBasicMaterial({ color: '#B8C4D0', transparent: true, opacity: 0.16, depthWrite: false, toneMapped: false }), grillaEd: new THREE.LineBasicMaterial({ color: '#7DD3FC', transparent: true, opacity: 0.75, depthWrite: false, toneMapped: false }), libre: std('#16A34A', 0.8, 0, { transparent: true, opacity: 0.2, depthWrite: false }), libreSel: std('#22C55E', 0.8, 0, { transparent: true, opacity: 0.5, depthWrite: false, emissive: '#22C55E', emissiveIntensity: 0.4 }),
  apBorde: std('#1F2937', 0.4, 0.5), camOsc: std('#2B3038', 0.4, 0.55), brillo: new THREE.MeshBasicMaterial({ color: '#E0F2FE', toneMapped: false }),
  apBlanco: std('#F3F4F6', 0.35, 0.05), apOsc: std('#9CA3AF', 0.5, 0.6), domo: std('#111827', 0.05, 0.2, { transparent: true, opacity: 0.55, depthWrite: false }), lente: std('#0B1220', 0.1, 0.4, { emissive: '#1D4ED8', emissiveIntensity: 0.25 }), naranja: new THREE.MeshBasicMaterial({ color: '#EA580C', toneMapped: false }),
}
const Cj = ({ p, s, m, rz = 0, nr }: { p: V3; s: V3; m: THREE.Material; rz?: number; nr?: boolean }) => <mesh geometry={BOX} material={m} position={p} scale={s} rotation={[0, 0, rz]} raycast={nr ? () => null : undefined} />
const Ci = ({ p, r, h, m, rx = 0 }: { p: V3; r: number; h: number; m: THREE.Material; rx?: number }) => <mesh geometry={CIL} material={m} position={p} scale={[r, h, r]} rotation={[rx, 0, 0]} raycast={() => null} />

/** Reloj de LEDs: la actividad del ping y las fallas parpadean suavemente (un solo useFrame para toda la escena). */
export function RelojLeds() {
  useFrame(({ clock }) => { const t = clock.elapsedTime, a = 0.45 + 0.55 * Math.abs(Math.sin(t * 7)), e = 0.55 + 0.45 * Math.abs(Math.sin(t * 3))
    LED.act.color.setRGB(0.13 * a, 0.83 * a, 0.93 * a); LED.corte.color.setRGB(0.94 * e, 0.27 * e, 0.27 * e); LED.aviso.color.setRGB(0.96 * e, 0.62 * e, 0.04 * e) })
  return null
}

export type EstPuerto = 'libre' | 'activo' | 'poe' | 'corte' | 'inactivo' | 'apagado'
export interface Disp { x0: number; dx: number }
/** Disposición de puertos en el frente (dos filas); la misma función ubica puertos, LEDs, resaltado y patch cords. */
export const dispPuertos = (cat: string, total: number, sfp = 0): Disp => cat === 'router' || cat === 'firewall' ? { x0: -0.25, dx: 0.05 } : { x0: -0.25, dx: (cat === 'switch' && sfp ? 0.4 : 0.5) / Math.max(1, Math.ceil(total / 2)) }
export const posPuerto = (d: Disp, i: number, hh: number): [number, number] => [d.x0 + Math.floor(i / 2) * d.dx, i % 2 ? -hh * 0.18 : hh * 0.12]
const ledDe = (st: EstPuerto, act: boolean) => act ? LED.act : st === 'activo' ? LED.activo : st === 'poe' ? LED.poe : st === 'corte' ? LED.corte : LED.apagado

/** Un puerto RJ45: cavidad, conector insertado si está ocupado (rojo si el enlace está cortado), contactos al acercarse y LED individual. */
function Puerto({ x, y, st, act, sel, cerca, num, onClick, etq, pasivo }: { pasivo?: boolean; x: number; y: number; st: EstPuerto; act: boolean; sel: boolean; cerca: boolean; num: number; onClick?: (e: any) => void; etq?: React.ReactNode }) {
  const ocupado = st !== 'libre'
  return <group position={[x, y, 0.226]} onClick={onClick}>
    {sel && <group position={[0, 0.001, 0.0045]} renderOrder={9}>{[[0, 0.0125, 0.0285, 0.0018], [0, -0.0125, 0.0285, 0.0018], [-0.0133, 0, 0.0018, 0.0232], [0.0133, 0, 0.0018, 0.0232]].map(([bx, by, bw, bh], i) => <mesh key={i} geometry={BOX} material={M.contorno} position={[bx, by, 0]} scale={[bw, bh, 0.0012]} renderOrder={9} raycast={() => null} />)}</group>}
    <mesh geometry={BOX} material={M.cavidad} scale={[0.0155, 0.011, 0.004]} renderOrder={6} />
    {ocupado && <mesh geometry={BOX} material={st === 'corte' ? M.conectorMal : M.conector} position={[0, 0, 0.003]} scale={[0.012, 0.0085, 0.006]} renderOrder={6} />}
    {cerca && !ocupado && <mesh geometry={BOX} material={M.contacto} position={[0, -0.002, 0.0012]} scale={[0.009, 0.0012, 0.001]} />}
    {!pasivo && <mesh geometry={BOX} material={ledDe(st, act)} position={[0.0042, 0.0072, 0.0012]} scale={[0.0035, 0.0018, 0.0015]} renderOrder={6} />}
    {etq}
  </group>
}
/** Jaula SFP (solo visual; no se numeran como puertos RJ45). */
const Sfp = ({ x, y }: { x: number; y: number }) => <group position={[x, y, 0.226]}><mesh geometry={BOX} material={M.oreja} scale={[0.026, 0.0115, 0.005]} /><mesh geometry={BOX} material={M.cavidad} position={[0, 0, 0.002]} scale={[0.02, 0.006, 0.003]} /></group>

export interface CuerpoProps {
  cat: string; idEq?: string; hh: number; puertos: number; sfp?: number; resalte: boolean; alerta: string | null; encendido: boolean; estado: string; detalle: boolean; cerca: boolean
  ests: EstPuerto[]; act: boolean[]; portSel: number; onPuerto: (n: number) => void; etiquetaPuerto?: (i: number) => React.ReactNode; onCuerpo: (e: any) => void; onPress?: (e: any) => void; onOver: (e: any) => void; onOut: () => void
}
/** Cuerpo 3D de un equipo de rack según su categoría. Mide 0,6 × alto × 0,45 m como el modelo anterior (frente en z = +0,226). */
export function Cuerpo(c: CuerpoProps) {
  const { cat, hh, resalte, alerta, encendido, estado, detalle } = c
  const osc = cat === 'router' || cat === 'firewall' || cat === 'servidor' || cat === 'bateria' || cat === 'organizador', ups = cat === 'ups'
  const base = useMemo(() => new THREE.MeshStandardMaterial({ color: osc ? '#454A52' : ups ? '#4A4F57' : cat === 'patch' ? '#8F949C' : '#AEB3BB', roughness: 0.45, metalness: 0.65 }), [osc, ups, cat])
  const emis = alerta ?? (resalte ? '#EA580C' : null)
  const dp = dispPuertos(cat, c.puertos, c.sfp), verPuertos = detalle && (cat === 'switch' || cat === 'patch' || cat === 'router' || cat === 'firewall') && c.puertos > 0
  const frente = osc ? M.frenteOsc : M.frente, Y = hh / 2
  const ledPot = !encendido || estado === 'apagado' ? LED.apagado : estado === 'sin_enlace' || estado === 'sin_salida' ? LED.aviso : LED.ok
  return <group>
    <mesh onClick={c.onCuerpo} onPointerDown={c.onPress} onPointerOver={c.onOver} onPointerOut={c.onOut} position={[0, 0, 0]}><boxGeometry args={[0.56, hh, 0.45]} /><meshStandardMaterial color={base.color} roughness={0.45} metalness={0.65} emissive={emis ?? '#000'} emissiveIntensity={alerta ? 0.6 : emis ? 0.25 : 0} /></mesh>
    <mesh geometry={BOX} material={frente} position={[0, 0, 0.2255]} scale={[0.56, hh - 0.002, 0.002]} raycast={() => null} />
    {/* bordes: filo claro arriba y sombra abajo separan visualmente cada equipo del siguiente sin cambiar sus dimensiones */}
    <Cj p={[0, hh / 2 - 0.0012, 0.2268]} s={[0.56, 0.0022, 0.0016]} m={M.bordeSup} nr /><Cj p={[0, -hh / 2 + 0.0012, 0.2268]} s={[0.56, 0.0022, 0.0016]} m={M.bordeInf} nr />
    {/* identificación por tipo: franja frontal superior con etiqueta (tipo + ID), franja inferior y puntas de las orejas; no dependen de estado ni selección */}
    {matTipo(cat) && <>{c.idEq && <mesh position={[0, hh / 2 - 0.0055, 0.2272]} scale={[0.5, 0.0085, 1]} raycast={() => null}><planeGeometry args={[1, 1]} /><meshBasicMaterial map={texEtiqueta(cat, c.idEq)} toneMapped={false} /></mesh>}
      <Cj p={[0, -hh / 2 + 0.0022, 0.2272]} s={[0.5, 0.0028, 0.0012]} m={matTipo(cat)!} nr />
      {[-1, 1].map(sg => <Cj key={sg} p={[sg * 0.31, 0, 0.1]} s={[0.004, hh * 0.96, 0.4]} m={matTipo(cat)!} nr />)}</>}
    {/* orejas de montaje con tornillos */}
    {[-1, 1].map(s => <group key={s}><Cj p={[s * 0.29, 0, 0.2235]} s={[0.04, hh, 0.006]} m={M.oreja} nr />{detalle && [-1, 1].map(k => <Ci key={k} p={[s * 0.29, k * hh * 0.28, 0.2275]} r={0.0045} h={0.003} m={M.tornillo} rx={Math.PI / 2} />)}</group>)}
    {cat !== 'patch' && cat !== 'organizador' && <><mesh geometry={BOX} material={ledPot} position={[-0.27, hh * 0.3, 0.2275]} scale={[0.008, 0.005, 0.002]} raycast={() => null} /></>}
    {/* rejillas de ventilación */}
    {(cat === 'switch' || cat === 'router' || cat === 'firewall') && detalle && Array.from({ length: cat === 'switch' ? 0 : 6 }, (_, i) => <Cj key={i} p={[0.12 + i * 0.026, 0, 0.2268]} s={[0.012, hh * 0.6, 0.0015]} m={M.rejilla} nr />)}
    {cat === 'switch' && <Cj p={[-0.0, hh * 0.42, 0.2268]} s={[0.5, 0.002, 0.0015]} m={M.rejilla} nr />}
    {/* puertos RJ45 / SFP */}
    {verPuertos && Array.from({ length: c.puertos }, (_, i) => { const [x, y] = posPuerto(dp, i, hh); return <Puerto key={i} pasivo={cat === 'patch'} x={x} y={y} st={c.ests[i] ?? 'libre'} act={!!c.act[i]} sel={c.portSel === i + 1} cerca={c.cerca} num={i + 1} onClick={e => { e.stopPropagation(); c.onPuerto(i + 1) }} etq={c.etiquetaPuerto?.(i)} /> })}
    {detalle && cat === 'switch' && (c.sfp ?? 0) > 0 && Array.from({ length: c.sfp! }, (_, i) => <Sfp key={i} x={0.19 + Math.floor(i / 2) * 0.03} y={i % 2 ? -hh * 0.18 : hh * 0.12} />)}
    {cat === 'patch' && <Cj p={[0, hh * 0.44, 0.2268]} s={[0.5, 0.003, 0.0015]} m={M.etiqueta} nr />}
    {/* UPS */}
    {ups && <><Cj p={[-0.12, 0, 0.2268]} s={[0.13, hh * 0.38, 0.002]} m={encendido ? M.pantalla : M.pantallaOff} nr />{[0, 1, 2].map(i => <Ci key={i} p={[0.02 + i * 0.035, 0, 0.2275]} r={0.007} h={0.003} m={M.tornillo} rx={Math.PI / 2} />)}{Array.from({ length: 7 }, (_, i) => <Cj key={i} p={[0.17 + i * 0.015, 0, 0.2268]} s={[0.006, hh * 0.55, 0.0015]} m={M.rejilla} nr />)}</>}
    {/* servidor: bahías de disco */}
    {cat === 'servidor' && Array.from({ length: 4 }, (_, i) => <group key={i}><Cj p={[-0.2 + i * 0.075, 0, 0.2268]} s={[0.068, hh * 0.78, 0.002]} m={M.chasisOsc} nr /><Cj p={[-0.2 + i * 0.075, hh * 0.3, 0.2282]} s={[0.006, 0.003, 0.001]} m={ledPot} nr /></group>)}
    {cat === 'bateria' && [-1, 1].map(s => <Cj key={s} p={[s * 0.15, 0, 0.2268]} s={[0.09, hh * 0.3, 0.003]} m={M.cavidad} nr />)}
    {cat === 'organizador' && Array.from({ length: 9 }, (_, i) => <Cj key={i} p={[-0.24 + i * 0.06, 0, 0.2268]} s={[0.012, hh * 0.9, 0.012]} m={M.cavidad} nr />)}
    {/* conexiones posteriores: entrada de alimentación */}
    {detalle && cat !== 'patch' && cat !== 'organizador' && <Cj p={[0.2, 0, -0.2268]} s={[0.04, hh * 0.5, 0.003]} m={M.cavidad} nr />}
  </group>
}

/** Textura con la numeración de unidades U (una por rack). */
const texU = (n: number) => { const c = document.createElement('canvas'); c.width = 48; c.height = n * 24; const g = c.getContext('2d')!; g.fillStyle = '#2A2C31'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#E5E7EB'; g.font = '13px "IBM Plex Mono",monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'
  for (let u = 1; u <= n; u++) { const y = c.height - (u - 0.5) * 24; g.fillText(String(u), 24, y); g.fillRect(0, y + 12, 48, 1) } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t }
/** Gabinete: montantes con numeración, paneles laterales, techo ventilado, puerta frontal de cristal (sin raycast) y espacios vacíos. */
export function Gabinete({ uTotal, ocupadas, alerta, resalte, editando = false, libreSel = null, onLibre }: { uTotal: number; ocupadas: boolean[]; alerta: string | null; resalte: boolean; editando?: boolean; libreSel?: number | null; onLibre?: (u: number) => void }) {
  const h = uTotal * UH, tex = useMemo(() => texU(uTotal), [uTotal]), pm = alerta || resalte ? M.posteSel : M.poste
  const huecos = useMemo(() => { const r: [number, number][] = []; let ini = -1; for (let u = 1; u <= uTotal + 1; u++) { const lib = u <= uTotal && !ocupadas[u]; if (lib && ini < 0) ini = u; if (!lib && ini >= 0) { r.push([ini, u - 1]); ini = -1 } } return r }, [uTotal, ocupadas])
  const grilla = useMemo(() => { const v: number[] = []; for (let u = 0; u <= uTotal; u++) v.push(-0.28, 0.05 + u * UH, 0, 0.28, 0.05 + u * UH, 0); return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v, 3)) }, [uTotal])
  const libres = useMemo(() => Array.from({ length: uTotal }, (_, i) => i + 1).filter(u => !ocupadas[u]), [uTotal, ocupadas])
  return <group>
    <lineSegments geometry={grilla} material={editando ? M.grillaEd : M.grilla} position={[0, 0, 0.343]} raycast={() => null} renderOrder={4} />
    {editando && libres.map(u => <group key={u} position={[0, 0.05 + (u - 0.5) * UH, 0.3425]}>
      <mesh geometry={BOX} material={libreSel === u ? M.libreSel : M.libre} scale={[0.56, UH - 0.004, 0.002]} onClick={e => { e.stopPropagation(); onLibre?.(u) }} onPointerOver={e => { e.stopPropagation(); document.body.style.cursor = 'copy' }} onPointerOut={() => { document.body.style.cursor = '' }} />
      {libreSel === u && [[0, (UH - 0.004) / 2, 0.56, 0.003], [0, -(UH - 0.004) / 2, 0.56, 0.003], [-0.28, 0, 0.003, UH - 0.004], [0.28, 0, 0.003, UH - 0.004]].map(([bx, by, bw, bh], i) => <mesh key={i} geometry={BOX} material={M.contorno} position={[bx, by, 0.002]} scale={[bw, bh, 0.002]} raycast={() => null} />)}</group>)}
    {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz], i) => <Cj key={i} p={[sx * 0.3, h / 2 + 0.05, sz * 0.31]} s={[0.025, h + 0.1, 0.025]} m={pm} nr />)}
    <Cj p={[0, 0.045, 0]} s={[0.62, 0.02, 0.65]} m={M.chasisOsc} nr /><Cj p={[0, h + 0.095, 0]} s={[0.62, 0.02, 0.65]} m={M.chasisOsc} nr />
    {[-0.18, -0.06, 0.06, 0.18].map(z => <Cj key={z} p={[0, h + 0.1062, z]} s={[0.4, 0.002, 0.03]} m={M.rejilla} nr />)}
    {[-1, 1].map(s => <group key={s}><Cj p={[s * 0.309, h / 2 + 0.05, 0]} s={[0.004, h, 0.6]} m={M.panelLat} nr /><mesh position={[s * 0.275, 0.05 + h / 2, 0.3085]} rotation={[0, 0, 0]} raycast={() => null}><planeGeometry args={[0.03, h]} /><meshBasicMaterial map={tex} toneMapped={false} /></mesh></group>)}
    {huecos.map(([a, b]) => <Cj key={a} p={[0, 0.05 + ((a - 1 + b) / 2) * UH, 0.2]} s={[0.56, (b - a + 1) * UH - 0.004, 0.01]} m={M.vacio} nr />)}
    {/* puerta frontal de cristal con marco y manilla */}
    <group position={[0, 0.05 + h / 2, 0.338]}>
      <Cj p={[0, 0, 0]} s={[0.6, h, 0.004]} m={M.vidrioRack} nr />
      {[-1, 1].map(s => <Cj key={s} p={[s * 0.298, 0, 0]} s={[0.012, h, 0.008]} m={M.chasisOsc} nr />)}{[-1, 1].map(s => <Cj key={s} p={[0, s * (h / 2 - 0.006), 0]} s={[0.6, 0.012, 0.008]} m={M.chasisOsc} nr />)}
      <Cj p={[0.27, 0, 0.012]} s={[0.012, 0.12, 0.012]} m={M.oreja} nr />
    </group>
  </group>
}

/** Patch cord: curva suave entre dos puertos del frente; solo entre puertos conectados por un cable real del proyecto. */
export function PatchCord({ a, b, color, activo }: { a: V3; b: V3; color: string; activo: boolean }) {
  const geo = useMemo(() => { const m = new THREE.Vector3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.max(a[2], b[2]) + 0.05 + Math.min(0.14, Math.hypot(a[0] - b[0], a[1] - b[1]) * 0.5))
    const cv = new THREE.CatmullRomCurve3([new THREE.Vector3(...a), new THREE.Vector3(a[0], a[1], a[2] + 0.03), m, new THREE.Vector3(b[0], b[1], b[2] + 0.03), new THREE.Vector3(...b)]); return new THREE.TubeGeometry(cv, 28, 0.0026, 6) }, [a[0], a[1], a[2], b[0], b[1], b[2]])
  const mat = useMemo(() => std(color, 0.6), [color])
  return <group><mesh geometry={geo} material={activo ? LED.act : mat} raycast={() => null} />{[a, b].map((q, i) => <mesh key={i} geometry={BOX} material={M.conector} position={[q[0], q[1], q[2] + 0.006]} scale={[0.011, 0.008, 0.012]} raycast={() => null} />)}</group>
}

export type EstDisp = 'ok' | 'apagado' | 'sin_enlace' | 'sin_salida' | string
const ledAP = (e: EstDisp) => e === 'ok' ? LED.ok : e === 'apagado' ? LED.apagado : LED.aviso
/** AP de techo: carcasa blanca con cúpula, LED, soporte de montaje y entrada Ethernet. Se ubica con su centro en y = 0. */
export function AP3D({ estado, sel }: { estado: EstDisp; sel: boolean }) {
  const off = estado === 'apagado'
  return <group>
    <mesh geometry={CIL} material={M.apBlanco} position={[0, 0, 0]} scale={[0.17, 0.028, 0.17]} castShadow raycast={() => null} />
    <mesh geometry={ESF} material={M.apBlanco} position={[0, -0.012, 0]} scale={[0.15, 0.03, 0.15]} raycast={() => null} />
    <mesh geometry={CIL} material={M.apOsc} position={[0, 0.026, 0]} scale={[0.07, 0.014, 0.07]} raycast={() => null} />
    <mesh geometry={CIL} material={M.apOsc} position={[0, 0.095, 0]} scale={[0.006, 0.14, 0.006]} raycast={() => null} />
    <mesh geometry={CIL} material={M.apOsc} position={[0, 0.165, 0]} scale={[0.05, 0.006, 0.05]} raycast={() => null} />
    <mesh geometry={BOX} material={M.cavidad} position={[0.15, 0.002, 0]} scale={[0.03, 0.014, 0.022]} raycast={() => null} />
    <mesh geometry={CIL} material={M.apBorde} position={[0, 0.0, 0]} scale={[0.176, 0.006, 0.176]} raycast={() => null} />
    <mesh geometry={CIL} material={ledAP(estado)} position={[0, -0.046, 0]} scale={[0.115, 0.004, 0.115]} raycast={() => null} />
    <mesh geometry={ESF} material={ledAP(estado)} position={[0, -0.04, 0.07]} scale={[0.02, 0.01, 0.02]} raycast={() => null} />
    {off && <mesh geometry={CIL} material={M.panelLat} position={[0, 0, 0]} scale={[0.172, 0.03, 0.172]} raycast={() => null} />}
    {sel && <mesh position={[0, -0.01, 0]} rotation={[Math.PI / 2, 0, 0]} raycast={() => null}><torusGeometry args={[0.22, 0.008, 6, 36]} /><primitive object={M.naranja} attach="material" /></mesh>}
  </group>
}
/** Cámara IP tipo domo (representación genérica): base, cúpula de cristal con lente visible, soporte, Ethernet y LED. Centro en y = 0 (la base queda arriba). */
export function Camara3D({ estado, sel }: { estado: EstDisp; sel: boolean }) {
  return <group>
    <mesh geometry={CIL} material={M.apBlanco} position={[0, 0.085, 0]} scale={[0.09, 0.012, 0.09]} raycast={() => null} />
    <mesh geometry={CIL} material={M.apOsc} position={[0, 0.06, 0]} scale={[0.04, 0.04, 0.04]} raycast={() => null} />
    <mesh geometry={CIL} material={M.camOsc} position={[0, 0.02, 0]} scale={[0.085, 0.035, 0.085]} raycast={() => null} />
    <mesh geometry={CIL} material={M.apBlanco} position={[0, 0.0, 0]} scale={[0.088, 0.004, 0.088]} raycast={() => null} />
    <mesh geometry={ESF} material={M.domo} position={[0, 0, 0]} scale={[0.075, 0.07, 0.075]} raycast={() => null} />
    <mesh geometry={ESF} material={M.lente} position={[0, -0.01, 0.025]} scale={[0.034, 0.034, 0.034]} raycast={() => null} />
    <mesh geometry={ESF} material={M.brillo} position={[0.008, -0.002, 0.048]} scale={[0.007, 0.007, 0.007]} raycast={() => null} />
    <mesh geometry={BOX} material={M.cavidad} position={[0.095, 0.085, 0]} scale={[0.02, 0.012, 0.016]} raycast={() => null} />
    <mesh geometry={ESF} material={ledAP(estado)} position={[-0.07, 0.03, 0.03]} scale={[0.012, 0.012, 0.012]} raycast={() => null} />
    {sel && <mesh position={[0, 0.02, 0]} rotation={[Math.PI / 2, 0, 0]} raycast={() => null}><torusGeometry args={[0.16, 0.008, 6, 32]} /><primitive object={M.naranja} attach="material" /></mesh>}
  </group>
}
/** Contorno discreto en el suelo para puestos de trabajo (reemplaza las cajas de selección). */
export function ContornoSuelo({ w = 1.5, d = 1.5, z = 0.28 }: { w?: number; d?: number; z?: number }) {
  return <group position={[0, 0.012, z]}>{[[0, -d / 2, w, 0.025], [0, d / 2, w, 0.025], [-w / 2, 0, 0.025, d], [w / 2, 0, 0.025, d]].map(([x, zz, sw, sd], i) => <mesh key={i} geometry={BOX} material={M.naranja} position={[x, 0, zz]} scale={[sw, 0.006, sd]} raycast={() => null} />)}</group>
}
