/** Componentes 3D modulares de arquitectura y mobiliario (etapa 9.1). Solo visuales: no leen ni modifican datos de ingeniería.
 *  Geometrías y materiales se crean una sola vez y se reutilizan en toda la escena. */
import { useMemo } from 'react'
import * as THREE from 'three'
import type { Ambiente, Abertura, Muro as MuroT, MaterialMuro } from '../engine/types'

export const BOX = new THREE.BoxGeometry(1, 1, 1), CIL = new THREE.CylinderGeometry(1, 1, 1, 14), ESF = new THREE.SphereGeometry(1, 10, 8), PLANO = new THREE.PlaneGeometry(1, 1)
export const std = (color: string, rough = 0.7, metal = 0, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra })
export const MAT = {
  madera: std('#9A6B43', 0.65), maderaClara: std('#C4A07A', 0.6), maderaOscura: std('#6F4E37', 0.6),
  plastico: std('#2B2D31', 0.55), plasticoClaro: std('#D4D4D8', 0.5), metal: std('#A1A1AA', 0.35, 0.85), metalOscuro: std('#52525B', 0.4, 0.8),
  tela: std('#3F3F46', 0.95), pantalla: std('#0B1220', 0.25, 0, { emissive: '#1E3A5F', emissiveIntensity: 0.55 }),
  marco: std('#E5E7EB', 0.45, 0.2), zocalo: std('#6B7078', 0.7),
  vidrio: std('#BFD7DE', 0.05, 0.1, { transparent: true, opacity: 0.28, depthWrite: false }),
}
/** Materiales de pared y piso con opacidad variable, uno por combinación (se reutilizan). */
const cache = new Map<string, THREE.MeshStandardMaterial>()
const matOp = (color: string, op: number, rough = 0.85) => { const k = `${color}|${op}|${rough}`; let m = cache.get(k); if (!m) { m = std(color, rough, 0, op < 1 ? { transparent: true, opacity: op, depthWrite: false } : {}); cache.set(k, m) } return m }
const COLOR_MURO: Record<MaterialMuro, string> = { hormigon: '#A3A6AB', ladrillo: '#9C5B45', tabique: '#E4E5E8', madera: '#A97C50', vidrio: '#BFD7DE' }
const PISO_USO: Record<Ambiente['uso'], { c: string; r: number }> = { general: { c: '#B99671', r: 0.6 }, telecom: { c: '#8E9299', r: 0.8 }, recepcion: { c: '#CBCBC6', r: 0.3 }, reuniones: { c: '#8D6A4A', r: 0.55 }, ducto: { c: '#7A7F86', r: 0.9 } }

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
    return <mesh key={a.id} geometry={PLANO} material={matOp(f.c, 1, f.r)} position={[a.x + w / 2, 0.004 + i * 0.002, a.z + d / 2]} rotation={[-Math.PI / 2, 0, 0]} scale={[w, d, 1]} receiveShadow raycast={() => null} /> })}</group>
}

/** Tramo local a una pared: grupo centrado y orientado según el segmento a→b (eje x local = largo de la pared). */
const Tramo = ({ a, b, y0 = 0, children, onClick }: { a: [number, number]; b: [number, number]; y0?: number; children: React.ReactNode; onClick?: () => void }) => {
  const ang = Math.atan2(b[1] - a[1], b[0] - a[0])
  return <group position={[(a[0] + b[0]) / 2, y0, (a[1] + b[1]) / 2]} rotation={[0, -ang, 0]} onClick={onClick ? e => { e.stopPropagation(); onClick() } : undefined}>{children}</group>
}
export const CORTE = 1.1 // altura del antepecho sólido del corte de visibilidad (solo visual)
/** Pieza de muro. Con `corte`, la parte sobre CORTE se vuelve translúcida para ver el interior sin cambiar la geometría usada por los cálculos. */
export function MuroPieza({ a, b, y0 = 0, h, op, mat, esp, onClick, corte, zocalo }: { a: [number, number]; b: [number, number]; y0?: number; h: number; op: number; mat: MaterialMuro; esp: number; onClick?: () => void; corte?: boolean; zocalo?: boolean }) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.01 || h < 0.01) return null
  const col = COLOR_MURO[mat], vid = mat === 'vidrio', piezas: [number, number, number][] = [] // [y inicio, alto, opacidad]
  if (corte && !vid && y0 + h > CORTE + 0.01) { if (y0 < CORTE) piezas.push([y0, CORTE - y0, op]); piezas.push([Math.max(y0, CORTE), y0 + h - Math.max(y0, CORTE), op * 0.2]) } else piezas.push([y0, h, vid ? Math.min(op, 0.28) : op])
  return <Tramo a={a} b={b} onClick={onClick}>
    {piezas.map(([ys, hh, o], i) => <mesh key={i} geometry={BOX} material={vid ? MAT.vidrio : matOp(col, o, mat === 'madera' ? 0.6 : 0.85)} position={[0, ys + hh / 2, 0]} scale={[L, hh, esp]} castShadow={o >= 0.9} receiveShadow raycast={corte && o < op ? () => null : undefined} />)}
    {zocalo && y0 === 0 && !vid && op > 0.5 && <mesh geometry={BOX} material={MAT.zocalo} position={[0, 0.05, 0]} scale={[L, 0.1, esp + 0.03]} raycast={() => null} />}
  </Tramo>
}
/** Marco de puerta + hoja cerrada con manilla. */
export function Puerta({ a, b, esp, alto = 2.1, op = 1 }: { a: [number, number]; b: [number, number]; esp: number; alto?: number; op?: number }) {
  const w = Math.hypot(b[0] - a[0], b[1] - a[1]), hh = Math.min(alto, 2.1), t = esp + 0.04
  return <Tramo a={a} b={b}>
    <Caja p={[-w / 2 + 0.025, hh / 2, 0]} s={[0.05, hh, t]} m={MAT.marco} /><Caja p={[w / 2 - 0.025, hh / 2, 0]} s={[0.05, hh, t]} m={MAT.marco} /><Caja p={[0, hh - 0.025, 0]} s={[w, 0.05, t]} m={MAT.marco} />
    <mesh geometry={BOX} material={op < 1 ? matOp('#B58A5C', Math.max(op, 0.2), 0.6) : MAT.madera} position={[0, (hh - 0.05) / 2, 0]} scale={[w - 0.1, hh - 0.05, 0.04]} castShadow />
    {[-1, 1].map(s => <group key={s}><Caja p={[w / 2 - 0.12, 1.0, s * 0.035]} s={[0.12, 0.02, 0.02]} m={MAT.metal} /><Caja p={[w / 2 - 0.07, 1.0, s * 0.025]} s={[0.025, 0.025, 0.03]} m={MAT.metal} /></group>)}
  </Tramo>
}
/** Ventana: marco perimetral, travesaño central y cristal con profundidad (el antepecho y el dintel los dibuja el muro). */
export function Ventana({ a, b, y0, h, esp, op = 1 }: { a: [number, number]; b: [number, number]; y0: number; h: number; esp: number; op?: number }) {
  const w = Math.hypot(b[0] - a[0], b[1] - a[1]); if (h < 0.05) return null
  const t = esp + 0.04, f = 0.05, v = op < 1 ? matOp('#E5E7EB', Math.max(op, 0.2), 0.45) : MAT.marco
  return <Tramo a={a} b={b} y0={y0}>
    <mesh geometry={BOX} material={v} position={[0, f / 2, 0]} scale={[w, f, t]} /><mesh geometry={BOX} material={v} position={[0, h - f / 2, 0]} scale={[w, f, t]} />
    <mesh geometry={BOX} material={v} position={[-w / 2 + f / 2, h / 2, 0]} scale={[f, h, t]} /><mesh geometry={BOX} material={v} position={[w / 2 - f / 2, h / 2, 0]} scale={[f, h, t]} />
    {w > 1.2 && <mesh geometry={BOX} material={v} position={[0, h / 2, 0]} scale={[0.035, h, t * 0.8]} />}
    <mesh geometry={BOX} material={MAT.vidrio} position={[0, h / 2, 0]} scale={[w - 2 * f, h - 2 * f, 0.012]} raycast={() => null} />
    <mesh geometry={BOX} material={v} position={[0, -0.02, esp / 2 + 0.03]} scale={[w + 0.06, 0.03, 0.08]} />
  </Tramo>
}
export type { MuroT, Abertura }
