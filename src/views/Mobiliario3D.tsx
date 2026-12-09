/** Mobiliario referencial 3D (etapa 9.3.1b). Cada mueble se descompone en piezas (cajas/cilindros/esferas) que se dibujan con InstancedMesh:
 *  una sola llamada de dibujo por combinación geometría+material, sin importar cuántos muebles haya. No lee ni modifica datos técnicos. */
import { useMemo } from 'react'
import * as THREE from 'three'
import { useStore } from '../store'
import { MUEBLES, dimsDe, huellaMueble, advertencias } from '../engine/mobiliario'
import type { Mueble } from '../engine/types'
import { BOX, CIL, ESF, MAT, std } from './Arquitectura3D'
import { matTextura } from './Texturas'

const M = {
  tapa: matTextura('madera', '#E9D3B6', 0.55), tapaOsc: matTextura('madera', '#8A6040', 0.5), blanco: std('#E9ECEF', 0.5), gris: std('#8E949C', 0.55), grisOsc: std('#4A4F57', 0.5), metal: std('#C7CDD5', 0.5, 0.12), negro: MAT.plastico,
  tela: std('#5E7088', 0.95), telaClara: std('#9AA7B6', 0.95), cuero: std('#6B4E3A', 0.7), hoja: std('#4F8A52', 0.85), hoja2: std('#6AA66A', 0.85), maceta: std('#D8D2C8', 0.6), pizarra: std('#F4F6F8', 0.35), pantalla: MAT.pantalla,
  l1: std('#3F6FA3', 0.8), l2: std('#B5533C', 0.8), l3: std('#D8B04A', 0.8), l4: std('#4F8A52', 0.8), l5: std('#E5E7EB', 0.8), madera: MAT.madera, maderaOsc: MAT.maderaOscura,
}
type MK = keyof typeof M; type G = 'b' | 'c' | 'e'
type Parte = [G, MK, number, number, number, number, number, number] // geom, material, x, y(centro), z, sx, sy, sz (cilindro/esfera: sx = radio)
const B = (m: MK, x: number, y: number, z: number, sx: number, sy: number, sz: number): Parte => ['b', m, x, y, z, sx, sy, sz]
const C = (m: MK, x: number, y: number, z: number, r: number, h: number): Parte => ['c', m, x, y, z, r, h, r]
const E = (m: MK, x: number, y: number, z: number, r: number): Parte => ['e', m, x, y, z, r, r, r]
const LIB: MK[] = ['l1', 'l2', 'l3', 'l4', 'l5']
function libros(w: number, d: number, y: number, n: number, sem: number): Parte[] { const out: Parte[] = []; let x = -w / 2 + 0.05; for (let i = 0; i < n && x < w / 2 - 0.08; i++) { const a = 0.025 + ((sem + i * 7) % 4) * 0.008, h = 0.2 + ((sem * 3 + i * 5) % 4) * 0.035; out.push(B(LIB[(sem + i) % 5], x + a, y + h / 2, 0, a * 2, h, d * 0.7)); x += a * 2 + 0.01 } return out }
function escr(w: number, d: number, z0 = 0, tapa: MK = 'tapa'): Parte[] { return [B(tapa, 0, 0.73, z0, w, 0.035, d), B('grisOsc', -w / 2 + 0.03, 0.36, z0, 0.04, 0.72, d - 0.06), B('grisOsc', w / 2 - 0.03, 0.36, z0, 0.04, 0.72, d - 0.06), B('gris', 0, 0.55, z0 - d / 2 + 0.04, w - 0.1, 0.3, 0.02)] }
export function partesDe(m: Mueble): Parte[] {
  const { w, d, h } = dimsDe(m)
  switch (m.tipo) {
    case 'escritorio': return escr(w, d)
    case 'escritorioDoble': return [...escr(w, d / 2 - 0.02, d / 4), ...escr(w, d / 2 - 0.02, -d / 4), B('gris', 0, 0.93, 0, w, 0.36, 0.03)]
    case 'escritorioEjecutivo': return [B('tapaOsc', 0, 0.74, 0, w, 0.05, d), B('maderaOsc', -w / 2 + 0.25, 0.36, 0, 0.45, 0.72, d - 0.1), B('maderaOsc', w / 2 - 0.25, 0.36, 0, 0.45, 0.72, d - 0.1), B('maderaOsc', 0, 0.5, -d / 2 + 0.05, w - 0.9, 0.4, 0.03), B('negro', 0, 0.76, 0.15, 0.6, 0.012, 0.35)]
    case 'estacionGrupo': return [-0.7, 0.7].flatMap(x => [0.37, -0.37].flatMap(z => escr(1.3, 0.65, z).map(q => [q[0], q[1], q[2] + x, q[3], q[4], q[5], q[6], q[7]] as Parte))).concat([B('gris', 0, 0.9, 0, 2.7, 0.4, 0.04), B('gris', 0, 0.9, 0, 0.04, 0.4, 1.4)])
    case 'divisor': return [B('gris', 0, 0.8, 0, w, 0.5, 0.05), B('grisOsc', 0, 0.54, 0, w, 0.03, 0.06)]
    case 'cajonera': return [B('metal', 0, h / 2, 0, w, h, d), ...[0.12, 0.31, 0.5].map(y => B('grisOsc', 0, y, d / 2 + 0.003, w - 0.06, 0.15, 0.008)), ...[0.12, 0.31, 0.5].map(y => B('metal', 0, y + 0.04, d / 2 + 0.01, 0.12, 0.015, 0.012))]
    case 'archivadorAlto': case 'archivadorBajo': { const n = m.tipo === 'archivadorAlto' ? 4 : 2, hh = h / n; return [B('metal', 0, h / 2, 0, w, h, d), ...Array.from({ length: n }, (_, i) => B('grisOsc', 0, hh * (i + 0.5), d / 2 + 0.004, w - 0.05, hh - 0.04, 0.008)), ...Array.from({ length: n }, (_, i) => B('negro', 0, hh * (i + 0.5) + hh * 0.2, d / 2 + 0.014, 0.14, 0.02, 0.014))] }
    case 'estanteria': case 'biblioteca': { const n = m.tipo === 'biblioteca' ? 5 : 4, out: Parte[] = [B('blanco', -w / 2 + 0.015, h / 2, 0, 0.03, h, d), B('blanco', w / 2 - 0.015, h / 2, 0, 0.03, h, d), B('blanco', 0, h / 2, -d / 2 + 0.01, w, h, 0.02)]; for (let i = 0; i <= n; i++) { const y = 0.05 + (i * (h - 0.1)) / n; out.push(B('blanco', 0, y, 0, w - 0.06, 0.025, d)); if (i < n && i > 0 || (i === 0 && false)) out.push(...libros(w - 0.1, d, y + 0.012, m.tipo === 'biblioteca' ? 9 : 6, i)) } return out }
    case 'mostrador': return [B('blanco', 0, 0.5, 0, w, 1.0, d - 0.15), B('tapa', 0, 1.02, 0.03, w + 0.04, 0.05, d), B('tapaOsc', 0, 0.5, d / 2 - 0.06, w - 0.1, 0.8, 0.03), B('gris', 0, 1.12, -0.25, w - 0.2, 0.15, 0.04)]
    case 'sofa': return [B('tela', 0, 0.2, 0, w, 0.4, d), B('tela', 0, 0.55, -d / 2 + 0.12, w, 0.5, 0.2), B('telaClara', -w / 4 + 0.05, 0.46, 0.05, w / 2 - 0.2, 0.12, d - 0.3), B('telaClara', w / 4 - 0.05, 0.46, 0.05, w / 2 - 0.2, 0.12, d - 0.3), B('tela', -w / 2 + 0.09, 0.35, 0, 0.18, 0.5, d), B('tela', w / 2 - 0.09, 0.35, 0, 0.18, 0.5, d), ...[-1, 1].map(s => B('negro', s * (w / 2 - 0.1), 0.03, d / 2 - 0.1, 0.05, 0.06, 0.05))]
    case 'sillon': return [B('cuero', 0, 0.2, 0, w, 0.4, d), B('cuero', 0, 0.55, -d / 2 + 0.1, w, 0.5, 0.18), B('cuero', -w / 2 + 0.08, 0.35, 0, 0.16, 0.5, d), B('cuero', w / 2 - 0.08, 0.35, 0, 0.16, 0.5, d), B('maderaOsc', 0, 0.45, 0.05, w - 0.35, 0.1, d - 0.3)]
    case 'mesaCentro': return [B('tapaOsc', 0, 0.38, 0, w, 0.035, d), ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => B('grisOsc', a * (w / 2 - 0.05), 0.19, b * (d / 2 - 0.05), 0.04, 0.38, 0.04))]
    case 'mesaDescanso': return [C('tapa', 0, 0.72, 0, w / 2, 0.035), C('grisOsc', 0, 0.36, 0, 0.04, 0.72), C('grisOsc', 0, 0.01, 0, 0.3, 0.02)]
    case 'mesaReuniones': return [B('tapa', 0, 0.74, 0, w, 0.05, d), B('grisOsc', -w / 2 + 0.45, 0.36, 0, 0.08, 0.72, d * 0.6), B('grisOsc', w / 2 - 0.45, 0.36, 0, 0.08, 0.72, d * 0.6), B('negro', 0, 0.756, 0, 0.18, 0.012, 0.18)]
    case 'silla': case 'sillaVisita': return [B('tela', 0, 0.46, 0, 0.44, 0.06, 0.44), B('tela', 0, 0.74, -0.2, 0.42, 0.5, 0.05), ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => B('grisOsc', a * 0.19, 0.22, b * 0.19, 0.03, 0.44, 0.03))]
    case 'pizarra': return [B('grisOsc', 0, 1.15, 0, w + 0.04, 1.04, d), B('pizarra', 0, 1.15, 0.005, w - 0.02, 1.0, d), B('gris', 0, 0.62, 0.04, 0.5, 0.025, 0.06)]
    case 'pantalla': return [B('negro', 0, 1.2, 0, w, 0.75, d), B('pantalla', 0, 1.2, d / 2 + 0.002, w - 0.05, 0.7, 0.004)]
    case 'mesaTecnica': return [B('metal', 0, 0.9, 0, w, 0.04, d), ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => B('grisOsc', a * (w / 2 - 0.04), 0.45, b * (d / 2 - 0.04), 0.04, 0.9, 0.04)), B('gris', 0, 0.25, 0, w - 0.1, 0.03, d - 0.1), B('negro', -0.3, 0.935, 0, 0.35, 0.03, 0.3)]
    case 'auxiliar': return [B('tapa', 0, h / 2, 0, w, h, d), B('blanco', 0, h / 2, d / 2 + 0.003, w - 0.04, h - 0.05, 0.008), B('grisOsc', 0, h / 2, d / 2 + 0.01, 0.01, 0.4, 0.01)]
    case 'plantaS': case 'plantaM': case 'plantaL': { const r = w / 2, hm = h * 0.28; return [C('maceta', 0, hm / 2, 0, r * 0.9, hm), E('hoja', 0, hm + (h - hm) * 0.4, 0, r * 1.15), E('hoja2', r * 0.3, hm + (h - hm) * 0.7, 0, r * 0.85), E('hoja', -r * 0.3, hm + (h - hm) * 0.6, r * 0.3, r * 0.75)] }
    case 'papelero': return [C('grisOsc', 0, h / 2, 0, w / 2, h)]
  }
}
const GEO: Record<G, THREE.BufferGeometry> = { b: BOX, c: CIL, e: ESF }
const _m = new THREE.Matrix4(), _l = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3()
const _y = new THREE.Vector3(0, 1, 0)

/** Dibuja el mobiliario de un piso. Solo es seleccionable con la herramienta «Mobiliario» activa: así nunca intercepta equipos, cables ni puertos. */
export function Mobiliario3D({ n }: { n: number }) {
  const mob = useStore(s => s.p.mobiliario), arrastre = useStore(s => s.arrastre), sel = useStore(s => s.sel), activo = useStore(s => s.editar && s.herramienta === 'mobiliario'), p = useStore(s => s.p)
  const lista = useMemo(() => (mob ?? []).filter(m => m.piso === n).map(m => (arrastre?.mob && arrastre.id === m.id ? { ...m, x: arrastre.x, z: arrastre.z } : m)), [mob, n, arrastre])
  const grupos = useMemo(() => {
    const g = new Map<string, { geo: G; mat: MK; mats: THREE.Matrix4[]; ids: string[] }>()
    lista.forEach(f => { _q.setFromAxisAngle(_y, (f.rot * Math.PI) / 180)
      partesDe(f).forEach(([geo, mat, x, y, z, sx, sy, sz]) => { _l.compose(_p.set(x, y, z), _q.identity(), _s.set(sx, sy, sz)); _q.setFromAxisAngle(_y, (f.rot * Math.PI) / 180)
        const w = new THREE.Matrix4().compose(new THREE.Vector3(f.x, 0, f.z), _q.clone(), new THREE.Vector3(1, 1, 1)).multiply(_l)
        const k = geo + mat; let e = g.get(k); if (!e) g.set(k, (e = { geo, mat, mats: [], ids: [] })); e.mats.push(w); e.ids.push(f.id) }) })
    return [...g.values()] }, [lista])
  const f = sel ? lista.find(m => m.id === sel) : undefined
  return <group name="mobiliario">
    {grupos.map(g => <Inst key={g.geo + g.mat + g.mats.length} g={g} activo={activo} n={n} />)}
    {f && activo && <Contorno m={f} p={p} />}
    <Fantasma n={n} />
  </group>
}
function Inst({ g, activo, n }: { g: { geo: G; mat: MK; mats: THREE.Matrix4[]; ids: string[] }; activo: boolean; n: number }) {
  const ref = (o: THREE.InstancedMesh | null) => { if (!o) return; g.mats.forEach((m, i) => o.setMatrixAt(i, m)); o.instanceMatrix.needsUpdate = true; o.computeBoundingSphere() }
  const idDe = (e: any) => g.ids[e.instanceId ?? 0]
  return <instancedMesh ref={ref} args={[GEO[g.geo], M[g.mat], g.mats.length]} frustumCulled={false} receiveShadow castShadow={false}
    raycast={activo ? THREE.InstancedMesh.prototype.raycast : () => null}
    onClick={activo ? e => { e.stopPropagation(); useStore.getState().select(idDe(e)) } : undefined}
    onPointerDown={activo ? e => { e.stopPropagation(); const m = useStore.getState().p.mobiliario?.find(k => k.id === idDe(e)); if (m) useStore.getState().setArrastre({ id: m.id, rack: false, mob: true, piso: n, x: m.x, z: m.z, mov: false }) } : undefined}
    onPointerMove={activo ? e => { e.stopPropagation(); useStore.getState().setMobPrev(null) } : undefined}
    onPointerOver={activo ? () => { document.body.style.cursor = 'grab' } : undefined} onPointerOut={() => { document.body.style.cursor = '' }} />
}
const MAT_OK = new THREE.MeshBasicMaterial({ color: '#16A34A', transparent: true, opacity: 0.35, depthWrite: false }), MAT_MAL = new THREE.MeshBasicMaterial({ color: '#DC2626', transparent: true, opacity: 0.4, depthWrite: false }), MAT_SEL = new THREE.MeshBasicMaterial({ color: '#EA580C', transparent: true, opacity: 0.22, depthWrite: false })
function Contorno({ m, p }: { m: Mueble; p: any }) {
  const h = huellaMueble(m), d = dimsDe(m), av = advertencias(p, m)
  return <mesh geometry={BOX} material={av.length ? MAT_MAL : MAT_SEL} position={[m.x, d.h / 2, m.z]} scale={[h.w + 0.04, d.h + 0.04, h.d + 0.04]} raycast={() => null} renderOrder={5} />
}
/** Vista previa antes de colocar: verde sin interferencias, rojo si choca con muros, puertas, equipos u otros muebles. */
function Fantasma({ n }: { n: number }) {
  const prev = useStore(s => s.mobPrev), tipo = useStore(s => s.mobTipo), rot = useStore(s => s.mobRot), her = useStore(s => s.herramienta), editar = useStore(s => s.editar), p = useStore(s => s.p)
  if (!editar || her !== 'mobiliario' || !prev || prev.piso !== n) return null
  const m: Mueble = { id: '__prev', tipo, piso: n, rot, x: Math.round(prev.x * 4) / 4, z: Math.round(prev.z * 4) / 4 }, h = huellaMueble(m), d = MUEBLES[tipo].h, av = advertencias(p, m)
  return <mesh geometry={BOX} material={av.length ? MAT_MAL : MAT_OK} position={[m.x, d / 2, m.z]} scale={[h.w, d, h.d]} raycast={() => null} renderOrder={6} />
}
