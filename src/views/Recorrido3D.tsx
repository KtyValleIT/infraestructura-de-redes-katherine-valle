import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { useStore } from '../store'
import { colisiones, mover, expulsar, inicial, ubicarEnPiso, puedeCerrar, objetivos, apuntar, ALTURA_OJOS, type Colisiones, type Objetivo } from '../engine/caminar'
import { cotaPiso, altoInterior } from '../engine/alturas'
import { nombreDe, nombreRack } from './nombres'
import { UH } from './Telecom3D'
import { camRec } from './camRec'

const VEL = 2.0, VEL_RAPIDA = 4.6, PITCH_MAX = 1.45, FOV = 72
const campo = (t: EventTarget | null) => /INPUT|SELECT|TEXTAREA|BUTTON/.test((t as Element | null)?.tagName ?? '')
/** Cámara en primera persona. Sustituye a los controles orbitales mientras dura el recorrido; no toca el proyecto. */
export function Recorrido() {
  const { camera, gl } = useThree(), piso = useStore(s => s.rec.piso)
  const pose = useRef({ x: 0, z: 0, yaw: 0, pitch: 0 }), vel = useRef({ x: 0, z: 0 }), keys = useRef(new Set<string>()), cache = useRef<{ p: unknown; piso: number; pu: unknown; mob: boolean; c: Colisiones; ob: Objetivo[] } | null>(null)
  const pisoAct = useRef(0), drag = useRef<{ x: number; y: number; mov: number } | null>(null), tAim = useRef(0)

  /** Colisiones y objetivos del piso actual: se rehacen SOLO si cambia el proyecto, el piso, las puertas o la visibilidad del mobiliario. */
  const obtener = () => {
    const s = useStore.getState(), k = cache.current, mob = s.capas.mobiliario
    if (k && k.p === s.p && k.piso === pisoAct.current && k.pu === s.puertas && k.mob === mob) return k
    const c = colisiones(s.p, pisoAct.current, s.puertas, mob), n = { p: s.p, piso: pisoAct.current, pu: s.puertas, mob, c, ob: objetivos(s.p, pisoAct.current, c, UH) }
    cache.current = n; if (pose.current.x || pose.current.z) { const [x, z] = expulsar(c, pose.current.x, pose.current.z); pose.current.x = x; pose.current.z = z } // p. ej. se mostró el mobiliario con el visitante dentro
    return n
  }
  const dirMirada = (): [number, number, number] => { const { yaw, pitch } = pose.current, cp = Math.cos(pitch); return [-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp] }
  const apuntando = () => { const s = useStore.getState(), k = obtener(), q = pose.current; return apuntar(k.ob, k.c, [q.x, ALTURA_OJOS, q.z], dirMirada(), altoInterior(s.p, pisoAct.current)) }
  const rackCerca = () => { const s = useStore.getState(), q = pose.current; let m: string | null = null, md = 3.2; s.p.racks.filter(r => r.piso === pisoAct.current).forEach(r => { const d = Math.hypot(r.x - q.x, r.z - q.z); if (d < md) { md = d; m = r.id } }); return m }

  const interactuar = () => {
    const s = useStore.getState(); if (s.rec.pausa) return
    const o = apuntando(); if (!o) return
    if (o.tipo === 'puerta') {
      const k = obtener(), q = k.c.puertas.find(x => x.id === o.id); if (!q) return
      if (q.abierta && !puedeCerrar(q, pose.current.x, pose.current.z)) return s.avisoRec('No se puede cerrar la puerta: estás en el paso. Aléjate un poco.')
      s.togglePuerta(o.id); return
    }
    s.select(o.id) // abre el inspector existente (el efecto de abajo pausa el movimiento y libera el cursor)
  }
  const verRack = () => {
    const s = useStore.getState(); if (s.rec.pausa) return
    const o = apuntando(), id = o?.tipo === 'rack' ? o.id : o?.rackId ?? rackCerca(); if (!id) return s.avisoRec('Acércate a un rack para inspeccionarlo.')
    document.exitPointerLock?.(); s.rackRec(id)
  }

  // Cámara, FOV y limpieza: el FOV de interiores es más amplio que el de la vista orbital.
  useEffect(() => {
    const pc = camera as import('three').PerspectiveCamera
    if (!camRec.restaurar) camRec.restaurar = camRec.actual
    pc.clearViewOffset(); pc.fov = FOV; pc.near = 0.05; pc.rotation.order = 'YXZ'; pc.updateProjectionMatrix()
    return () => { pc.fov = 40; pc.near = 0.1; pc.rotation.order = 'XYZ'; pc.updateProjectionMatrix(); if (!useStore.getState().rec.on) camRec.fp = null; document.exitPointerLock?.(); camRec.ctl = {} }
  }, [camera])

  // Posición: la de antes (al volver del rack), la misma coordenada al cambiar de piso o la inicial del proyecto.
  useEffect(() => {
    const s = useStore.getState(), prev = camRec.fp; pisoAct.current = piso; cache.current = null; const k = obtener()
    if (prev && prev.piso === piso) pose.current = { x: prev.x, z: prev.z, yaw: prev.yaw, pitch: prev.pitch }
    else if (prev) { const u = ubicarEnPiso(s.p, piso, k.c, prev.x, prev.z, prev.yaw); pose.current = { x: u.x, z: u.z, yaw: u.yaw, pitch: 0 } }
    else { const i = inicial(s.p, piso, k.c); pose.current = { x: i.x, z: i.z, yaw: i.yaw, pitch: 0 } }
    camRec.fp = { ...pose.current, piso }; vel.current = { x: 0, z: 0 }
  }, [piso])

  useEffect(() => {
    const cv = gl.domElement, st = () => useStore.getState()
    const pausar = (m: 'esc' | 'panel' | 'foco') => { keys.current.clear(); vel.current = { x: 0, z: 0 }; drag.current = null; if (!st().rec.pausa) st().setRec({ pausa: m }); document.exitPointerLock?.() }
    const bloquear = () => { try { const r: any = (cv as any).requestPointerLock?.(); if (r?.catch) r.catch(() => st().setRec({ modo: 'arrastre', pausa: null })); if (!(cv as any).requestPointerLock) st().setRec({ modo: 'arrastre', pausa: null }) } catch { st().setRec({ modo: 'arrastre', pausa: null }) } }
    camRec.ctl = { reanudar: () => { keys.current.clear(); if (st().rec.modo === 'lock') bloquear(); else st().setRec({ pausa: null }) }, restablecer: () => { const k = obtener(), i = inicial(st().p, pisoAct.current, k.c); pose.current = { x: i.x, z: i.z, yaw: i.yaw, pitch: 0 }; vel.current = { x: 0, z: 0 } }, soltar: () => document.exitPointerLock?.(), colocar: (x, z, yaw, pitch = 0) => { pose.current = { x, z, yaw, pitch }; vel.current = { x: 0, z: 0 } } }
    const cambioLock = () => { if (document.pointerLockElement === cv) st().setRec({ pausa: null, modo: 'lock' }); else if (st().rec.modo === 'lock' && !st().rec.pausa) pausar('esc') }
    const errorLock = () => st().setRec({ modo: 'arrastre', pausa: null })
    const mira = (dx: number, dy: number) => { const k = 0.0022 * st().rec.sens, q = pose.current; q.yaw -= dx * k; q.pitch = Math.max(-PITCH_MAX, Math.min(PITCH_MAX, q.pitch - dy * k)) }
    const sobreLienzo = (e: Event) => e.target === cv
    const down = (e: PointerEvent) => { if (!sobreLienzo(e)) return; e.stopPropagation(); const r = st().rec; if (r.pausa || e.button !== 0) return
      if (document.pointerLockElement === cv) interactuar(); else drag.current = { x: e.clientX, y: e.clientY, mov: 0 } }
    const move = (e: PointerEvent) => { if (st().rec.pausa) return
      if (document.pointerLockElement === cv) { mira(e.movementX, e.movementY); if (sobreLienzo(e)) e.stopPropagation() } else if (drag.current) { drag.current.mov += Math.abs(e.movementX) + Math.abs(e.movementY); mira(e.movementX, e.movementY) } }
    const up = (e: PointerEvent) => { const d = drag.current; drag.current = null; if (sobreLienzo(e)) e.stopPropagation(); if (d && d.mov < 4 && !st().rec.pausa) interactuar() }
    const frena = (e: Event) => { if (sobreLienzo(e)) e.stopPropagation() }
    const kd = (e: KeyboardEvent) => {
      if (campo(e.target) || e.ctrlKey || e.metaKey || e.altKey) return
      if (e.code === 'Escape') { if (!st().rec.pausa) pausar('esc'); return }
      if (st().rec.pausa) return
      if (/^(Arrow|Space)/.test(e.code)) e.preventDefault()
      if (e.code === 'KeyE') { e.preventDefault(); interactuar(); return }
      if (e.code === 'KeyF') { e.preventDefault(); verRack(); return }
      if (e.code === 'KeyR') { camRec.ctl.restablecer?.(); return }
      const np = Math.max(...st().p.dispositivos.map(d => d.piso), 1), pa = st().rec.piso, ir = /^Digit[1-9]$/.test(e.code) ? +e.code.slice(5) : e.code === 'PageUp' ? pa + 1 : e.code === 'PageDown' ? pa - 1 : 0
      if (ir) { e.preventDefault(); if (ir >= 1 && ir <= np && ir !== pa) { keys.current.clear(); st().setRec({ piso: ir }) } return }
      keys.current.add(e.code)
    }
    const ku = (e: KeyboardEvent) => { keys.current.delete(e.code) }
    const perdida = () => pausar('foco'), vis = () => { if (document.hidden) pausar('foco') }
    const unsub = useStore.subscribe((s, pr) => { if (s.sel && s.sel !== pr.sel && !s.rec.rack && !s.rec.pausa) pausar('panel') })
    document.addEventListener('pointerlockchange', cambioLock); document.addEventListener('pointerlockerror', errorLock)
    window.addEventListener('pointerdown', down, true); window.addEventListener('pointermove', move, true); window.addEventListener('pointerup', up, true)
    for (const t of ['click', 'dblclick', 'contextmenu', 'mousedown', 'mouseup']) window.addEventListener(t, frena, true)
    window.addEventListener('keydown', kd, true); window.addEventListener('keyup', ku, true); window.addEventListener('blur', perdida); document.addEventListener('visibilitychange', vis)
    bloquear() // se entra con un clic en «Recorrer»: es el gesto que exige Pointer Lock; si no está disponible se usa el arrastre
    return () => { unsub(); document.removeEventListener('pointerlockchange', cambioLock); document.removeEventListener('pointerlockerror', errorLock)
      window.removeEventListener('pointerdown', down, true); window.removeEventListener('pointermove', move, true); window.removeEventListener('pointerup', up, true)
      for (const t of ['click', 'dblclick', 'contextmenu', 'mousedown', 'mouseup']) window.removeEventListener(t, frena, true)
      window.removeEventListener('keydown', kd, true); window.removeEventListener('keyup', ku, true); window.removeEventListener('blur', perdida); document.removeEventListener('visibilitychange', vis) }
  }, [gl])

  useFrame((_, dt0) => {
    const s = useStore.getState(), dt = Math.min(dt0, 0.25), q = pose.current, v = vel.current, k = obtener()
    if (!s.rec.pausa) {
      const K = keys.current, f = (K.has('KeyW') || K.has('ArrowUp') ? 1 : 0) - (K.has('KeyS') || K.has('ArrowDown') ? 1 : 0), r = (K.has('KeyD') || K.has('ArrowRight') ? 1 : 0) - (K.has('KeyA') || K.has('ArrowLeft') ? 1 : 0)
      const n = Math.hypot(f, r) || 1, sp = (K.has('ShiftLeft') || K.has('ShiftRight') ? VEL_RAPIDA : VEL) / n
      const tx = (-Math.sin(q.yaw) * f + Math.cos(q.yaw) * r) * sp, tz = (-Math.cos(q.yaw) * f - Math.sin(q.yaw) * r) * sp, a = 1 - Math.exp(-14 * dt) // aceleración suave, independiente de los fotogramas
      v.x += (tx - v.x) * a; v.z += (tz - v.z) * a
      if (Math.abs(v.x) > 1e-4 || Math.abs(v.z) > 1e-4) { const [x, z] = mover(k.c, q.x, q.z, v.x * dt, v.z * dt); q.x = x; q.z = z }
    } else { v.x = v.z = 0 }
    camera.position.set(q.x, cotaPiso(s.p, pisoAct.current) + ALTURA_OJOS, q.z); camera.rotation.set(q.pitch, q.yaw, 0, 'YXZ')
    camRec.fp = { x: q.x, z: q.z, yaw: q.yaw, pitch: q.pitch, piso: pisoAct.current }
    tAim.current += dt0
    if (tAim.current > 0.1) { // la mira se evalúa 10 veces por segundo, no en cada fotograma
      tAim.current = 0
      const o = s.rec.pausa ? null : apuntando(), cerca = s.rec.pausa ? null : rackCerca(), a = s.rec.apunta
      if ((o?.id ?? null) !== (a?.id ?? null) || (o?.abierta ?? null) !== (a?.abierta ?? null) || cerca !== s.rec.cerca) s.setRec({ apunta: o ? { id: o.id, tipo: o.tipo, abierta: o.abierta, rackId: o.rackId, txt: o.tipo === 'puerta' ? 'Puerta' : o.tipo === 'rack' ? nombreRack(s.p, o.id) : nombreDe(s.p, o.id) } : null, cerca })
    }
  })
  return null
}
