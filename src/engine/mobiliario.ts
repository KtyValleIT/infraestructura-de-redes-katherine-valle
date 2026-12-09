/** Mobiliario referencial (etapa 9.3.1b): catálogo, ambientación procedural determinista y edición. Todo es decorativo: ninguna función toca dispositivos, cables, racks ni presupuesto. */
import type { Ambiente, Muro, Mueble, PlantaPiso, Proyecto, TipoMueble } from './types'
import { plantaDe, huellaDe, conPlantas } from './planta'
import { totalPisos } from './alturas'

export const MUEBLES: Record<TipoMueble, { n: string; w: number; d: number; h: number; g: string }> = {
  escritorio: { n: 'Escritorio individual', w: 1.4, d: 0.7, h: 0.75, g: 'Puestos' }, escritorioDoble: { n: 'Escritorio doble', w: 1.4, d: 1.4, h: 0.75, g: 'Puestos' },
  escritorioEjecutivo: { n: 'Escritorio ejecutivo', w: 1.8, d: 0.9, h: 0.76, g: 'Puestos' }, estacionGrupo: { n: 'Estación agrupada con divisores', w: 2.8, d: 1.5, h: 1.1, g: 'Puestos' },
  divisor: { n: 'Divisor de escritorio', w: 1.0, d: 0.05, h: 1.1, g: 'Puestos' }, cajonera: { n: 'Cajonera', w: 0.42, d: 0.55, h: 0.62, g: 'Almacenamiento' },
  archivadorAlto: { n: 'Archivador alto', w: 0.46, d: 0.62, h: 1.3, g: 'Almacenamiento' }, archivadorBajo: { n: 'Archivador bajo', w: 0.9, d: 0.45, h: 0.72, g: 'Almacenamiento' },
  estanteria: { n: 'Estantería', w: 0.9, d: 0.35, h: 1.9, g: 'Almacenamiento' }, biblioteca: { n: 'Biblioteca', w: 1.6, d: 0.4, h: 2.1, g: 'Almacenamiento' },
  mostrador: { n: 'Mostrador de recepción', w: 2.2, d: 0.65, h: 1.1, g: 'Recepción y descanso' }, sofa: { n: 'Sofá', w: 1.9, d: 0.85, h: 0.8, g: 'Recepción y descanso' },
  sillon: { n: 'Sillón', w: 0.85, d: 0.85, h: 0.8, g: 'Recepción y descanso' }, mesaCentro: { n: 'Mesa de centro', w: 1.0, d: 0.6, h: 0.4, g: 'Recepción y descanso' },
  mesaDescanso: { n: 'Mesa de descanso', w: 0.9, d: 0.9, h: 0.74, g: 'Recepción y descanso' }, mesaReuniones: { n: 'Mesa de reuniones', w: 2.8, d: 1.1, h: 0.75, g: 'Reuniones' },
  silla: { n: 'Silla', w: 0.5, d: 0.5, h: 0.9, g: 'Reuniones' }, sillaVisita: { n: 'Silla de visita', w: 0.5, d: 0.5, h: 0.85, g: 'Reuniones' },
  pizarra: { n: 'Pizarra', w: 1.6, d: 0.06, h: 1.9, g: 'Reuniones' }, pantalla: { n: 'Pantalla de presentación', w: 1.3, d: 0.08, h: 1.6, g: 'Reuniones' },
  mesaTecnica: { n: 'Mesa de trabajo técnico', w: 1.5, d: 0.75, h: 0.9, g: 'Técnico y auxiliares' }, auxiliar: { n: 'Mueble auxiliar', w: 1.2, d: 0.4, h: 0.75, g: 'Técnico y auxiliares' },
  plantaS: { n: 'Planta pequeña', w: 0.3, d: 0.3, h: 0.6, g: 'Plantas y accesorios' }, plantaM: { n: 'Planta mediana', w: 0.4, d: 0.4, h: 1.0, g: 'Plantas y accesorios' },
  plantaL: { n: 'Planta grande', w: 0.6, d: 0.6, h: 1.6, g: 'Plantas y accesorios' }, papelero: { n: 'Papelero', w: 0.3, d: 0.3, h: 0.4, g: 'Plantas y accesorios' },
}
export const TIPOS_MUEBLE = Object.keys(MUEBLES) as TipoMueble[]
export const esMueble = (p: Proyecto, id: string) => !!p.mobiliario?.some(m => m.id === id)
export const dimsDe = (m: Mueble) => { const d = MUEBLES[m.tipo]; return { w: m.w ?? d.w, d: d.d, h: d.h } }
/** Huella en planta según la rotación (límites reutilizables luego para colisiones del recorrido en primera persona). */
export const huellaMueble = (m: Mueble) => { const q = dimsDe(m); return m.rot % 180 ? { w: q.d, d: q.w } : { w: q.w, d: q.d } }
export type R = [number, number, number, number] // x0, z0, x1, z1
export const rectDe = (m: Mueble): R => { const h = huellaMueble(m); return [m.x - h.w / 2, m.z - h.d / 2, m.x + h.w / 2, m.z + h.d / 2] }
const solapa = (a: R, b: R, e = 0) => a[0] < b[2] - e && b[0] < a[2] - e && a[1] < b[3] - e && b[1] < a[3] - e
const tinyAlto = new Set<TipoMueble>(['plantaS', 'papelero', 'mesaCentro'])

/** Rectángulos que un mueble no debe invadir: puertas (zona de giro), equipos, racks (zona de mantenimiento) y, para muebles altos, ventanas. */
export function obstaculos(p: Proyecto, pl: PlantaPiso, alto: boolean, omitirDev?: string): { r: R; k: 'puerta' | 'equipo' | 'rack' | 'ventana' }[] {
  const out: { r: R; k: 'puerta' | 'equipo' | 'rack' | 'ventana' }[] = []
  pl.aberturas.forEach(a => { const m = pl.muros.find(k => k.id === a.muroId); if (!m || (a.tipo === 'ventana' && !alto)) return
    const horiz = Math.abs(m.z2 - m.z1) < 1e-6, x0 = Math.min(m.x1, m.x2), z0 = Math.min(m.z1, m.z2), prof = a.tipo === 'puerta' ? Math.min(1.2, a.ancho + 0.2) : 0.4, mar = a.tipo === 'puerta' ? 0.15 : 0
    out.push({ k: a.tipo === 'puerta' ? 'puerta' : 'ventana', r: horiz ? [x0 + a.pos - mar, m.z1 - prof, x0 + a.pos + a.ancho + mar, m.z1 + prof] : [m.x1 - prof, z0 + a.pos - mar, m.x1 + prof, z0 + a.pos + a.ancho + mar] }) })
  p.dispositivos.filter(d => d.piso === pl.piso && !d.rackId && d.id !== omitirDev && !d.id.includes('CAM') && !(d.modeloId && /^ap/i.test(d.modeloId))).forEach(d => out.push({ k: 'equipo', r: esPuesto(d.id, d.modeloId) ? [d.x - 0.65, d.z - 0.4, d.x + 0.65, d.z + 1.05] : [d.x - 0.75, d.z - 0.45, d.x + 0.75, d.z + 1.25] }))
  p.racks.filter(r => r.piso === pl.piso).forEach(r => out.push({ k: 'rack', r: [r.x - 0.9, r.z - 0.9, r.x + 0.9, r.z + 1.7] }))
  return out
}
const rectMuro = (m: Muro): R => { const t = 0.1; return [Math.min(m.x1, m.x2) - t, Math.min(m.z1, m.z2) - t, Math.max(m.x1, m.x2) + t, Math.max(m.z1, m.z2) + t] }
/** Advertencias de un mueble en una posición: muros, puertas, equipos, otros muebles y fuera del edificio. Vacío = sin interferencias. */
export function advertencias(p: Proyecto, m: Mueble, omitirDev?: string): string[] {
  const pl = plantaDe(p, m.piso), r = rectDe(m), w: string[] = [], { w: W, d: D } = huellaDe(p), alto = !tinyAlto.has(m.tipo) && MUEBLES[m.tipo].h > 1.0
  if (r[0] < 0 || r[1] < 0 || r[2] > W || r[3] > D) w.push('queda fuera del edificio')
  if (pl.muros.some(k => k.tipo !== 'vidrio' && solapa(r, rectMuro(k), 0.01)) || pl.muros.some(k => k.tipo === 'vidrio' && solapa(r, rectMuro(k), 0.01))) w.push('atraviesa un muro')
  const ob = obstaculos(p, pl, alto, omitirDev); const k = (t: string) => ob.some(o => o.k === t && solapa(r, o.r, 0.015))
  if (k('puerta')) w.push('bloquea una puerta'); if (k('equipo')) w.push('interfiere con un equipo'); if (k('rack')) w.push('invade el espacio de mantenimiento del rack'); if (k('ventana')) w.push('tapa una ventana')
  if ((p.mobiliario ?? []).some(o => o.id !== m.id && o.piso === m.piso && solapa(r, rectDe(o), 0.02))) w.push('se superpone con otro mueble')
  return w
}
const ambMasChico = (pl: PlantaPiso, x: number, z: number): Ambiente | undefined => pl.ambientes.filter(a => a.uso !== 'ducto' && x >= a.x && x <= a.x + a.w && z >= a.z && z <= a.z + a.d).sort((a, b) => a.w * a.d - b.w * b.d)[0]

export type Perfil = 'recepcion' | 'administracion' | 'gerencia' | 'reuniones' | 'telecom' | 'descanso' | 'pasillo' | 'ducto' | 'neutro'
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const esPuesto = (id: string, modeloId: string) => !modeloId && !id.includes('CAM') && !id.includes('-IMP') && !id.includes('-TEL')
export function perfilDe(a: Ambiente, nPuestos: number): Perfil {
  if (a.uso === 'ducto') return 'ducto'; if (a.uso === 'telecom') return 'telecom'; if (a.uso === 'recepcion') return 'recepcion'; if (a.uso === 'reuniones') return 'reuniones'
  const n = norm(a.nombre)
  if (Math.min(a.w, a.d) < 1.8) return 'pasillo'
  if (/gerenc|direcc|jefatur/.test(n)) return 'gerencia'; if (/descans|comedor|cocina|cafeter|estar/.test(n)) return 'descanso'; if (/pasillo|circulaci|corredor|hall/.test(n)) return 'pasillo'
  if (/admin|oficina|trabajo|contab|venta|soporte/.test(n)) return 'administracion'
  return nPuestos > 0 ? 'administracion' : 'neutro'
}
const OFF = 0.13
export type NivelMob = 'minimalista' | 'profesional' | 'completa'
export const NIVELES: Record<NivelMob, { n: string; pared: number; area: number; maxGrupos: number; plantas: number; extra: number; mp: number; mo: number }> = {
  minimalista: { n: 'Minimalista', pared: 0.12, area: 150, maxGrupos: 2, plantas: 0.5, extra: 0, mp: 1.7, mo: 1.0 },
  profesional: { n: 'Profesional', pared: 0.5, area: 65, maxGrupos: 6, plantas: 1, extra: 1, mp: 1.5, mo: 0.8 },
  completa: { n: 'Completa', pared: 0.8, area: 30, maxGrupos: 12, plantas: 1.7, extra: 2, mp: 1.35, mo: 0.7 },
}
type Rot = 0 | 90 | 180 | 270
type Pieza = [TipoMueble, number, number, Rot, number?] // tipo, dx, dz, giro, largo
const SILLAS = (xs: number[], z: number, r: Rot): Pieza[] => xs.map(x => ['silla', x, z, r])
/** Agrupaciones coherentes (coordenadas relativas al centro; frente = +z). */
const GRUPOS: Record<string, Pieza[]> = {
  colaborativa: [['mesaReuniones', 0, 0, 0, 2.4], ...SILLAS([-0.8, 0, 0.8], -0.85, 0), ...SILLAS([-0.8, 0, 0.8], 0.85, 180), ['plantaM', 1.75, 0, 0]],
  colaborativaS: [['mesaReuniones', 0, 0, 0, 1.6], ...SILLAS([-0.4, 0.4], -0.85, 0), ...SILLAS([-0.4, 0.4], 0.85, 180), ['plantaM', -1.3, 0, 0]],
  salon: [['sofa', 0, -1.0, 0], ['mesaCentro', 0, 0.05, 0], ['sillon', -1.5, 0.15, 90], ['sillon', 1.5, 0.15, 270], ['plantaL', 2.2, -1.1, 0]],
  salonDoble: [['sofa', 0, -1.0, 0], ['sofa', 0, 1.0, 180], ['mesaCentro', 0, 0, 0], ['plantaM', 1.7, 0, 0], ['plantaM', -1.7, 0, 0]],
  almacen: [['archivadorBajo', -1.0, 0, 0], ['auxiliar', 0.1, 0, 0, 1.2], ['archivadorBajo', 1.2, 0, 0, 0.9], ['plantaM', -1.8, 0, 0], ['plantaL', 2.0, 0, 0]],
  islaPuestos: [['estacionGrupo', 0, 0, 0], ...SILLAS([-0.7, 0.7], -1.05, 0), ...SILLAS([-0.7, 0.7], 1.05, 180), ['cajonera', -1.7, 0, 90], ['cajonera', 1.7, 0, 270]],
  apoyo: [['mesaTecnica', 0, 0, 0], ['sillaVisita', 0, 0.8, 180], ['auxiliar', 1.4, 0, 0], ['plantaS', -1.1, 0.1, 0]],
}
const ORDEN_GRUPOS = { conPuestos: ['colaborativa', 'salon', 'almacen', 'colaborativaS', 'salonDoble', 'apoyo'], sinPuestos: ['islaPuestos', 'colaborativa', 'salon', 'almacen', 'islaPuestos', 'colaborativaS', 'salonDoble', 'islaPuestos', 'apoyo'] }
const UNIDADES: Record<Perfil, TipoMueble[]> = {
  administracion: ['archivadorAlto', 'estanteria', 'archivadorBajo', 'biblioteca', 'auxiliar', 'archivadorBajo', 'estanteria', 'archivadorAlto'], neutro: ['archivadorAlto', 'estanteria', 'archivadorBajo', 'biblioteca', 'auxiliar', 'archivadorBajo'],
  gerencia: ['biblioteca', 'archivadorBajo', 'auxiliar', 'estanteria'], reuniones: ['auxiliar', 'archivadorBajo', 'auxiliar'], recepcion: ['auxiliar', 'archivadorBajo'], telecom: ['estanteria', 'archivadorAlto', 'auxiliar'], descanso: ['auxiliar', 'archivadorBajo', 'auxiliar'], pasillo: [], ducto: [],
}
const BAJOS: TipoMueble[] = ['archivadorBajo', 'auxiliar']
const roto = (dx: number, dz: number, R: Rot) => { const t = (R * Math.PI) / 180, c = Math.round(Math.cos(t)), s = Math.round(Math.sin(t)); return [dx * c + dz * s, -dx * s + dz * c] as const }
const infl = (r: R, m: number): R => [r[0] - m, r[1] - m, r[2] + m, r[3] + m]
const union = (rs: R[]): R => [Math.min(...rs.map(r => r[0])), Math.min(...rs.map(r => r[1])), Math.max(...rs.map(r => r[2])), Math.max(...rs.map(r => r[3]))]

/** Genera (determinista) el mobiliario de un ambiente: complementos de puestos, núcleo según uso, agrupaciones en las zonas amplias, plantas y muebles contra todas las paredes disponibles.
 *  Nunca bloquea puertas, ventanas, equipos ni zonas de mantenimiento, y deja pasillos libres de al menos ~0,8 m. */
export function generarAmbiente(p: Proyecto, a: Ambiente, piso: number, previos: Mueble[], nivel: NivelMob = 'profesional'): Mueble[] {
  const pl = plantaDe(p, piso), out: Mueble[] = [], N = NIVELES[nivel]; let n = 0, tmp = 0
  const puestos = p.dispositivos.filter(d => d.piso === piso && !d.rackId && esPuesto(d.id, d.modeloId) && ambMasChico(pl, d.x, d.z)?.id === a.id)
  const perfil = perfilDe(a, puestos.length), area = a.w * a.d
  const libre = (m: Mueble, omitir?: string, extra: Mueble[] = []) => {
    const r = rectDe(m); if (r[0] < a.x + 0.05 || r[1] < a.z + 0.05 || r[2] > a.x + a.w - 0.05 || r[3] > a.z + a.d - 0.05) return false
    if ([[r[0], r[1]], [r[2], r[1]], [r[0], r[3]], [r[2], r[3]]].some(([x, z]) => ambMasChico(pl, x, z)?.id !== a.id)) return false
    return advertencias({ ...p, mobiliario: [...previos, ...out, ...extra] }, m, omitir).length === 0 }
  const nuevo = (tipo: TipoMueble, x: number, z: number, rot: Rot, w?: number): Mueble => ({ id: `${a.id}-F${++n}`, tipo, piso, x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100, rot, ...(w ? { w } : {}), ambId: a.id, auto: true })
  const poner = (m: Mueble, omitir?: string) => { if (!libre(m, omitir)) { n--; return false } out.push(m); return true }
  const LADOS = ['N', 'S', 'W', 'E'] as const
  const pared = (tipo: TipoMueble, lado: (typeof LADOS)[number] | null, modo: 'esquina' | 'centro', w?: number, z0 = 0): Mueble | null => {
    const q = { ...MUEBLES[tipo], ...(w ? { w } : {}) }, ls = lado ? [lado] : [...LADOS.slice(z0 % 4), ...LADOS.slice(0, z0 % 4)]
    for (const L of ls) { const horiz = L === 'N' || L === 'S', rot = ({ N: 0, S: 180, W: 90, E: 270 } as const)[L], t0 = (horiz ? a.x : a.z) + OFF + q.w / 2, t1 = (horiz ? a.x + a.w : a.z + a.d) - OFF - q.w / 2
      if (t1 < t0) continue; const ts: number[] = []; for (let t = t0; t <= t1 + 1e-6; t += 0.25) ts.push(t); const mid = (t0 + t1) / 2
      ts.sort((u, v) => (modo === 'centro' ? Math.abs(u - mid) - Math.abs(v - mid) : Math.min(u - t0, t1 - u) - Math.min(v - t0, t1 - v)) || u - v)
      for (const t of ts) { const f = OFF + q.d / 2, m = nuevo(tipo, horiz ? t : L === 'W' ? a.x + f : a.x + a.w - f, horiz ? (L === 'N' ? a.z + f : a.z + a.d - f) : t, rot, w); if (poner(m)) return m } }
    return null }
  const esquinas = (tipo: TipoMueble) => { for (const [cx, cz] of [[a.x + a.w, a.z + a.d], [a.x, a.z + a.d], [a.x + a.w, a.z], [a.x, a.z]]) { const f = MUEBLES[tipo].w / 2 + OFF; const m = nuevo(tipo, cx + (cx > a.x + a.w / 2 ? -f : f), cz + (cz > a.z + a.d / 2 ? -f : f), 0); if (poner(m)) return m } return null }
  const centro = (tipo: TipoMueble, dx = 0, dz = 0, rot: Rot = 0, w?: number) => { for (let k = 0; k < 8; k++) for (const [sx, sz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) { const m = nuevo(tipo, a.x + a.w / 2 + dx + sx * k * 0.3, a.z + a.d / 2 + dz + sz * k * 0.3, rot, w); if (poner(m)) return m } return null }
  const dirPuerta = (): { x: number; z: number } => { const ab = pl.aberturas.find(q => q.tipo === 'puerta' && (() => { const m = pl.muros.find(k => k.id === q.muroId); if (!m) return false; const cx = (m.x1 + m.x2) / 2, cz = (m.z1 + m.z2) / 2; return cx >= a.x - 0.2 && cx <= a.x + a.w + 0.2 && cz >= a.z - 0.2 && cz <= a.z + a.d + 0.2 })())
    const m = ab && pl.muros.find(k => k.id === ab.muroId); if (!ab || !m) return { x: 0, z: 1 }; const L = Math.hypot(m.x2 - m.x1, m.z2 - m.z1) || 1, t = (ab.pos + ab.ancho / 2) / L, px = m.x1 + (m.x2 - m.x1) * t, pz = m.z1 + (m.z2 - m.z1) * t, dx = px - (a.x + a.w / 2), dz = pz - (a.z + a.d / 2)
    return Math.abs(dx) > Math.abs(dz) ? { x: Math.sign(dx), z: 0 } : { x: 0, z: Math.sign(dz) || 1 } }
  const rotHacia = (v: { x: number; z: number }): Rot => (Math.abs(v.x) > Math.abs(v.z) ? (v.x > 0 ? 90 : 270) : v.z > 0 ? 0 : 180)

  // Caras de pared disponibles: cada muro tiene dos lados; solo cuentan los que miran hacia este ambiente.
  type Cara = { x0: number; z0: number; dx: number; dz: number; L: number; nx: number; nz: number; rot: Rot }
  const caras: Cara[] = pl.muros.filter(m => m.tipo !== 'vidrio' && (Math.abs(m.z2 - m.z1) < 1e-6 || Math.abs(m.x2 - m.x1) < 1e-6)).flatMap(m => {
    const horiz = Math.abs(m.z2 - m.z1) < 1e-6, L = horiz ? Math.abs(m.x2 - m.x1) : Math.abs(m.z2 - m.z1); if (L < 1.2) return []
    const x0 = horiz ? Math.min(m.x1, m.x2) : m.x1, z0 = horiz ? m.z1 : Math.min(m.z1, m.z2)
    return ([1, -1] as const).map(s => ({ x0, z0, dx: horiz ? 1 : 0, dz: horiz ? 0 : 1, L, nx: horiz ? 0 : s, nz: horiz ? s : 0, rot: (horiz ? (s > 0 ? 0 : 180) : s > 0 ? 90 : 270) as Rot }))
  }).filter(c => [0.2, 0.5, 0.8].some(f => ambMasChico(pl, c.x0 + c.dx * c.L * f + c.nx * 0.5, c.z0 + c.dz * c.L * f + c.nz * 0.5)?.id === a.id))
  const enCara = (c: Cara, tipo: TipoMueble, t: number, w?: number) => { const q = { ...MUEBLES[tipo], ...(w ? { w } : {}) }, f = OFF + q.d / 2; return nuevo(tipo, c.x0 + c.dx * t + c.nx * f, c.z0 + c.dz * t + c.nz * f, c.rot, w) }
  const rellenar = (frac: number, unidades: TipoMueble[], sem: number) => {
    if (!unidades.length || frac <= 0) return
    caras.forEach((c, ci) => { let t = 0.35 + ((ci * 7 + sem) % 5) * 0.2, colocado = 0, i = ci + sem; const cuota = c.L * frac; if (cuota < 0.9) return
      while (t < c.L - 0.3 && colocado < cuota) { const u = unidades[i++ % unidades.length], w = MUEBLES[u].w
        let ok = poner(enCara(c, u, t + w / 2)); if (!ok && MUEBLES[u].h > 1) ok = poner(enCara(c, BAJOS[i % 2], t + MUEBLES[BAJOS[i % 2]].w / 2))
        if (ok) { const m = out[out.length - 1], hw = huellaMueble(m); const largo = c.dx ? hw.w : hw.d; colocado += largo; t += largo + 0.12 + (i % 3) * 0.3 } else t += 0.25 } }) }
  const plantasPared = (cant: number) => { if (!caras.length) return; const fr = [0.5, 0.12, 0.88, 0.3, 0.7]; let k = 0, fallos = 0
    for (let i = 0; k < cant && fallos < caras.length * fr.length; i++) { const c = caras[i % caras.length], f = fr[Math.floor(i / caras.length) % fr.length], tipo: TipoMueble = (i + sem0) % 3 ? 'plantaM' : 'plantaL'
      if (poner(enCara(c, tipo, c.L * f))) k++; else fallos++ } }
  const sem0 = a.id.length
  const MARGEN_PARED = N.mp, MARGEN_OTROS = N.mo
  const muroRects = pl.muros.map(rectMuro)
  const sinPlantas = (m: Mueble[]) => m.filter(x => !x.tipo.startsWith('planta') && x.tipo !== 'papelero')
  /** Coloca una agrupación en el mejor sitio: libre de obstáculos con pasillo alrededor y lo más alejada posible de las agrupaciones previas. */
  const grupos: [number, number][] = []
  const colocarGrupo = (tpl: Pieza[], fijoRot?: 0 | 90, en?: [number, number]): boolean => {
    const mp = en ? MARGEN_PARED * 0.55 : MARGEN_PARED, mo = en ? MARGEN_OTROS * 0.7 : MARGEN_OTROS
    const ob = obstaculos(p, pl, true).map(o => o.r), otros = [...ob, ...sinPlantas([...previos, ...out]).map(rectDe)]
    let mejor: { s: number; piezas: Mueble[] } | null = null
    for (const R of (fijoRot !== undefined ? [fijoRot] : [0, 90]) as (0 | 90)[]) {
      const base = union(tpl.map(([t, dx, dz, r, w]) => { const [x, z] = roto(dx, dz, R); return rectDe({ id: 'b', tipo: t, piso, x, z, rot: ((r + R) % 360) as Rot, ...(w ? { w } : {}) }) }))
      const [x0, x1, z0, z1] = en ? [en[0] - (base[0] + base[2]) / 2, en[0] - (base[0] + base[2]) / 2, en[1] - (base[1] + base[3]) / 2, en[1] - (base[1] + base[3]) / 2] : [a.x + 0.7 - base[0], a.x + a.w - 0.7 - base[2], a.z + 0.7 - base[1], a.z + a.d - 0.7 - base[3]]
      for (let cx = x0; cx <= x1 + 1e-6; cx += 0.5) for (let cz = z0; cz <= z1 + 1e-6; cz += 0.5) {
        const bb: R = [cx + base[0], cz + base[1], cx + base[2], cz + base[3]]
        if (muroRects.some(w => solapa(infl(bb, mp), w)) || otros.some(o => solapa(infl(bb, mo), o))) continue
        const mc = [cx + (base[0] + base[2]) / 2, cz + (base[1] + base[3]) / 2], dc = Math.hypot(mc[0] - (a.x + a.w / 2), mc[1] - (a.z + a.d / 2))
        const s = (grupos.length ? Math.min(7, Math.min(...grupos.map(g => Math.hypot(g[0] - mc[0], g[1] - mc[1])))) : 0) - 0.05 * dc; if (mejor && s <= mejor.s) continue
        const acc: Mueble[] = []; let ok = true
        for (const [t, dx, dz, r, w] of tpl) { const [ox, oz] = roto(dx, dz, R), m: Mueble = { id: `~t${++tmp}`, tipo: t, piso, x: Math.round((cx + ox) * 100) / 100, z: Math.round((cz + oz) * 100) / 100, rot: ((r + R) % 360) as Rot, ...(w ? { w } : {}), ambId: a.id, auto: true }
          if (!libre(m, undefined, acc)) { ok = false; break } acc.push(m) }
        if (ok) mejor = { s, piezas: acc } }
    }
    if (!mejor) return false
    mejor.piezas.forEach(m => out.push({ ...m, id: `${a.id}-F${++n}` })); const bb = union(mejor.piezas.map(rectDe)); grupos.push([(bb[0] + bb[2]) / 2, (bb[1] + bb[3]) / 2]); return true }
  const libreEfectivo = () => { const sub = pl.ambientes.filter(o => o.id !== a.id && o.uso !== 'ducto' && o.x >= a.x - 0.01 && o.z >= a.z - 0.01 && o.x + o.w <= a.x + a.w + 0.01 && o.z + o.d <= a.z + a.d + 0.01).reduce((s, o) => s + o.w * o.d, 0); return Math.max(0, area - sub) }
  const agrupaciones = (orden: string[], max: number) => { const cuantos = Math.min(max, N.maxGrupos, Math.floor(libreEfectivo() / N.area)); let hechos = 0, fallos = 0
    for (let i = 0; hechos < cuantos && fallos < orden.length; i++) { if (colocarGrupo(GRUPOS[orden[i % orden.length]])) { hechos++; fallos = 0 } else fallos++ } }

  /** Busca el punto con mayor espacio vacío (lejos de muros, equipos y muebles) y lo rellena con una agrupación pequeña, hasta que no queden claros mayores al radio del nivel. */
  const RADIO = { minimalista: 3.2, profesional: 2.0, completa: 1.5 }[nivel]
  const distR = (x: number, z: number, r: R) => Math.hypot(Math.max(r[0] - x, 0, x - r[2]), Math.max(r[1] - z, 0, z - r[3]))
  const vacios = () => { const chicos = ['colaborativaS', 'salonDoble', 'apoyo', 'almacen'], malos: [number, number][] = []
    for (let it = 0; it < 14; it++) {
      const rs = [...muroRects, ...obstaculos(p, pl, false).map(o => o.r), ...[...previos, ...out].map(rectDe)]; let best: [number, number, number] | null = null
      for (let x = a.x + 1; x <= a.x + a.w - 1; x += 0.5) for (let z = a.z + 1; z <= a.z + a.d - 1; z += 0.5) { if (ambMasChico(pl, x, z)?.id !== a.id || malos.some(m => Math.hypot(m[0] - x, m[1] - z) < 1.5)) continue
        const d = Math.min(...rs.map(r => distR(x, z, r))); if (d >= RADIO && (!best || d > best[2])) best = [x, z, d] }
      if (!best) break
      const hecho = chicos.some((k, i) => colocarGrupo(GRUPOS[chicos[(i + it) % chicos.length]], undefined, [best![0], best![1]])) 
      if (!hecho) { const t: TipoMueble = it % 2 ? 'plantaL' : 'plantaM'; if (!poner(nuevo(t, best[0], best[1], 0))) malos.push([best[0], best[1]]) } } }
  const compl = N.extra
  if (perfil === 'administracion' || perfil === 'neutro') {
    puestos.forEach((d, i) => { poner(nuevo('cajonera', d.x - 0.86, d.z - 0.05, 0), d.id); if (compl >= 1) { poner(nuevo('divisor', d.x + 0.68, d.z - 0.02, 90), d.id); if (i % 2 === 0) poner(nuevo('papelero', d.x + 0.9, d.z + 0.45, 0), d.id) }
      if (compl >= 2) { poner(nuevo('plantaS', d.x + 0.95, d.z - 0.35, 0), d.id); if (i % 2) poner(nuevo('papelero', d.x - 0.9, d.z + 0.5, 0), d.id) } })
    if (puestos.length === 0 && area > 20 && nivel !== 'minimalista') { /* sin puestos definidos: la distribución neutra incluye islas de trabajo referenciales */ }
    if (area > 24) agrupaciones(puestos.length ? ORDEN_GRUPOS.conPuestos : ORDEN_GRUPOS.sinPuestos, puestos.length ? 6 : 8)
    else if (puestos.length === 0 && area > 9) { centro('escritorioDoble'); centro('silla', 0, 1.0, 180) }
    rellenar(N.pared, UNIDADES[perfil], 0); plantasPared(Math.round((area / 45) * N.plantas) + 1); esquinas('plantaL'); if (area > 24) vacios()
  } else if (perfil === 'gerencia') {
    const e = pared('escritorioEjecutivo', null, 'centro', undefined, 0) ?? centro('escritorioEjecutivo'); if (e) { const sx = Math.sin(e.rot * Math.PI / 180), sz = Math.cos(e.rot * Math.PI / 180); for (const k of [-0.45, 0.45]) poner(nuevo('sillaVisita', e.x + sx * 0.95 - sz * k, e.z + sz * 0.95 + sx * k, ((e.rot + 180) % 360) as Rot)) }
    pared('biblioteca', null, 'centro', undefined, 1)
    if (area > 16 && nivel !== 'minimalista') { const s = pared('sofa', null, 'centro', undefined, 2); if (s) poner(nuevo('mesaCentro', s.x + Math.sin(s.rot * Math.PI / 180) * 1.0, s.z + Math.cos(s.rot * Math.PI / 180) * 1.0, s.rot)) }
    if (area > 40) agrupaciones(['salon', 'colaborativaS'], 2)
    rellenar(N.pared * 0.8, UNIDADES.gerencia, 1); plantasPared(Math.round((area / 30) * N.plantas)); esquinas('plantaL')
  } else if (perfil === 'reuniones') {
    const largoX = a.w >= a.d, tw = Math.max(1.6, Math.min(3.6, (largoX ? a.w : a.d) - 2.2)); const rot = largoX ? 0 : 90
    const t = centro('mesaReuniones', 0, 0, rot, tw)
    if (t) { const nSide = Math.max(2, Math.floor((tw - 0.2) / 0.7)); for (let i = 0; i < nSide; i++) { const off = (i - (nSide - 1) / 2) * (tw / nSide); for (const s of [-1, 1]) { const m = largoX ? nuevo('silla', t.x + off, t.z + s * 0.8, s < 0 ? 0 : 180) : nuevo('silla', t.x + s * 0.8, t.z + off, s < 0 ? 90 : 270); poner(m) } } }
    pared('pantalla', null, 'centro', undefined, 0); pared('pizarra', null, 'centro', undefined, 1)
    if (nivel === 'completa') pared('pizarra', null, 'esquina', undefined, 3)
    rellenar(N.pared * 0.6, UNIDADES.reuniones, 2); plantasPared(Math.round((area / 25) * N.plantas)); esquinas('plantaM')
  } else if (perfil === 'recepcion') {
    const dir = dirPuerta(), ox = -dir.x * a.w * 0.18, oz = -dir.z * a.d * 0.18
    centro('mostrador', ox, oz, rotHacia(dir)); const s = pared('sofa', null, 'centro', undefined, 1); if (s) poner(nuevo('mesaCentro', s.x + Math.sin(s.rot * Math.PI / 180) * 1.0, s.z + Math.cos(s.rot * Math.PI / 180) * 1.0, s.rot))
    pared('sillon', null, 'esquina', undefined, 2); if (nivel !== 'minimalista') pared('sillon', null, 'esquina', undefined, 0)
    if (area > 30) agrupaciones(['salon'], 1)
    rellenar(N.pared * 0.7, UNIDADES.recepcion, 3); plantasPared(Math.round((area / 12) * N.plantas) + 1); esquinas('plantaL')
  } else if (perfil === 'telecom') {
    pared('mesaTecnica', null, 'centro', undefined, 0); pared('estanteria', null, 'esquina', undefined, 1); if (area > 14) pared('archivadorAlto', null, 'esquina', undefined, 2)
    if (nivel !== 'minimalista') rellenar(N.pared * 0.7, UNIDADES.telecom, 4)
  } else if (perfil === 'descanso') {
    const nm = Math.max(1, Math.min(nivel === 'minimalista' ? 2 : 6, Math.floor((area / 12) * (nivel === 'completa' ? 1.4 : 1))))
    for (let i = 0; i < nm; i++) { const m = centro('mesaDescanso', (i % 2 ? 1 : -1) * a.w * 0.2, (i < 2 ? -1 : 1) * a.d * 0.15); if (m) for (const [dx, dz, r] of [[0, 0.7, 180], [0, -0.7, 0], [0.7, 0, 270], [-0.7, 0, 90]] as const) poner(nuevo('silla', m.x + dx, m.z + dz, r)) }
    if (area > 40) agrupaciones(['salon'], 1)
    rellenar(N.pared * 0.7, UNIDADES.descanso, 5); plantasPared(Math.round((area / 25) * N.plantas)); esquinas('plantaM')
  } else if (perfil === 'pasillo') { if (nivel === 'completa' && a.w >= 1.8) esquinas('plantaM') }
  return out
}

/** Ambientes que aún no se han amueblado en este proyecto. */
const pendientes = (p: Proyecto): { a: Ambiente; piso: number }[] => {
  const out: { a: Ambiente; piso: number }[] = []; const hechos = new Set(p.mobGen ?? [])
  for (let n = 1; n <= totalPisos(p); n++) plantaDe(p, n).ambientes.forEach(a => { if (!hechos.has(a.id)) out.push({ a, piso: n }) })
  return out
}
/** Completa la ambientación una sola vez por ambiente (migración y proyectos nuevos). Idempotente: no toca lo ya generado ni lo editado a mano. */
export function conMobiliario(p: Proyecto): Proyecto {
  const f = pendientes(p); if (!f.length) return p
  let mob = [...(p.mobiliario ?? [])]; const gen = [...(p.mobGen ?? [])]
  f.forEach(({ a, piso }) => { mob = [...mob, ...generarAmbiente({ ...p, mobiliario: mob }, a, piso, mob.filter(m => m.piso === piso), p.mobNivel ?? 'profesional')]; gen.push(a.id) })
  return { ...p, mobiliario: mob, mobGen: gen }
}
/** Regenera SOLO la ambientación de un ambiente (reemplaza sus muebles, también los movidos a mano). No toca infraestructura técnica. */
export function regenerarAmbiente(p: Proyecto, ambId: string): Proyecto {
  const pl = Array.from({ length: totalPisos(p) }, (_, i) => plantaDe(p, i + 1)).find(q => q.ambientes.some(a => a.id === ambId)); const a = pl?.ambientes.find(x => x.id === ambId); if (!pl || !a) return p
  const resto = (p.mobiliario ?? []).filter(m => m.ambId !== ambId)
  return { ...p, mobiliario: [...resto, ...generarAmbiente({ ...p, mobiliario: resto }, a, pl.piso, resto.filter(m => m.piso === pl.piso), p.mobNivel ?? 'profesional')], mobGen: [...new Set([...(p.mobGen ?? []), ambId])] }
}
/** Regenera la ambientación automática de todo el proyecto con el nivel indicado. Los muebles colocados a mano se conservan y se respetan como obstáculos. */
export function regenerarTodo(p: Proyecto, nivel: NivelMob): Proyecto {
  const q: Proyecto = { ...p, mobNivel: nivel, mobiliario: (p.mobiliario ?? []).filter(m => !m.auto), mobGen: [] }
  let mob = q.mobiliario!; const gen: string[] = []
  pendientes(q).forEach(({ a, piso }) => { mob = [...mob, ...generarAmbiente({ ...q, mobiliario: mob }, a, piso, mob.filter(m => m.piso === piso), nivel)]; gen.push(a.id) })
  return { ...q, mobiliario: mob, mobGen: gen }
}
const idMob = (p: Proyecto) => { const u = new Set((p.mobiliario ?? []).map(m => m.id)); let n = 1; while (u.has(`MOB-${n}`)) n++; return `MOB-${n}` }
const snap = (v: number) => Math.round(v * 4) / 4
export function agregarMueble(p: Proyecto, tipo: TipoMueble, piso: number, x: number, z: number, rot: 0 | 90 | 180 | 270 = 0): { p: Proyecto; id: string; avisos: string[] } {
  const pl = plantaDe(p, piso), m: Mueble = { id: idMob(p), tipo, piso, x: snap(x), z: snap(z), rot, ambId: ambMasChico(pl, x, z)?.id }
  return { p: { ...p, mobiliario: [...(p.mobiliario ?? []), m] }, id: m.id, avisos: advertencias(p, m) }
}
export const moverMueble = (p: Proyecto, id: string, x: number, z: number): Proyecto => ({ ...p, mobiliario: p.mobiliario?.map(m => (m.id === id ? { ...m, x: snap(x), z: snap(z), ambId: ambMasChico(plantaDe(p, m.piso), x, z)?.id ?? m.ambId } : m)) })
export const rotarMueble = (p: Proyecto, id: string, dir: 1 | -1 = 1): Proyecto => ({ ...p, mobiliario: p.mobiliario?.map(m => (m.id === id ? { ...m, rot: ((m.rot + 90 * dir + 360) % 360) as 0 | 90 | 180 | 270 } : m)) })
export const quitarMueble = (p: Proyecto, id: string): Proyecto => ({ ...p, mobiliario: p.mobiliario?.filter(m => m.id !== id) })

// —— Acabados (color) de muros: solo visual. El material constructivo no cambia, así que atenuación WiFi y propiedades técnicas tampoco. ——
export const COLOR_HEX = /^#[0-9a-f]{6}$/i
export const murosDeAmbiente = (pl: PlantaPiso, a: Ambiente): Muro[] => pl.muros.filter(m => {
  const horiz = Math.abs(m.z2 - m.z1) < 1e-6, e = 0.15, lo = Math.min(horiz ? m.x1 : m.z1, horiz ? m.x2 : m.z2), hi = Math.max(horiz ? m.x1 : m.z1, horiz ? m.x2 : m.z2)
  return horiz ? (Math.abs(m.z1 - a.z) < e || Math.abs(m.z1 - (a.z + a.d)) < e) && hi > a.x + e && lo < a.x + a.w - e : (Math.abs(m.x1 - a.x) < e || Math.abs(m.x1 - (a.x + a.w)) < e) && hi > a.z + e && lo < a.z + a.d - e })
export type AlcanceColor = 'muro' | 'ambiente' | 'piso' | 'edificio'
export function murosAfectados(p: Proyecto, id: string, alcance: AlcanceColor): string[] {
  const pls = Array.from({ length: totalPisos(p) }, (_, i) => plantaDe(p, i + 1)), pl = pls.find(q => q.muros.some(m => m.id === id)); if (!pl) return []
  if (alcance === 'muro') return [id]; if (alcance === 'piso') return pl.muros.map(m => m.id); if (alcance === 'edificio') return pls.flatMap(q => q.muros.map(m => m.id))
  const m0 = pl.muros.find(m => m.id === id)!, cx = (m0.x1 + m0.x2) / 2, cz = (m0.z1 + m0.z2) / 2
  const amb = pl.ambientes.filter(a => a.uso !== 'ducto' && murosDeAmbiente(pl, a).some(m => m.id === id)).sort((a, b) => a.w * a.d - b.w * b.d)[0] ?? ambMasChico(pl, cx, cz)
  return amb ? murosDeAmbiente(pl, amb).map(m => m.id) : [id]
}
/** Aplica (o restablece con `null`) el color a los muros indicados. Solo cambia `Muro.color`. */
export function colorearMuros(p: Proyecto, ids: string[], color: string | null): Proyecto {
  if (color && !COLOR_HEX.test(color)) return p
  const s = new Set(ids), base = conPlantas(p)
  return { ...p, plantas: base.map(q => (q.muros.some(m => s.has(m.id)) ? { ...q, muros: q.muros.map(m => (s.has(m.id) ? (color ? { ...m, color: color.toUpperCase() } : (({ color: _c, ...r }) => r)(m)) : m)) } : q)) }
}
