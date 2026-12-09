/** Componentes 3D modulares de arquitectura y mobiliario (etapa 9.1). Solo visuales: no leen ni modifican datos de ingeniería.
 *  Geometrías y materiales se crean una sola vez y se reutilizan en toda la escena. */
import { useMemo } from 'react'
import * as THREE from 'three'
import { useRef, useLayoutEffect } from 'react'
import { useFrame } from '@react-three/fiber'
import { matTextura, textura, type TipoTextura } from './Texturas'
import type { Ambiente, Abertura, Muro as MuroT, MaterialMuro } from '../engine/types'

export const BOX = new THREE.BoxGeometry(1, 1, 1), CIL = new THREE.CylinderGeometry(1, 1, 1, 14), ESF = new THREE.SphereGeometry(1, 10, 8), PLANO = new THREE.PlaneGeometry(1, 1)
export const std = (color: string, rough = 0.7, metal = 0, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra })
export const MAT = {
  madera: std('#9A6B43', 0.65), maderaClara: std('#C4A07A', 0.6), maderaOscura: std('#6F4E37', 0.6),
  plastico: std('#3B3E46', 0.55), plasticoClaro: std('#D4D4D8', 0.5), metal: std('#B4B6BC', 0.38, 0.85, { map: textura('metal') }), metalOscuro: std('#5B5B63', 0.42, 0.8, { map: textura('metal') }), archivo: std('#B9C1CB', 0.45, 0.6, { map: textura('metal') }), planta: std('#3F7D4E', 0.85), maceta: std('#E7E5E4', 0.5),
  tela: std('#4C5565', 0.95), pantalla: std('#0B1220', 0.25, 0, { emissive: '#1E3A5F', emissiveIntensity: 0.55 }),
  marco: std('#E5E7EB', 0.45, 0.2), zocalo: std('#6B7078', 0.7),
  vidrio: std('#BFD7DE', 0.05, 0.1, { transparent: true, opacity: 0.28, depthWrite: false }),
}
/** Materiales de pared y piso con opacidad variable, uno por combinación (se reutilizan). */
const cache = new Map<string, THREE.MeshStandardMaterial>()
const matOp = (color: string, op: number, rough = 0.85, tex?: TipoTextura) => { if (tex) return matTextura(tex, color, rough, 0, op < 1 ? { transparent: true, opacity: op, depthWrite: false } : {});  const k = `${color}|${op}|${rough}`; let m = cache.get(k); if (!m) { m = std(color, rough, 0, op < 1 ? { transparent: true, opacity: op, depthWrite: false } : {}); cache.set(k, m) } return m }
const COLOR_MURO: Record<MaterialMuro, string> = { hormigon: '#A3A6AB', ladrillo: '#9C5B45', tabique: '#E4E5E8', madera: '#A97C50', vidrio: '#BFD7DE' }
const PISO_USO: Record<Ambiente['uso'], { c: string; r: number; t: TipoTextura }> = { general: { c: '#FFFFFF', r: 0.55, t: 'madera' }, telecom: { c: '#D8DADD', r: 0.85, t: 'hormigon' }, recepcion: { c: '#FFFFFF', r: 0.3, t: 'ceramica' }, reuniones: { c: '#FFFFFF', r: 0.5, t: 'maderaOscura' }, ducto: { c: '#BFC2C6', r: 0.9, t: 'hormigon' } }
/** Textura y tinte de cada material de muro (el tinte conserva el color configurado; la textura aporta el relieve). */
const TEX_MURO: Partial<Record<MaterialMuro, { t: TipoTextura; c: string }>> = { hormigon: { t: 'hormigon', c: '#EDEEF0' }, ladrillo: { t: 'ladrillo', c: '#FFFFFF' }, tabique: { t: 'pintura', c: '#E6E7EA' }, madera: { t: 'madera', c: '#F2E4D2' } }
export const matPiso = (t: TipoTextura, c = '#FFFFFF', r = 0.7) => matTextura(t, c, r)

type V3 = [number, number, number]
export const Caja = ({ p, s, m, sombra = false, ry = 0, rz = 0 }: { p: V3; s: V3; m: THREE.Material; sombra?: boolean; ry?: number; rz?: number }) => <mesh geometry={BOX} material={m} position={p} scale={s} rotation={[0, ry, rz]} castShadow={sombra} receiveShadow />
const Cil = ({ p, r, h, m, sombra = false }: { p: V3; r: number; h: number; m: THREE.Material; sombra?: boolean }) => <mesh geometry={CIL} material={m} position={p} scale={[r, h, r]} castShadow={sombra} />

/** Silla ergonómica: base de cinco patas con ruedas, columna, asiento, respaldo y apoyabrazos. Mira hacia -z. */
export function Silla({ p = [0, 0, 0], ry = 0 }: { p?: V3; ry?: number }) {
  return <group position={p} rotation={[0, ry, 0]}>
    {[0, 1, 2, 3, 4].map(i => <group key={i} rotation={[0, (i * 2 * Math.PI) / 5, 0]}><Caja p={[0.15, 0.085, 0]} s={[0.3, 0.025, 0.04]} m={MAT.metalOscuro} /><mesh geometry={ESF} material={MAT.plastico} position={[0.29, 0.03, 0]} scale={0.03} /></group>)}
    <Cil p={[0, 0.25, 0]} r={0.025} h={0.3} m={MAT.metal} />
    <Caja p={[0, 0.46, 0]} s={[0.46, 0.07, 0.46]} m={MAT.tela} sombra />
    <Caja p={[0, 0.78, 0.22]} s={[0.42, 0.5, 0.06]} m={MAT.tela} sombra rz={0} />
    <Caja p={[0, 0.52, 0.2]} s={[0.05, 0.12, 0.05]} m={MAT.metalOscuro} />
    {[-1, 1].map(s => <group key={s}><Caja p={[s * 0.25, 0.57, 0.02]} s={[0.05, 0.03, 0.26]} m={MAT.plastico} /><Caja p={[s * 0.25, 0.52, 0.1]} s={[0.03, 0.1, 0.03]} m={MAT.metalOscuro} /></group>)}
  </group>
}
/** Puesto de trabajo completo (se centra en la posición del dispositivo; el escritorio mide 1,2 × 0,65 m). */
export function Puesto({ tipo = 'pc' }: { tipo?: 'pc' | 'telefono' | 'impresora' }) {
  if (tipo === 'impresora') return <group><Caja p={[0, 0.4, 0]} s={[0.6, 0.8, 0.5]} m={MAT.plasticoClaro} sombra /><Caja p={[0, 0.9, 0]} s={[0.5, 0.2, 0.42]} m={MAT.plastico} sombra /><Caja p={[0, 0.82, 0.18]} s={[0.4, 0.02, 0.2]} m={MAT.plasticoClaro} /></group>
  return <group>
    {/* escritorio */}
    <Caja p={[0, 0.72, 0]} s={[1.2, 0.04, 0.65]} m={MAT.maderaClara} sombra />
    {[[-0.57, -0.29], [0.57, -0.29], [-0.57, 0.29], [0.57, 0.29]].map(([x, z], i) => <Caja key={i} p={[x, 0.35, z]} s={[0.04, 0.7, 0.04]} m={MAT.metalOscuro} />)}
    <Caja p={[0, 0.58, -0.3]} s={[1.14, 0.22, 0.02]} m={MAT.madera} />
    <Caja p={[0, 0.69, 0]} s={[1.1, 0.03, 0.55]} m={MAT.metalOscuro} />
    {tipo === 'pc' ? <>
      {/* monitor */}
      <Cil p={[0, 0.7475, -0.15]} r={0.09} h={0.015} m={MAT.plastico} />
      <Caja p={[0, 0.85, -0.17]} s={[0.04, 0.2, 0.025]} m={MAT.metalOscuro} />
      <Caja p={[0, 1.03, -0.17]} s={[0.54, 0.32, 0.03]} m={MAT.plastico} sombra />
      <Caja p={[0, 1.03, -0.152]} s={[0.5, 0.28, 0.004]} m={MAT.pantalla} />
      {/* teclado y mouse */}
      <Caja p={[0, 0.7475, 0.12]} s={[0.42, 0.015, 0.14]} m={MAT.plastico} />
      <Caja p={[0.3, 0.75, 0.12]} s={[0.06, 0.02, 0.1]} m={MAT.plastico} />
      {/* gabinete bajo el escritorio */}
      <Caja p={[0.38, 0.21, -0.02]} s={[0.2, 0.42, 0.42]} m={MAT.plastico} sombra />
      <Caja p={[0.38, 0.34, 0.195]} s={[0.12, 0.012, 0.004]} m={MAT.metal} />
      <AccesoriosEscritorio />
    </> : <>
      <Caja p={[0, 0.755, -0.05]} s={[0.22, 0.06, 0.2]} m={MAT.plasticoClaro} sombra /><Caja p={[-0.16, 0.77, -0.05]} s={[0.04, 0.03, 0.14]} m={MAT.plastico} />
    </>}
    <Silla p={[0, 0, 0.62]} />
  </group>
}

/** Mesa de reuniones con sillas y pantalla, dentro del ambiente (solo si cabe con holgura). */
export function SalaReuniones({ a }: { a: Ambiente }) {
  const L = Math.min(3.6, a.w - 3), n = Math.max(2, Math.floor(L / 0.7)), cx = a.x + a.w / 2, cz = a.z + a.d / 2
  if (a.w < 4.5 || a.d < 2.4) return null
  return <group position={[cx, 0, cz]}>
    <Caja p={[0, 0.74, 0]} s={[L, 0.05, 0.95]} m={MAT.maderaOscura} sombra />
    {[-0.4, 0.4].map(f => <Caja key={f} p={[f * L, 0.37, 0]} s={[0.08, 0.74, 0.7]} m={MAT.metalOscuro} />)}
    {Array.from({ length: n }, (_, i) => { const x = (i - (n - 1) / 2) * (L / n); return [<Silla key={`a${i}`} p={[x, 0, -0.78]} ry={Math.PI} />, <Silla key={`b${i}`} p={[x, 0, 0.78]} />] })}
    <group position={[a.w / 2 - 0.25, 0, 0]} rotation={[0, -Math.PI / 2, 0]}><Caja p={[0, 1.45, 0]} s={[1.3, 0.75, 0.05]} m={MAT.plastico} sombra /><Caja p={[0, 1.45, 0.028]} s={[1.24, 0.69, 0.004]} m={MAT.pantalla} /><Caja p={[0, 0.8, -0.05]} s={[0.06, 0.6, 0.06]} m={MAT.metalOscuro} /></group>
  </group>
}
/** Mostrador de recepción con una silla detrás. */
export function Recepcion({ a }: { a: Ambiente }) {
  if (a.w < 3 || a.d < 2) return null
  return <group position={[a.x + a.w / 2, 0, a.z + a.d * 0.55]}>
    <Caja p={[0, 0.5, 0]} s={[2.2, 1.0, 0.55]} m={MAT.madera} sombra /><Caja p={[0, 1.03, 0.03]} s={[2.3, 0.05, 0.7]} m={MAT.maderaClara} sombra />
    <Silla p={[0, 0, -0.75]} ry={Math.PI} />
  </group>
}
export function Ambientacion({ ambientes }: { ambientes: Ambiente[] }) {
  return <group>{ambientes.map(a => a.uso === 'reuniones' ? <SalaReuniones key={a.id} a={a} /> : a.uso === 'recepcion' ? <Recepcion key={a.id} a={a} /> : null)}</group>
}
/** Pisos diferenciados por ambiente (madera, hormigón pulido, cerámica). Los más grandes van debajo; sin raycast para no interferir con la edición. */
export function PisosAmbiente({ ambientes, W, D }: { ambientes: Ambiente[]; W: number; D: number }) {
  const orden = useMemo(() => [...ambientes].sort((x, y) => y.w * y.d - x.w * x.d), [ambientes])
  return <group>{orden.map((a, i) => { const f = PISO_USO[a.uso] ?? PISO_USO.general, w = Math.min(a.w, W - a.x), d = Math.min(a.d, D - a.z)
    return <mesh key={a.id} geometry={PLANO} material={matOp(f.c, 1, f.r, f.t)} position={[a.x + w / 2, 0.004 + i * 0.002, a.z + d / 2]} rotation={[-Math.PI / 2, 0, 0]} scale={[w, d, 1]} receiveShadow raycast={() => null} /> })}</group>
}

/** Tramo local a una pared: grupo centrado y orientado según el segmento a→b (eje x local = largo de la pared). */
const Tramo = ({ a, b, y0 = 0, children, onClick }: { a: [number, number]; b: [number, number]; y0?: number; children: React.ReactNode; onClick?: () => void }) => {
  const ang = Math.atan2(b[1] - a[1], b[0] - a[0])
  return <group position={[(a[0] + b[0]) / 2, y0, (a[1] + b[1]) / 2]} rotation={[0, -ang, 0]} onClick={onClick ? e => { e.stopPropagation(); onClick() } : undefined}>{children}</group>
}
export const CORTE = 1.1 // altura del antepecho sólido del corte de visibilidad (solo visual)
/** Pieza de muro. Con `corte`, la parte sobre CORTE se vuelve translúcida para ver el interior sin cambiar la geometría usada por los cálculos. */
export function MuroPieza({ a, b, y0 = 0, h, op, mat, esp, onClick, corte, zocalo, color }: { color?: string; a: [number, number]; b: [number, number]; y0?: number; h: number; op: number; mat: MaterialMuro; esp: number; onClick?: () => void; corte?: boolean; zocalo?: boolean }) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.01 || h < 0.01) return null
  const col = COLOR_MURO[mat], vid = mat === 'vidrio', piezas: [number, number, number][] = [] // [y inicio, alto, opacidad]
  if (corte && !vid && y0 + h > CORTE + 0.01) { if (y0 < CORTE) piezas.push([y0, CORTE - y0, op]); piezas.push([Math.max(y0, CORTE), y0 + h - Math.max(y0, CORTE), op * 0.2]) } else piezas.push([y0, h, vid ? Math.min(op, 0.28) : op])
  return <Tramo a={a} b={b} onClick={onClick}>
    {piezas.map(([ys, hh, o], i) => <mesh key={i} geometry={BOX} material={vid ? MAT.vidrio : color ? matOp(color, o, mat === 'madera' ? 0.6 : 0.88, mat === 'madera' ? 'madera' : 'pintura') : TEX_MURO[mat] ? matOp(TEX_MURO[mat]!.c, o, mat === 'madera' ? 0.6 : 0.9, TEX_MURO[mat]!.t) : matOp(col, o, 0.85)} position={[0, ys + hh / 2, 0]} scale={[L, hh, esp]} castShadow={o >= 0.9} receiveShadow raycast={corte && o < op ? () => null : undefined} />)}
    {zocalo && y0 === 0 && !vid && op > 0.5 && <mesh geometry={BOX} material={MAT.zocalo} position={[0, 0.05, 0]} scale={[L, 0.1, esp + 0.03]} raycast={() => null} />}
  </Tramo>
}
/** Marco de puerta + hoja con manilla que gira sobre la bisagra (borde izquierdo). Solo visual: dimensiones y posición no cambian y los cálculos de cobertura no la leen.
 *  `abierta`/`onToggle` vienen de fuera para reutilizar la misma interacción en el recorrido en primera persona. */
export const ANGULO_PUERTA = -Math.PI * 0.5
export function Puerta({ a, b, esp, alto = 2.1, op = 1, abierta = false, onToggle }: { a: [number, number]; b: [number, number]; esp: number; alto?: number; op?: number; abierta?: boolean; onToggle?: () => void }) {
  const w = Math.hypot(b[0] - a[0], b[1] - a[1]), hh = Math.min(alto, 2.1), t = esp + 0.04, hoja = useRef<THREE.Group>(null), ang = useRef(0)
  useFrame((_, dt) => { const g = hoja.current; if (!g) return; const meta = abierta ? ANGULO_PUERTA : 0; if (Math.abs(meta - ang.current) < 0.002) { if (ang.current !== meta) { ang.current = meta; g.rotation.y = meta } return } ang.current += (meta - ang.current) * (1 - Math.exp(-7 * dt)); g.rotation.y = ang.current })
  const mad = op < 1 ? matOp('#B58A5C', Math.max(op, 0.2), 0.6) : MAT.madera, px = -w / 2 + 0.05
  return <Tramo a={a} b={b}>
    <Caja p={[-w / 2 + 0.025, hh / 2, 0]} s={[0.05, hh, t]} m={MAT.marco} /><Caja p={[w / 2 - 0.025, hh / 2, 0]} s={[0.05, hh, t]} m={MAT.marco} /><Caja p={[0, hh - 0.025, 0]} s={[w, 0.05, t]} m={MAT.marco} />
    <group ref={hoja} position={[px, 0, 0]} onClick={onToggle ? e => { e.stopPropagation(); onToggle() } : undefined} onPointerOver={onToggle ? e => { e.stopPropagation(); document.body.style.cursor = 'pointer' } : undefined} onPointerOut={onToggle ? () => { document.body.style.cursor = '' } : undefined}>
      <mesh geometry={BOX} material={mad} position={[(w - 0.1) / 2, (hh - 0.05) / 2, 0]} scale={[w - 0.1, hh - 0.05, 0.04]} castShadow />
      {[-1, 1].map(s => <group key={s}><Caja p={[w - 0.17, 1.0, s * 0.035]} s={[0.12, 0.02, 0.02]} m={MAT.metal} /><Caja p={[w - 0.12, 1.0, s * 0.025]} s={[0.025, 0.025, 0.03]} m={MAT.metal} /></group>)}
      {[0.25, hh - 0.35].map((y, k) => <Caja key={k} p={[0, y, 0]} s={[0.025, 0.1, 0.05]} m={MAT.metalOscuro} />)}
    </group>
  </Tramo>
}
/** Ventana: marco perimetral, travesaño central y cristal con profundidad (el antepecho y el dintel los dibuja el muro). */
export function Ventana({ a, b, y0, h, esp, op = 1, luz }: { a: [number, number]; b: [number, number]; y0: number; h: number; esp: number; op?: number; luz?: 1 | -1 }) {
  const w = Math.hypot(b[0] - a[0], b[1] - a[1]); if (h < 0.05) return null
  const t = esp + 0.04, f = 0.05, v = op < 1 ? matOp('#E5E7EB', Math.max(op, 0.2), 0.45) : MAT.marco
  return <Tramo a={a} b={b} y0={y0}>
    <mesh geometry={BOX} material={v} position={[0, f / 2, 0]} scale={[w, f, t]} /><mesh geometry={BOX} material={v} position={[0, h - f / 2, 0]} scale={[w, f, t]} />
    <mesh geometry={BOX} material={v} position={[-w / 2 + f / 2, h / 2, 0]} scale={[f, h, t]} /><mesh geometry={BOX} material={v} position={[w / 2 - f / 2, h / 2, 0]} scale={[f, h, t]} />
    {w > 1.2 && <mesh geometry={BOX} material={v} position={[0, h / 2, 0]} scale={[0.035, h, t * 0.8]} />}
    <mesh geometry={BOX} material={MAT.vidrio} position={[0, h / 2, 0]} scale={[w - 2 * f, h - 2 * f, 0.012]} raycast={() => null} />
    <mesh geometry={BOX} material={v} position={[0, -0.02, esp / 2 + 0.03]} scale={[w + 0.06, 0.03, 0.08]} />
    {luz && op >= 0.9 && <mesh geometry={PLANO} material={matLuz()} position={[0, -y0 + 0.014, luz * (esp / 2 + 0.95)]} rotation={[-Math.PI / 2, 0, luz > 0 ? 0 : Math.PI]} scale={[w * 0.95, 1.9, 1]} raycast={() => null} />}
  </Tramo>
}
export type { MuroT, Abertura }

/** Mancha de luz natural bajo cada ventana: un solo material compartido con degradado (aditivo, sin luces dinámicas). */
let _luz: THREE.MeshBasicMaterial | null = null
const matLuz = () => { if (_luz) return _luz
  const c = document.createElement('canvas'); c.width = 64; c.height = 128; const g = c.getContext('2d')!, gr = g.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, 'rgba(255,244,214,0.55)'); gr.addColorStop(0.6, 'rgba(255,244,214,0.14)'); gr.addColorStop(1, 'rgba(255,244,214,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 128)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; _luz = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }); return _luz }

/** Cielo raso modular (paneles 0,60 m con perfilería), luminarias LED empotradas y moldura perimetral. Solo se ve desde abajo (la cara superior no se dibuja), no proyecta sombra ni intercepta clics.
 *  `alt` = altura interior del piso: se adapta sola a cada piso. No forma parte del inventario ni del presupuesto. */
export function CieloRaso({ x0, x1, z0, z1, alt }: { x0: number; x1: number; z0: number; z1: number; alt: number }) {
  const w = x1 - x0, d = z1 - z0, ref = useRef<THREE.InstancedMesh>(null), y = alt - 0.012
  const pos = useMemo(() => { const out: [number, number][] = []; for (let x = x0 + 1.5; x < x1 - 0.6; x += 3) for (let z = z0 + 1.5; z < z1 - 0.6; z += 3) out.push([x, z]); return out.slice(0, 120) }, [x0, x1, z0, z1])
  useLayoutEffect(() => { const m = ref.current; if (!m) return; const o = new THREE.Object3D(); pos.forEach(([x, z], i) => { o.position.set(x, y - 0.002, z); o.rotation.set(Math.PI / 2, 0, 0); o.scale.set(0.58, 0.58, 1); o.updateMatrix(); m.setMatrixAt(i, o.matrix) }); m.instanceMatrix.needsUpdate = true }, [pos, y])
  const mat = useMemo(() => matTextura('cielo', '#FFFFFF', 0.95, 0, { emissive: '#8C8C88' }), [])
  if (w < 1 || d < 1) return null
  return <group raycast={() => null}>
    <mesh geometry={PLANO} material={mat} position={[(x0 + x1) / 2, y, (z0 + z1) / 2]} rotation={[Math.PI / 2, 0, 0]} scale={[w, d, 1]} raycast={() => null} />
    <instancedMesh ref={ref} args={[PLANO, LUMINARIA, pos.length]} raycast={() => null} frustumCulled={false} />
    {[[(x0 + x1) / 2, z0 + 0.03, w, 0.06], [(x0 + x1) / 2, z1 - 0.03, w, 0.06], [x0 + 0.03, (z0 + z1) / 2, 0.06, d], [x1 - 0.03, (z0 + z1) / 2, 0.06, d]].map(([cx, cz, sx, sz], i) => <mesh key={i} geometry={BOX} material={MAT.marco} position={[cx, y - 0.01, cz]} scale={[sx, 0.03, sz]} raycast={() => null} />)}
  </group>
}
const LUMINARIA = new THREE.MeshBasicMaterial({ color: '#FFFDF2', toneMapped: false })

/** Los elementos decorativos nunca interceptan la selección de equipos, puertos ni cables. */
function SinRayo({ children }: { children: React.ReactNode }) {
  const g = useRef<THREE.Group>(null)
  useLayoutEffect(() => { g.current?.traverse(o => { if ((o as THREE.Mesh).isMesh) o.raycast = () => {} }) })
  return <group ref={g}>{children}</group>
}
export const Planta = ({ p = [0, 0, 0] as V3, s = 1 }: { p?: V3; s?: number }) => <group position={p} scale={s}>
  <Cil p={[0, 0.17, 0]} r={0.17} h={0.34} m={MAT.maceta} /><mesh geometry={ESF} material={MAT.planta} position={[0, 0.55, 0]} scale={[0.26, 0.3, 0.26]} /><mesh geometry={ESF} material={MAT.planta} position={[0.08, 0.78, 0.04]} scale={[0.17, 0.2, 0.17]} /></group>
export const Archivador = ({ p, ry = 0 }: { p: V3; ry?: number }) => <group position={p} rotation={[0, ry, 0]}>
  <Caja p={[0, 0.65, 0]} s={[0.46, 1.3, 0.6]} m={MAT.archivo} sombra />
  {[0.2, 0.55, 0.9, 1.15].map((y, i) => <group key={i}><Caja p={[0, y, 0.302]} s={[0.4, 0.02, 0.004]} m={MAT.metalOscuro} /><Caja p={[0, y + 0.08, 0.31]} s={[0.12, 0.02, 0.02]} m={MAT.metal} /></group>)}</group>
export const Credenza = ({ p, ry = 0, l = 1.4 }: { p: V3; ry?: number; l?: number }) => <group position={p} rotation={[0, ry, 0]}>
  <Caja p={[0, 0.38, 0]} s={[l, 0.7, 0.42]} m={MAT.maderaOscura} sombra /><Caja p={[0, 0.74, 0]} s={[l + 0.04, 0.03, 0.46]} m={MAT.maderaClara} sombra />
  {[-0.25, 0.25].map(k => <Caja key={k} p={[k * l * 1.7, 0.45, 0.215]} s={[0.12, 0.02, 0.01]} m={MAT.metal} />)}</group>
/** Accesorios de escritorio (lámpara, taza, papeles, planta pequeña): dentro de la huella del escritorio. */
export const AccesoriosEscritorio = () => <group>
  <Caja p={[-0.45, 0.75, -0.2]} s={[0.05, 0.015, 0.05]} m={MAT.metalOscuro} /><Caja p={[-0.45, 0.88, -0.2]} s={[0.012, 0.25, 0.012]} m={MAT.metalOscuro} /><Caja p={[-0.4, 1.0, -0.2]} s={[0.12, 0.015, 0.05]} m={MAT.plasticoClaro} />
  <Cil p={[0.5, 0.77, -0.05]} r={0.03} h={0.08} m={MAT.plasticoClaro} /><Caja p={[-0.42, 0.7425, 0.12]} s={[0.2, 0.006, 0.28]} m={MAT.marco} /><Planta p={[0.52, 0.7425, -0.22]} s={0.18} /></group>
/** Ambientación discreta: solo coloca piezas donde hay superficie libre y nunca cerca de puertas, equipos o racks (`evitar` = [x, z, radio]). */
export function Decoracion({ ambientes, evitar }: { ambientes: Ambiente[]; evitar: [number, number, number][] }) {
  const libre = (x: number, z: number, r = 0.9) => !evitar.some(([ex, ez, er]) => Math.hypot(ex - x, ez - z) < er + r)
  return <SinRayo>{ambientes.flatMap(a => {
    const out: React.ReactNode[] = [], m = 0.38, esq: [number, number, number][] = [[a.x + m, a.z + m, Math.PI / 2], [a.x + a.w - m, a.z + m, -Math.PI / 2], [a.x + m, a.z + a.d - m, Math.PI / 2], [a.x + a.w - m, a.z + a.d - m, -Math.PI / 2]]
    if (a.uso === 'general' && a.w >= 6 && a.d >= 4) { if (libre(esq[0][0], esq[0][1])) out.push(<Archivador key={a.id + 'a'} p={[esq[0][0], 0, esq[0][1] + 0.1]} ry={0} />); if (libre(esq[1][0] - 0.5, esq[1][1])) out.push(<Archivador key={a.id + 'b'} p={[esq[1][0] - 0.5, 0, esq[1][1] + 0.1]} />); if (libre(esq[3][0], esq[3][1] - 0.2)) out.push(<Planta key={a.id + 'p'} p={[esq[3][0], 0, esq[3][1] - 0.2]} />) }
    if (a.uso === 'recepcion' && a.w >= 3 && a.d >= 2) { if (libre(esq[0][0] + 0.2, esq[0][1] + 0.2, 0.7)) out.push(<Planta key={a.id + 'p'} p={[esq[0][0] + 0.2, 0, esq[0][1] + 0.2]} s={1.2} />); if (a.w >= 4.5 && libre(esq[1][0] - 0.2, esq[1][1] + 0.2, 0.7)) out.push(<Credenza key={a.id + 'c'} p={[esq[1][0] - 0.4, 0, esq[1][1] + 0.1]} l={1.0} />) }
    if (a.uso === 'reuniones' && a.w >= 4.5 && a.d >= 2.4) { if (libre(a.x + a.w / 2, a.z + a.d - m, 1.1)) out.push(<Credenza key={a.id + 'c'} p={[a.x + a.w / 2, 0, a.z + a.d - m]} ry={Math.PI} l={1.6} />); if (libre(esq[2][0] + 0.2, esq[2][1] - 0.2, 0.7)) out.push(<Planta key={a.id + 'p'} p={[esq[2][0] + 0.2, 0, esq[2][1] - 0.2]} s={1.15} />); if (libre(a.x + a.w / 2, a.z + m, 1.1)) out.push(<mesh key={a.id + 'w'} geometry={BOX} material={MAT.marco} position={[a.x + a.w / 2, 1.5, a.z + 0.06]} scale={[1.6, 0.9, 0.03]} />) }
    return out })}</SinRayo>
}
