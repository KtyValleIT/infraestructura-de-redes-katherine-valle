/** Volumen de cobertura WiFi de un AP (estimado y simulado). Relleno semitransparente + contornos curvos con opacidad propia; nunca intercepta clics ni escribe profundidad. */
import { useMemo } from 'react'
import * as THREE from 'three'
import { useStore } from '../store'
import type { Dispositivo } from '../engine/types'
import { paramsDe, esAP, type Banda } from '../engine/wifi'
import { volumenAP, RAYOS } from '../engine/volumenWifi'

const J = 14 // anillos por cúpula
/** Cúpula referencial: alcance horizontal r(θ) del modelo; altura ya·√(1−s²) (techo en el AP, suelo en el borde). */
function cupula(radios: number[], ya: number) {
  const pos: number[] = [], idx: number[] = [], K = RAYOS
  for (let j = 0; j <= J; j++) { const s = j / J, y = ya * Math.sqrt(Math.max(0, 1 - s * s)) + 0.03; for (let k = 0; k < K; k++) { const t = (2 * Math.PI * k) / K; pos.push(Math.cos(t) * radios[k] * s, y, Math.sin(t) * radios[k] * s) } }
  for (let j = 0; j < J; j++) for (let k = 0; k < K; k++) { const a = j * K + k, b = j * K + ((k + 1) % K), c = (j + 1) * K + k, d = (j + 1) * K + ((k + 1) % K); idx.push(a, c, b, b, c, d) }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx)
  const ln: number[] = [], P = (j: number, k: number) => [pos[(j * K + k) * 3], pos[(j * K + k) * 3 + 1], pos[(j * K + k) * 3 + 2]]
  const anillo = (j: number) => { for (let k = 0; k < K; k++) ln.push(...P(j, k), ...P(j, (k + 1) % K)) }
  anillo(J); anillo(Math.round(J * 0.6)) // borde en el suelo y un anillo intermedio
  for (let k = 0; k < K; k += K / 8) for (let j = 0; j < J; j++) ln.push(...P(j, k), ...P(j + 1, k)) // 8 meridianos curvos
  const l = new THREE.BufferGeometry(); l.setAttribute('position', new THREE.Float32BufferAttribute(ln, 3))
  return { g, l }
}
export function Cobertura3D({ ap, ya, banda }: { ap: Dispositivo; ya: number; banda: Banda }) {
  const p = useStore(s => s.p), sel = useStore(s => s.sel), { opVol, opLinea } = useStore(s => s.wifiUI)
  const v = useMemo(() => volumenAP(p, ap, paramsDe(p), banda), [p, ap, banda])
  const geo = useMemo(() => ({ ac: cupula(v.aceptable, ya), fu: cupula(v.fuerte, ya) }), [v, ya])
  const hayAP = !!sel && p.dispositivos.some(d => d.id === sel && esAP(d))
  const dentro = useStore(s => s.rec.on && !s.rec.rack) // en el recorrido el relleno se aligera para no velar lo que se ve desde dentro del volumen; el contorno no cambia
  const f = (!hayAP ? 1 : sel === ap.id ? 2.2 : 0.3) * (dentro ? 0.4 : 1), fl = !hayAP ? 1 : sel === ap.id ? 1.5 : 0.35 // destaca el AP seleccionado y atenúa los demás
  const mats = useMemo(() => {
    const fill = (c: string, o: number) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: Math.min(0.6, o), depthWrite: false, side: THREE.DoubleSide })
    const line = (c: string, o: number) => new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: Math.min(1, o), depthWrite: false })
    return { fa: fill('#A7C957', opVol * f), ff: fill('#2E9E5B', opVol * 1.3 * f), la: line('#6B8F1F', opLinea * fl * 0.8), lf: line('#15803D', opLinea * fl) }
  }, [opVol, opLinea, f, fl])
  return <group>
    <mesh geometry={geo.ac.g} material={mats.fa} raycast={() => null} renderOrder={3} /><mesh geometry={geo.fu.g} material={mats.ff} raycast={() => null} renderOrder={4} />
    <lineSegments geometry={geo.ac.l} material={mats.la} raycast={() => null} renderOrder={5} /><lineSegments geometry={geo.fu.l} material={mats.lf} raycast={() => null} renderOrder={6} />
  </group>
}
