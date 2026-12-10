import { useEffect, useMemo, useRef, useState } from 'react'
import { Line, Html } from '@react-three/drei'
import * as THREE from 'three'
import { useStore } from '../store'
import { ruta } from '../engine/demo'
import { huellaDe } from '../engine/planta'
import { pisoDeAltura } from '../engine/vistaPiso'
import { cotaPiso } from '../engine/alturas'
import { yPiso } from './foco'
import { largoPermanente } from '../engine/calc'
import { conViaNueva } from '../engine/recorrido'

const snap = (v: number, m: number) => Math.round(Math.min(m - 0.5, Math.max(0.5, v)) * 2) / 2
/** Edición gráfica 3D del recorrido: usa el MISMO modelo `via` (puntos [x,z]) que el plano 2D; el trazado sigue siendo ortogonal.
 *  Horizontal (plano XZ a la altura de bandeja del piso de origen). La altura (Y) no se edita: la fija el piso y la bandeja. */
export function RutaEd3D() {
  const p = useStore(s => s.p), sel = useStore(s => s.sel), rutaEd = useStore(s => s.rutaEd), ex = useStore(s => s.explosion), fijar = useStore(s => s.fijarVias), setDrag = useStore(s => s.setRutaDrag)
  const c = rutaEd ? p.cables.find(x => x.id === sel) : undefined
  const [vd, setVd] = useState<{ i: number; x: number; z: number } | null>(null), [err, setErr] = useState('')
  const { w: W, d: D } = huellaDe(p), vref = useRef(vd); vref.current = vd
  useEffect(() => { setVd(null); setDrag(false); setErr('') }, [sel, rutaEd])
  useEffect(() => { if (!vd) return
    const up = () => { const v = vref.current; if (!v) return; const via = c?.via ?? [], ant = via[v.i]; setVd(null); setDrag(false); if (c && (!ant || ant[0] !== v.x || ant[1] !== v.z)) setErr(fijar(c.id, via.map((q, k) => (k === v.i ? [v.x, v.z] as [number, number] : q))) ?? '') }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setVd(null); setDrag(false) } }
    window.addEventListener('pointerup', up); window.addEventListener('keydown', esc, true); return () => { window.removeEventListener('pointerup', up); window.removeEventListener('keydown', esc, true) } }, [vd?.i, !!vd, c?.id])
  const viaV = vd && c ? (c.via ?? []).map((v, k) => (k === vd.i ? [vd.x, vd.z] as [number, number] : v)) : null
  const prev = useMemo(() => { if (!viaV || !c) return null; const a = p.dispositivos.find(d => d.id === c.origen), b = p.dispositivos.find(d => d.id === c.destino); return a && b ? { ...c, via: viaV, ruta: ruta(a, b, p, viaV) } : null }, [vd?.x, vd?.z, vd?.i, c?.id, p])
  if (!c) return null
  const cc = prev ?? c, piso = pisoDeAltura(c.ruta[0][1], p), yp = (y: number) => y - cotaPiso(p, pisoDeAltura(y, p)) + yPiso(p, pisoDeAltura(y, p), ex)
  const yb = yp(Math.max(...c.ruta.map(q => q[1]))) + 0.02 // altura de bandeja (la más alta del recorrido ortogonal)
  const pts = cc.ruta.map(q => new THREE.Vector3(q[0], yp(q[1]), q[2]))
  const via = (cc.via ?? [])
  const W2: [number, number][] = [[c.ruta[0][0], c.ruta[0][2]], ...via, [c.ruta[c.ruta.length - 1][0], c.ruta[c.ruta.length - 1][2]]]
  return <group data-testid="ruta-ed-3d">
    {prev && <Line points={pts} color="#EA580C" lineWidth={5} dashed dashSize={0.25} gapSize={0.12} raycast={() => null} />}
    {(c.via ?? []).length < 6 && !vd && W2.slice(0, -1).map((a, k) => { const b = W2[k + 1], mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2; if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 1.5) return null
      return <mesh key={`m${k}`} position={[mx, yb, mz]} onClick={e => { e.stopPropagation(); setErr(fijar(c.id, conViaNueva(p, c, snap(mx, W), snap(mz, D))) ?? '') }} onPointerOver={() => { document.body.style.cursor = 'copy' }} onPointerOut={() => { document.body.style.cursor = '' }}>
        <sphereGeometry args={[0.13]} /><meshBasicMaterial color="#fff" /><Html center distanceFactor={14} style={{ pointerEvents: 'none', font: '700 11px sans-serif', color: '#EA580C' }}>+</Html></mesh> })}
    {via.map(([x, z], i) => <mesh key={i} position={[x, yb, z]} userData={{ via: i }} onPointerDown={e => { if (e.button !== 0) return; e.stopPropagation(); setErr(''); setDrag(true); setVd({ i, x, z }) }} onDoubleClick={e => { e.stopPropagation(); setErr(fijar(c.id, (c.via ?? []).filter((_, k) => k !== i)) ?? '') }} onPointerOver={() => { document.body.style.cursor = 'grab' }} onPointerOut={() => { document.body.style.cursor = '' }}>
      <sphereGeometry args={[0.22]} /><meshBasicMaterial color={vd?.i === i ? '#EA580C' : '#2563EB'} depthTest={false} />
      <Html center distanceFactor={12} style={{ pointerEvents: 'none', font: '700 12px sans-serif', color: '#fff' }}>{i + 1}</Html></mesh>)}
    {vd && <mesh position={[W / 2, yb, D / 2]} rotation={[-Math.PI / 2, 0, 0]} onPointerMove={e => setVd({ ...vd, x: snap(e.point.x, W), z: snap(e.point.z, D) })}><planeGeometry args={[W * 3, D * 3]} /><meshBasicMaterial transparent opacity={0} depthWrite={false} side={THREE.DoubleSide} /></mesh>}
    <Html position={[(c.ruta[0][0] + c.ruta[c.ruta.length - 1][0]) / 2, yb + 0.6, (c.ruta[0][2] + c.ruta[c.ruta.length - 1][2]) / 2]} center style={{ pointerEvents: 'none', whiteSpace: 'nowrap' }}>
      <div data-testid="ruta3d-largo" style={{ background: '#fff', border: '1px solid #EA580C', borderRadius: 6, padding: '2px 6px', font: '600 11px sans-serif' }}>{cc.id} · {largoPermanente(cc).toFixed(1)} m{prev ? ' (vista previa)' : ''}{err ? ` · ${err}` : ''}</div></Html>
  </group>
}
