import { create } from 'zustand'
import { demoProyecto, ruta, type Escenario } from './engine/demo'
import type { Proyecto, Medio } from './engine/types'
import { conectar, candidatosConexion } from './engine/conexion'
import { fijarVias as fijarViasE } from './engine/recorrido'
import { redimensionar as redimE, ajustarAlContenido, proyectoBlanco } from './engine/lienzo'
import { agregarMuro, agregarAbertura, agregarAmbiente, renombrarAmbiente } from './engine/planta'
import { moverEnRack, instalarModelo, instalarExistente, retirarDeRack } from './engine/rack'
import { moverRack as moverRackE, agregarFinal, agregarRack, moverFinal, quitarElemento, quitarCable as quitarCableE, editarCable as editarCableE, editarPoe as editarPoeE, type TipoFinal } from './engine/edicion'
import { modelo } from './engine/catalog'
import { plantaDe, editarMuro as editarMuroE, type CambioMuro } from './engine/planta'
import { cambiarAlturaPiso as cambiarAlturaE } from './engine/alturas'
import { editarParams as editarParamsE, setMaterial as setMaterialE, type Banda, type Material } from './engine/wifi'
import type { ParamsWifiEdit } from './engine/types'
import { tramoEnPiso } from './engine/vistaPiso'
import { asignarPuertoDestino } from './engine/puertos'
import { cambiarConexion as cambiarCxE, renombrarCable as renombrarCableE, type CambioCx } from './engine/reconexion'
import { editarDireccion as editarDirE, editarRed as editarRedE } from './engine/direccionamiento'
import { focoPara, type Foco } from './views/foco'
import { SIN_FALLAS, type Fallas } from './engine/simulacion'
import { conMobiliario, regenerarTodo, type NivelMob, agregarMueble, moverMueble, rotarMueble, quitarMueble, regenerarAmbiente, colorearMuros, murosAfectados, advertencias, type AlcanceColor } from './engine/mobiliario'
import type { TipoMueble } from './engine/types'
import { cargarLocal, guardarLocal, borrarLocal, deserializar } from './engine/persist'

export type Vista = 'resumen' | 'plano' | '3d' | 'rack' | 'auditoria' | 'presupuesto' | 'inventario' | 'topologia' | 'comparador' | 'informes' | 'requerimientos' | 'simulacion' | 'etiquetas' | 'plan'
export type Herramienta = TipoFinal | 'mobiliario' | 'rack' | 'muro' | 'puerta' | 'ventana' | 'ambiente' | 'cable' | null
/** Estado de la herramienta «Conectar cable»: medio, extremos y puertos elegidos (null = sin elegir). `rack`: rack tocado para elegir uno de sus equipos. */
export interface Conexion { medio: Medio; origen: string | null; destino: string | null; pOrigen?: number; pDestino?: number; rack: string | null }
export const CONEXION0: Conexion = { medio: 'cat6', origen: null, destino: null, rack: null }
/** Recorrido en primera persona. `pausa`: motivo por el que el movimiento está detenido (null = activo). `guardado`: configuración a restaurar al salir. */
export interface Rec { on: boolean; rack: boolean; pausa: null | 'esc' | 'panel' | 'foco'; piso: number; modo: 'lock' | 'arrastre'; sens: number; apunta: { id: string; tipo: 'puerta' | 'equipo' | 'rack'; txt: string; abierta?: boolean; rackId?: string } | null; cerca: string | null; aviso: { n: number; t: string } | null; guardado: Guardado | null }
export interface Guardado { capas: S['capas']; modoMuros: S['modoMuros']; explosion: number; ver3d: number[]; nivel: number; piso: number; sel: string | null; foco: Foco | null; vista: Vista; editar: boolean; herramienta: Herramienta }
export const REC0: Rec = { on: false, rack: false, pausa: null, piso: 1, modo: 'lock', sens: 1, apunta: null, cerca: null, aviso: null, guardado: null }
export interface Arrastre { id: string; rack: boolean; mob?: boolean; piso: number; x: number; z: number; mov: boolean }
interface S {
  esc: Escenario; p: Proyecto; vista: Vista; piso: number; sel: string | null
  capas: { cables: boolean; wifi: boolean; etiquetas: boolean; xray: boolean; auditoria: boolean; cielo: boolean; mobiliario: boolean };
  modoMuros: 'solidos' | 'corte' | 'transparentes'; setModoMuros: (m: 'solidos' | 'corte' | 'transparentes') => void; puertas: Record<string, boolean>; togglePuerta: (id: string) => void // solo visual (3D)
  foco: Foco | null; localizar: (id: string) => boolean
  explosion: number; nivel: number; traza: string | null; presentacion: boolean; paso: number; setPaso: (n: number) => void
  setEsc: (e: Escenario) => void; setVista: (v: Vista) => void; setPiso: (n: number) => void
  select: (id: string | null) => void; capa: (k: keyof S['capas']) => void
  setExplosion: (n: number) => void; setNivel: (n: number) => void; setTraza: (id: string | null) => void; puertoRes: string | null; localizarPuerto: (portId: string) => boolean
  corregirRecorrido: (cableId: string) => void; cambiarModelo: (devId: string, modeloId: string) => void
  togglePresent: () => void
  wifiOp: number; setWifiOp: (n: number) => void
  editar: boolean; setEditar: (b: boolean) => void
  arrastre: Arrastre | null; setArrastre: (a: Arrastre | null) => void; soltar: () => void
  herramienta: Herramienta; setHerramienta: (h: Herramienta) => void
  rackEd: boolean; setRackEd: (b: boolean) => void; rackDrag: { id: string; u: number; ok: boolean } | null; setRackDrag: (d: { id: string; u: number; ok: boolean } | null) => void
  avisoRack: string; setAvisoRack: (m: string) => void
  libreSel: { rackId: string; u: number } | null; setLibreSel: (l: { rackId: string; u: number } | null) => void
  moverU: (id: string, uPos: number) => boolean; instalarEn: (rackId: string, u: number, modeloId: string | null, devId: string | null) => string | null; retirar: (id: string) => boolean
  rutaEd: boolean; setRutaEd: (b: boolean) => void; rutaDrag: boolean; setRutaDrag: (b: boolean) => void // edición gráfica del recorrido (2D)
  conexion: Conexion; setConexion: (c: Partial<Conexion>) => void; elegirConexion: (id: string) => void; iniciarConexion: (origen?: string) => void; confirmarConexion: () => string | null; fijarVias: (cableId: string, via: [number, number][]) => string | null
  redimensionar: (w: number, d: number, ancla?: 'centro' | 'esquina') => string | null; ajustarContenido: () => string | null; nuevoBlanco: (w: number, d: number) => void
  trazar: (piso: number, x1: number, z1: number, x2: number, z2: number) => void; renombrar: (id: string, nombre: string) => void
  colocar: (piso: number, x: number, z: number) => void; moverFinal: (id: string, x: number, z: number) => void; quitar: (id: string) => void
  quitarCable: (id: string) => void; editarCable: (id: string, c: { medio?: Proyecto['cables'][0]['medio']; reservaM?: number; patchM?: number }) => void; editarPoe: (id: string, w: number) => void
  asignarPuerto: (cableId: string, n: number) => void
  editarPrecio: (key: string, c: Partial<import('./engine/types').PrecioEd> | null) => void; setDescuento: (pct: number) => void; setRiesgos: (r: import('./engine/types').Riesgo[]) => void; setPlanDias: (id: string, d: number | null) => void
  editarDireccion: (id: string, c: { ip?: string; prefijo?: number; gateway?: string; vlan?: number }) => void; editarRed: (vlan: number, c: { prefijo?: number; gateway?: string }) => void
  ver3d: number[]; setVer3d: (n: number[]) => void
  capturas: string[]; capturar: () => boolean; borrarCaptura: (i: number) => void
  past: Proyecto[]; future: Proyecto[]; undo: () => void; redo: () => void; moverRack: (id: string, x: number, z: number) => void
  candidatos: { x: number; y: number; ids: string[] } | null; setCandidatos: (c: { x: number; y: number; ids: string[] } | null) => void
  wifiUI: { banda: Banda; vol: 'mapa' | 'volumen' | 'ambos'; opVol: number; opLinea: number; plegado: boolean; consulta: boolean; punto: { piso: number; x: number; z: number } | null }; setWifiUI: (c: Partial<S['wifiUI']>) => void
  editarWifi: (c: ParamsWifiEdit) => void; setMaterialMuro: (id: string, m?: Material) => void
  editarMuro: (id: string, c: CambioMuro) => string | null; cambiarAltura: (piso: number, alto: number, losa: number) => string | null // devuelven el motivo del rechazo o null
  inspUI: { cerrado: boolean; ancho: number }; setInspUI: (c: Partial<S['inspUI']>) => void
  secs: Record<string, boolean>; toggleSec: (k: string, abierta: boolean) => void
  aviso: { n: number; t: string; k: 'ok' | 'warn' } | null; avisar: (t: string, k?: 'ok' | 'warn') => void
  hover: string | null; setHover: (id: string | null) => void // elemento bajo el cursor (resaltado en 2D/3D)
  ping: { o: string; d: string; pick: '' | 'o' | 'd'; sent: string | null }; setPing: (c: Partial<S['ping']>) => void
  fallas: Fallas; toggleOff: (id: string) => void; toggleCut: (id: string) => void; setApagon: (v: boolean) => void; limpiarFallas: () => void
  mobTipo: TipoMueble; mobRot: 0 | 90 | 180 | 270; setMobTipo: (t: TipoMueble) => void; mobPrev: { piso: number; x: number; z: number } | null; setMobPrev: (v: { piso: number; x: number; z: number } | null) => void
  regenerarTodoMob: (n: NivelMob) => void; moverMob: (id: string, x: number, z: number) => void; rotarMob: (id: string) => void; quitarMob: (id: string) => void; regenerarMob: (ambId: string) => void; colorMuros: (id: string, color: string | null, alcance: AlcanceColor) => void
  cambioCx: string | null; setCambioCx: (id: string | null) => void; cambiarConexion: (id: string, c: CambioCx) => string | null; renombrarCable: (id: string, nuevo: string) => string | null
  rec: Rec; setRec: (c: Partial<Rec>) => void; entrarRec: () => void; salirRec: () => void; rackRec: (rackId: string) => void; volverRec: () => void; avisoRec: (t: string) => void
  usarProyecto: (p: Proyecto) => void; guardadoEn: string | null; importar: (txt: string) => boolean; reiniciar: () => void
}
const qs = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams()
const ini = qs.get('esc') ? null : cargarLocal()
const escQ = (qs.get('esc') === 'fallas' ? 'fallas' : 'ok') as Escenario
/** Tras deshacer/rehacer, un equipo, rack, cable o puerto seleccionado que ya no existe se deselecciona (evita un inspector de un elemento inexistente). */
function selValida(nuevo: Proyecto, sel: string | null): string | null {
  if (!sel) return sel
  const id = sel.match(/^(.*)-p\d+$/)?.[1] ?? sel, esDeInventario = (q: Proyecto) => q.dispositivos.some(d => d.id === id) || q.racks.some(r => r.id === id) || q.cables.some(c => c.id === id)
  if (sel.startsWith('MOB-')) return nuevo.mobiliario?.some(m => m.id === sel) ? sel : null
  return esDeInventario(nuevo) || !esDeInventario(useStore.getState().p) ? sel : null
}
function ini_plegado() { try { return localStorage.getItem('nexora.wifi.plegado') === '1' } catch { return false } } // estado plegado del panel WiFi (solo preferencia de interfaz)
function ini_ui() { try { const u = JSON.parse(localStorage.getItem('nexora.insp') ?? 'null'); if (u && typeof u.ancho === 'number') return { cerrado: !!u.cerrado, ancho: Math.min(640, Math.max(260, u.ancho)) } } catch {} return { cerrado: false, ancho: 320 } }
const hist = (s: { p: Proyecto; past: Proyecto[] }, p: Proyecto) => ({ p, past: [...s.past.slice(-49), s.p], future: [] as Proyecto[] })
export const useStore = create<S>((set, get) => ({
  esc: (ini?.esc as Escenario) ?? escQ, p: ini?.p ?? demoProyecto(escQ), guardadoEn: ini?.guardadoEn ?? null, vista: (qs.get('vista') as Vista) ?? 'resumen', piso: 1, sel: qs.get('sel'),
  capas: { cables: true, wifi: true, etiquetas: false, xray: false, auditoria: false, cielo: true, mobiliario: true }, foco: null,
  modoMuros: 'corte', setModoMuros: m => set({ modoMuros: m }), puertas: {}, togglePuerta: id => set(s => ({ puertas: { ...s.puertas, [id]: !s.puertas[id] } })),
  cambioCx: null, setCambioCx: id => set({ cambioCx: id }),
  // Cambio directo de conexión: todo o nada y una sola entrada de deshacer; no toca IP, VLAN ni gateway. Las fallas simuladas (cortes) se conservan porque el cable mantiene su identidad.
  cambiarConexion: (id, ch) => { const r = cambiarCxE(get().p, id, ch); if (r.error) return r.error; if (r.p === get().p) return null
    set(s => ({ ...hist(s, r.p), cambioCx: null })); get().avisar(`Conexión ${id} actualizada${r.avisos.length ? '. ' + r.avisos[0] : ''}`, r.avisos.length ? 'warn' : 'ok'); return null },
  renombrarCable: (id, nuevo) => { const r = renombrarCableE(get().p, id, nuevo); if (r.error) return r.error; if (r.p === get().p) return null; const n = nuevo.trim()
    set(s => ({ ...hist(s, r.p), sel: s.sel === id ? n : s.sel, cambioCx: s.cambioCx === id ? n : s.cambioCx, fallas: { ...s.fallas, cut: s.fallas.cut.map(x => (x === id ? n : x)) } })); return null },
  rec: REC0, setRec: c => set(s => ({ rec: { ...s.rec, ...c } })), avisoRec: t => set(s => ({ rec: { ...s.rec, aviso: { n: (s.rec.aviso?.n ?? 0) + 1, t } } })),
  // Entrar guarda la configuración a restaurar y deja la escena lista para caminar (muros sólidos, cielo y mobiliario visibles, pisos sin separar); las capas técnicas conservan su estado.
  entrarRec: () => set(s => { if (s.rec.on) return s
    const g: Guardado = { capas: { ...s.capas }, modoMuros: s.modoMuros, explosion: s.explosion, ver3d: s.ver3d, nivel: s.nivel, piso: s.piso, sel: s.sel, foco: s.foco, vista: s.vista, editar: s.editar, herramienta: s.herramienta }
    const piso = s.ver3d.length === 1 ? s.ver3d[0] : s.piso
    return { vista: '3d' as Vista, rec: { ...REC0, on: true, piso, guardado: g, sens: s.rec.sens }, capas: { ...s.capas, cielo: true, mobiliario: true, xray: false }, modoMuros: 'solidos' as const, explosion: 0, ver3d: [], nivel: 1, foco: null, sel: null, editar: false, herramienta: null, candidatos: null } }),
  salirRec: () => set(s => { const g = s.rec.guardado; if (!s.rec.on) return s
    return { rec: { ...REC0, sens: s.rec.sens }, ...(g ? { capas: g.capas, modoMuros: g.modoMuros, explosion: g.explosion, ver3d: g.ver3d, nivel: g.nivel, piso: g.piso, sel: g.sel, foco: g.foco, vista: g.vista, editar: g.editar, herramienta: g.herramienta } : {}) } }),
  // Inspección del rack: se reutiliza la vista de rack existente; la pose del recorrido se conserva fuera del store para volver exactamente al mismo punto.
  rackRec: id => set(s => s.rec.on ? { rec: { ...s.rec, rack: true, pausa: null, apunta: null }, nivel: 4, foco: null, sel: id } : s),
  volverRec: () => set(s => s.rec.on ? { rec: { ...s.rec, rack: false, pausa: 'panel' as const }, nivel: 1, foco: null, sel: null } : s),
  localizar: id => { if (get().rec.on && !get().rec.rack) get().salirRec(); const f = focoPara(get().p, id, get().explosion); if (!f) return false; set({ foco: f, sel: id, vista: '3d' }); return true }, explosion: +(qs.get('ex') ?? 0), nivel: +(qs.get('nivel') ?? 1), traza: null, presentacion: false, paso: 0, setPaso: n => set({ paso: n }),
  setEsc: e => set({ fallas: SIN_FALLAS, esc: e, p: demoProyecto(e), sel: null, traza: null }),
  setVista: v => { if (get().rec.on && v !== '3d' && v !== 'rack') get().salirRec() /* ver 2D, topología, etc. desde el recorrido: se vuelve primero a la vista orbital */; set(s => ({ vista: v, candidatos: null, herramienta: null, ...(s.wifiUI.consulta ? { wifiUI: { ...s.wifiUI, consulta: false } } : {}), ...(s.ping.pick ? { ping: { ...s.ping, pick: '' as const } } : {}) })) }, // los modos de interacción no sobreviven a un cambio de vista
  inspUI: ini_ui(), setInspUI: c => set(s => { const u = { ...s.inspUI, ...c, ancho: Math.min(640, Math.max(260, (c.ancho ?? s.inspUI.ancho))) }; try { localStorage.setItem('nexora.insp', JSON.stringify(u)) } catch {} return { inspUI: u } }),
  secs: {}, toggleSec: (k, abierta) => set(s => ({ secs: { ...s.secs, [k]: abierta } })),
  aviso: null, avisar: (t, k = 'ok') => set(s => ({ aviso: { n: (s.aviso?.n ?? 0) + 1, t, k } })),
  setPiso: n => set(s => { // al cambiar de planta no se conserva una selección que no pertenece al piso mostrado
    const c = s.p.cables.find(x => x.id === s.sel), d = s.p.dispositivos.find(x => x.id === s.sel), en = (k: number) => { const q = plantaDe(s.p, k); return [...q.muros, ...q.aberturas, ...q.ambientes].some(e => e.id === s.sel) }
    const fuera = (c && !tramoEnPiso(c, n, s.p)) || (d && !d.rackId && d.piso !== n) || (!c && !d && en(s.piso) && !en(n))
    return { piso: n, candidatos: null, ...(fuera ? { sel: null, traza: null } : {}) } }),
  editarPrecio: (key, c) => set(s => { const pr = { ...(s.p.precios ?? {}) }; if (c === null) delete pr[key]; else pr[key] = { ...(pr[key] ?? {}), ...c }; return hist(s, { ...s.p, precios: pr }) }),
  setDescuento: pct => set(s => hist(s, { ...s.p, descuentoPct: Math.min(100, Math.max(0, Number.isFinite(pct) ? pct : 0)) })),
  setRiesgos: r => set(s => hist(s, { ...s.p, riesgos: r })),
  setPlanDias: (id, d) => set(s => { const pd = { ...(s.p.planDias ?? {}) }; if (d === null || !(d >= 0)) delete pd[id]; else pd[id] = Math.round(d); return hist(s, { ...s.p, planDias: pd }) }),
  select: id => set(x => ({ sel: id, puertoRes: id && id === x.sel ? x.puertoRes : null })), capa: k => set(s => ({ capas: { ...s.capas, [k]: !s.capas[k] } })),
  setExplosion: n => set({ explosion: n }), setNivel: n => set({ nivel: n, foco: null }), setTraza: id => set(x => ({ traza: id, puertoRes: id ? x.puertoRes : null })),
  puertoRes: null, localizarPuerto: pid => { const f = focoPara(get().p, pid, get().explosion, 0.5); if (!f) return false; if (get().rec.on && !get().rec.rack) get().salirRec(); set({ foco: f, puertoRes: pid, vista: '3d' }); return true },
  corregirRecorrido: id => set(s => {
    const c = s.p.cables.find(x => x.id === id); if (!c) return s
    const a = s.p.dispositivos.find(d => d.id === c.origen)!, b = s.p.dispositivos.find(d => d.id === c.destino)!
    return hist(s, { ...s.p, cables: s.p.cables.map(x => (x.id === id ? { ...x, via: undefined, ruta: ruta(a, b, s.p) } : x)) })
  }),
  // Solo se sustituye por un modelo de la misma categoría; no se corrigen en silencio los incumplimientos que resulten (los muestra la auditoría).
  cambiarModelo: (devId, modeloId) => set(s => { const d = s.p.dispositivos.find(x => x.id === devId), m = modelo(modeloId); if (!d?.modeloId || !m || m.categoria !== modelo(d.modeloId).categoria || d.modeloId === modeloId) return s
    return hist(s, { ...s.p, dispositivos: s.p.dispositivos.map(x => (x.id === devId ? { ...x, modeloId } : x)), ...(s.p.upsDeviceId === devId ? { upsId: modeloId } : {}) }) }),
  togglePresent: () => set({ presentacion: !get().presentacion }),
  wifiOp: Math.min(2, Math.max(0.1, +(qs.get('wifi') ?? 1))), setWifiOp: n => set({ wifiOp: n }),
  editar: false, setEditar: b => set(b ? { editar: true } : { editar: false, herramienta: null, arrastre: null }),
  arrastre: null, setArrastre: a => set({ arrastre: a }),
  soltar: () => { const a = get().arrastre; if (!a) return
    if (a.mov && a.mob) { set(s => hist(s, moverMueble(s.p, a.id, a.x, a.z))) }
    else if (a.mov) { const x = Math.round(a.x * 2) / 2, z = Math.round(a.z * 2) / 2; set(s => hist(s, a.rack ? moverRackE(s.p, a.id, x, z) : moverFinal(s.p, a.id, x, z))) }
    set({ arrastre: null, sel: a.id }) },
  herramienta: null, setHerramienta: h => set(s => ({ herramienta: h, ...(h ? { rutaEd: false } : {}), ...(h === 'cable' && s.herramienta !== 'cable' ? { conexion: CONEXION0 } : {}) })),
  rackEd: false, setRackEd: b => set({ rackEd: b, rackDrag: null, libreSel: null, ...(b ? { herramienta: null, rutaEd: false } : {}) }), rackDrag: null, setRackDrag: d => set({ rackDrag: d }),
  avisoRack: '', setAvisoRack: m => set({ avisoRack: m }),
  libreSel: null, setLibreSel: l => set({ libreSel: l, ...(l ? { sel: null } : {}) }),
  moverU: (id, uPos) => { const p0 = get().p, q = moverEnRack(p0, id, uPos); if (q === p0) return false; set(s => ({ ...hist(s, q), rackDrag: null })); return true },
  instalarEn: (rackId, u, modeloId, devId) => { const p0 = get().p; let q: Proyecto | null = null, id: string | null = devId
    if (devId) { const r = instalarExistente(p0, devId, rackId, u); q = r === p0 ? null : r } else if (modeloId) { const r = instalarModelo(p0, rackId, modeloId, u); if (r) { q = r.p; id = r.id } }
    if (!q) return null; const nq = q; set(s => ({ ...hist(s, nq), libreSel: null, sel: id })); return id },
  retirar: id => { const p0 = get().p, q = retirarDeRack(p0, id); if (q === p0) return false; set(s => hist(s, q)); return true },
  rutaEd: false, setRutaEd: b => set({ rutaEd: b, ...(b ? { herramienta: null, candidatos: null, rackEd: false } : {}) }), rutaDrag: false, setRutaDrag: b => set({ rutaDrag: b }),
  conexion: CONEXION0, setConexion: c => set(s => ({ conexion: { ...s.conexion, ...c } })),
  iniciarConexion: origen => set(s => ({ editar: true, herramienta: 'cable', conexion: { ...CONEXION0, origen: origen ?? null }, ...(s.vista === 'plano' || s.vista === '3d' ? {} : { vista: 'plano' as Vista }), candidatos: null })),
  elegirConexion: id => { const s = get(); if (s.herramienta !== 'cable') return; const c = s.conexion
    if (s.p.racks.some(r => r.id === id)) return set({ conexion: { ...c, rack: c.rack === id ? null : id } })
    const d = s.p.dispositivos.find(x => x.id === id); if (!d) return
    if (!candidatosConexion(s.p).some(x => x.id === id)) return s.avisar(`${id} no es un equipo de red: no tiene puertos de datos para conectar.`, 'warn')
    if (id === c.origen) return set({ conexion: { ...c, origen: null, pOrigen: undefined, rack: null } })
    if (id === c.destino) return set({ conexion: { ...c, destino: null, pDestino: undefined, rack: null } })
    set({ conexion: !c.origen ? { ...c, origen: id, pOrigen: undefined, rack: null } : { ...c, destino: id, pDestino: undefined, rack: null } }) },
  confirmarConexion: () => { const s = get(), c = s.conexion; if (!c.origen || !c.destino) return 'Elige el origen y el destino.'
    const r = conectar(s.p, { medio: c.medio, origen: c.origen, destino: c.destino, pOrigen: c.pOrigen, pDestino: c.pDestino }); if (r.error || !r.id) return r.error ?? 'No se pudo conectar.'
    set(x => ({ ...hist(x, r.p), sel: r.id!, herramienta: null, conexion: { ...CONEXION0, medio: c.medio } }))
    const n = r.p.cables.find(k => k.id === r.id)!; get().avisar(`${n.id} conectado: ${n.origen} → ${n.destino}${r.avisos.length ? '. ' + r.avisos[0] : ''}`, r.avisos.length ? 'warn' : 'ok'); return null },
  fijarVias: (id, via) => { const r = fijarViasE(get().p, id, via); if (r.error) return r.error; if (r.p !== get().p) set(s => hist(s, r.p)); return null },
  colocar: (piso, x, z) => set(s => { if (!s.herramienta) return s
    const h = s.herramienta; if (h === 'muro' || h === 'ambiente' || h === 'cable') return s
    if (h === 'mobiliario') { const r = agregarMueble(s.p, s.mobTipo, piso, x, z, s.mobRot); const av = r.avisos; return { ...hist(s, r.p), sel: r.id, ...(av.length ? { aviso: { n: (s.aviso?.n ?? 0) + 1, t: `Mueble colocado: ${av.join('; ')}.`, k: 'warn' as const } } : {}) } }
    const r = h === 'rack' ? agregarRack(s.p, piso, x, z) : h === 'puerta' || h === 'ventana' ? agregarAbertura(s.p, piso, x, z, h) : agregarFinal(s.p, h, piso, x, z)
    return r.id ? { ...hist(s, r.p), sel: r.id } : { aviso: { n: (s.aviso?.n ?? 0) + 1, t: h === 'puerta' || h === 'ventana' ? 'No se pudo colocar: haz clic sobre un muro.' : 'No se pudo colocar el elemento en ese punto.', k: 'warn' as const } } }),
  redimensionar: (w, d, ancla) => { const r = redimE(get().p, w, d, ancla); if (r.error) return r.error; if (r.p !== get().p) set(s => ({ ...hist(s, r.p), foco: null })); return null },
  ajustarContenido: () => { const r = ajustarAlContenido(get().p); if (r.error) return r.error; if (r.p !== get().p) set(s => ({ ...hist(s, r.p), foco: null })); return null },
  nuevoBlanco: (w, d) => { get().usarProyecto(proyectoBlanco(w, d)); set({ foco: null, nivel: 1, traza: null }) },
  trazar: (piso, x1, z1, x2, z2) => set(s => { const r = s.herramienta === 'muro' ? agregarMuro(s.p, piso, x1, z1, x2, z2) : s.herramienta === 'ambiente' ? agregarAmbiente(s.p, piso, x1, z1, x2, z2) : null
    return r?.id ? { ...hist(s, r.p), sel: r.id } : s }),
  renombrar: (id, nombre) => set(s => ({ p: renombrarAmbiente(s.p, id, nombre) })), // sin historial: se llama en cada tecla
  moverFinal: (id, x, z) => set(s => hist(s, moverFinal(s.p, id, x, z))),
  quitar: id => set(s => { const q = quitarElemento(s.p, id); if (q === s.p) return s
    const dv = new Set(q.dispositivos.map(d => d.id)), cb = new Set(q.cables.map(c => c.id)) // las fallas simuladas no apuntan a elementos eliminados
    return { ...hist(s, q), sel: null, traza: null, fallas: { ...s.fallas, off: s.fallas.off.filter(x => dv.has(x)), cut: s.fallas.cut.filter(x => cb.has(x)) } } }),
  quitarCable: id => set(s => { const q = quitarCableE(s.p, id); return q === s.p ? s : { ...hist(s, q), sel: null, traza: null, fallas: { ...s.fallas, cut: s.fallas.cut.filter(x => x !== id) } } }),
  editarCable: (id, c) => set(s => { const q = editarCableE(s.p, id, c); return q === s.p ? s : hist(s, q) }),
  editarDireccion: (id, c) => set(s => { const q = editarDirE(s.p, id, c); return q === s.p ? s : hist(s, q) }),
  editarRed: (v, c) => set(s => { const q = editarRedE(s.p, v, c); return q === s.p ? s : hist(s, q) }),
  asignarPuerto: (id, n) => set(s => { const q = asignarPuertoDestino(s.p, id, n); return q === s.p ? s : hist(s, q) }),
  editarPoe: (id, w) => set(s => { const q = editarPoeE(s.p, id, w); return q === s.p ? s : hist(s, q) }),
  ver3d: [], setVer3d: n => set({ ver3d: n }),
  capturas: [],
  capturar: () => { const c = document.querySelector('.main canvas') as HTMLCanvasElement | null; if (!c) return false
    try { const o = document.createElement('canvas'); o.width = c.width; o.height = c.height; const g = o.getContext('2d')!; g.fillStyle = '#F4F5F7'; g.fillRect(0, 0, o.width, o.height); g.drawImage(c, 0, 0); const url = o.toDataURL('image/jpeg', 0.85); set(s => ({ capturas: [...s.capturas, url].slice(-6) })); return true } catch { return false } },
  borrarCaptura: i => set(s => ({ capturas: s.capturas.filter((_, k) => k !== i) })),
  past: [], future: [],
  undo: () => set(s => (s.past.length ? { p: s.past[s.past.length - 1], past: s.past.slice(0, -1), future: [s.p, ...s.future], sel: selValida(s.past[s.past.length - 1], s.sel) } : s)),
  redo: () => set(s => (s.future.length ? { p: s.future[0], future: s.future.slice(1), past: [...s.past, s.p], sel: selValida(s.future[0], s.sel) } : s)),
  moverRack: (id, x, z) => set(s => hist(s, moverRackE(s.p, id, x, z))),
  fallas: SIN_FALLAS,
  candidatos: null, setCandidatos: c => set({ candidatos: c }),
  wifiUI: { banda: '5', vol: 'ambos', opVol: 0.12, opLinea: 0.6, plegado: ini_plegado(), consulta: false, punto: null }, setWifiUI: c => set(s => { if (c.plegado !== undefined) try { localStorage.setItem('nexora.wifi.plegado', c.plegado ? '1' : '0') } catch {} return { wifiUI: { ...s.wifiUI, ...c } } }),
  editarMuro: (id, c) => { const r = editarMuroE(get().p, id, c); if (r.error) return r.error; if (r.p !== get().p) set(s => hist(s, r.p)); return null },
  cambiarAltura: (piso, alto, losa) => { const r = cambiarAlturaE(get().p, piso, alto, losa); if (r.error) return r.error; set(s => ({ ...hist(s, r.p), foco: null })); return null },
  editarWifi: c => set(s => hist(s, editarParamsE(s.p, c))), setMaterialMuro: (id, m) => set(s => { const q = setMaterialE(s.p, id, m); return q === s.p ? s : hist(s, q) }),
  mobTipo: 'escritorio', mobRot: 0, setMobTipo: t => set({ mobTipo: t, herramienta: 'mobiliario', rutaEd: false }), mobPrev: null, setMobPrev: v => set({ mobPrev: v }),
  regenerarTodoMob: n => set(s => hist(s, regenerarTodo(s.p, n))),
  moverMob: (id, x, z) => set(s => hist(s, moverMueble(s.p, id, x, z))),
  rotarMob: id => set(s => { const m = s.p.mobiliario?.find(k => k.id === id); if (!m) return { mobRot: ((s.mobRot + 90) % 360) as 0 | 90 | 180 | 270 }; return hist(s, rotarMueble(s.p, id)) }),
  quitarMob: id => set(s => ({ ...hist(s, quitarMueble(s.p, id)), sel: s.sel === id ? null : s.sel })),
  regenerarMob: ambId => set(s => hist(s, regenerarAmbiente(s.p, ambId))),
  colorMuros: (id, color, alcance) => set(s => hist(s, colorearMuros(s.p, murosAfectados(s.p, id, alcance), color))),
  hover: null, setHover: id => set(s => (s.hover === id ? s : { hover: id })),
  ping: { o: '', d: '', pick: '', sent: null }, setPing: c => set(s => ({ ping: { ...s.ping, ...c } })),
  toggleOff: id => set(s => ({ fallas: { ...s.fallas, off: s.fallas.off.includes(id) ? s.fallas.off.filter(x => x !== id) : [...s.fallas.off, id] } })),
  toggleCut: id => set(s => ({ fallas: { ...s.fallas, cut: s.fallas.cut.includes(id) ? s.fallas.cut.filter(x => x !== id) : [...s.fallas.cut, id] } })),
  setApagon: v => set(s => ({ fallas: { ...s.fallas, apagon: v } })),
  limpiarFallas: () => set({ fallas: SIN_FALLAS }),
  usarProyecto: p => set(s => ({ ...hist(s, p), sel: null, traza: null, piso: 1, fallas: SIN_FALLAS })),
  importar: txt => { const g = deserializar(txt); if (!g) return false; set({ p: g.p, esc: g.esc as Escenario, sel: null, traza: null, past: [], future: [], fallas: SIN_FALLAS }); return true },
  reiniciar: () => { borrarLocal(); set({ p: demoProyecto('ok'), esc: 'ok', sel: null, traza: null, guardadoEn: null, past: [], future: [], fallas: SIN_FALLAS }) },
}))
// Autoguardado con debounce ante cualquier cambio del proyecto.
/** Ambientación: se genera una sola vez por ambiente (también al abrir proyectos antiguos). No entra al historial ni toca la infraestructura técnica. */
useStore.subscribe(s => { const q = conMobiliario(s.p); if (q !== s.p) useStore.setState({ p: q }) })
useStore.setState(s => ({ p: conMobiliario(s.p) }))
let t: ReturnType<typeof setTimeout> | undefined
useStore.subscribe((s, prev) => {
  if (s.p === prev.p && s.esc === prev.esc) return
  clearTimeout(t); t = setTimeout(() => { guardarLocal(s.p, s.esc); useStore.setState({ guardadoEn: new Date().toISOString() }) }, 500)
})
if (typeof window !== 'undefined' && location.search.includes('diag')) (window as any).__store = useStore // ?diag: acceso de solo lectura para verificación
