import { create } from 'zustand'
import { demoProyecto, ruta, type Escenario } from './engine/demo'
import type { Proyecto } from './engine/types'
import { redimensionar as redimE, ajustarAlContenido, proyectoBlanco } from './engine/lienzo'
import { agregarMuro, agregarAbertura, agregarAmbiente, renombrarAmbiente } from './engine/planta'
import { moverRack as moverRackE, agregarFinal, agregarRack, moverFinal, quitarElemento, type TipoFinal } from './engine/edicion'
import { focoPara, type Foco } from './views/foco'
import { SIN_FALLAS, type Fallas } from './engine/simulacion'
import { cargarLocal, guardarLocal, borrarLocal, deserializar } from './engine/persist'

export type Vista = 'resumen' | 'plano' | '3d' | 'rack' | 'auditoria' | 'presupuesto' | 'inventario' | 'topologia' | 'comparador' | 'informes' | 'requerimientos' | 'simulacion' | 'etiquetas' | 'plan'
export type Herramienta = TipoFinal | 'rack' | 'muro' | 'puerta' | 'ventana' | 'ambiente' | null
export interface Arrastre { id: string; rack: boolean; piso: number; x: number; z: number; mov: boolean }
interface S {
  esc: Escenario; p: Proyecto; vista: Vista; piso: number; sel: string | null
  capas: { cables: boolean; wifi: boolean; etiquetas: boolean; xray: boolean; auditoria: boolean }; foco: Foco | null; localizar: (id: string) => boolean
  explosion: number; nivel: number; traza: string | null; presentacion: boolean; paso: number; setPaso: (n: number) => void
  setEsc: (e: Escenario) => void; setVista: (v: Vista) => void; setPiso: (n: number) => void
  select: (id: string | null) => void; capa: (k: keyof S['capas']) => void
  setExplosion: (n: number) => void; setNivel: (n: number) => void; setTraza: (id: string | null) => void
  corregirRecorrido: (cableId: string) => void; cambiarModelo: (devId: string, modeloId: string) => void
  togglePresent: () => void
  wifiOp: number; setWifiOp: (n: number) => void
  editar: boolean; setEditar: (b: boolean) => void
  arrastre: Arrastre | null; setArrastre: (a: Arrastre | null) => void; soltar: () => void
  herramienta: Herramienta; setHerramienta: (h: Herramienta) => void
  redimensionar: (w: number, d: number, ancla?: 'centro' | 'esquina') => string | null; ajustarContenido: () => string | null; nuevoBlanco: (w: number, d: number) => void
  trazar: (piso: number, x1: number, z1: number, x2: number, z2: number) => void; renombrar: (id: string, nombre: string) => void
  colocar: (piso: number, x: number, z: number) => void; moverFinal: (id: string, x: number, z: number) => void; quitar: (id: string) => void
  ver3d: number[]; setVer3d: (n: number[]) => void
  capturas: string[]; capturar: () => boolean; borrarCaptura: (i: number) => void
  past: Proyecto[]; future: Proyecto[]; undo: () => void; redo: () => void; moverRack: (id: string, x: number, z: number) => void
  fallas: Fallas; toggleOff: (id: string) => void; toggleCut: (id: string) => void; setApagon: (v: boolean) => void; limpiarFallas: () => void
  usarProyecto: (p: Proyecto) => void; guardadoEn: string | null; importar: (txt: string) => boolean; reiniciar: () => void
}
const qs = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams()
const ini = qs.get('esc') ? null : cargarLocal()
const escQ = (qs.get('esc') === 'fallas' ? 'fallas' : 'ok') as Escenario
const hist = (s: { p: Proyecto; past: Proyecto[] }, p: Proyecto) => ({ p, past: [...s.past.slice(-49), s.p], future: [] as Proyecto[] })
export const useStore = create<S>((set, get) => ({
  esc: (ini?.esc as Escenario) ?? escQ, p: ini?.p ?? demoProyecto(escQ), guardadoEn: ini?.guardadoEn ?? null, vista: (qs.get('vista') as Vista) ?? 'resumen', piso: 1, sel: qs.get('sel'),
  capas: { cables: true, wifi: true, etiquetas: false, xray: false, auditoria: false }, foco: null,
  localizar: id => { const f = focoPara(get().p, id, get().explosion); if (!f) return false; set({ foco: f, sel: id, vista: '3d' }); return true }, explosion: +(qs.get('ex') ?? 0), nivel: +(qs.get('nivel') ?? 1), traza: null, presentacion: false, paso: 0, setPaso: n => set({ paso: n }),
  setEsc: e => set({ fallas: SIN_FALLAS, esc: e, p: demoProyecto(e), sel: null, traza: null }),
  setVista: v => set({ vista: v }), setPiso: n => set({ piso: n }),
  select: id => set({ sel: id }), capa: k => set(s => ({ capas: { ...s.capas, [k]: !s.capas[k] } })),
  setExplosion: n => set({ explosion: n }), setNivel: n => set({ nivel: n, foco: null }), setTraza: id => set({ traza: id }),
  corregirRecorrido: id => set(s => {
    const c = s.p.cables.find(x => x.id === id); if (!c) return s
    const a = s.p.dispositivos.find(d => d.id === c.origen)!, b = s.p.dispositivos.find(d => d.id === c.destino)!
    return hist(s, { ...s.p, cables: s.p.cables.map(x => (x.id === id ? { ...x, ruta: ruta(a, b) } : x)) })
  }),
  cambiarModelo: (devId, modeloId) => set(s => hist(s, { ...s.p, dispositivos: s.p.dispositivos.map(d => (d.id === devId ? { ...d, modeloId } : d)) })),
  togglePresent: () => set({ presentacion: !get().presentacion }),
  wifiOp: Math.min(2, Math.max(0.1, +(qs.get('wifi') ?? 1))), setWifiOp: n => set({ wifiOp: n }),
  editar: false, setEditar: b => set(b ? { editar: true } : { editar: false, herramienta: null, arrastre: null }),
  arrastre: null, setArrastre: a => set({ arrastre: a }),
  soltar: () => { const a = get().arrastre; if (!a) return
    if (a.mov) { const x = Math.round(a.x * 2) / 2, z = Math.round(a.z * 2) / 2; set(s => hist(s, a.rack ? moverRackE(s.p, a.id, x, z) : moverFinal(s.p, a.id, x, z))) }
    set({ arrastre: null, sel: a.id }) },
  herramienta: null, setHerramienta: h => set({ herramienta: h }),
  colocar: (piso, x, z) => set(s => { if (!s.herramienta) return s
    const h = s.herramienta; if (h === 'muro' || h === 'ambiente') return s
    const r = h === 'rack' ? agregarRack(s.p, piso, x, z) : h === 'puerta' || h === 'ventana' ? agregarAbertura(s.p, piso, x, z, h) : agregarFinal(s.p, h, piso, x, z)
    return r.id ? { ...hist(s, r.p), sel: r.id } : s }),
  redimensionar: (w, d, ancla) => { const r = redimE(get().p, w, d, ancla); if (r.error) return r.error; if (r.p !== get().p) set(s => ({ ...hist(s, r.p), foco: null })); return null },
  ajustarContenido: () => { const r = ajustarAlContenido(get().p); if (r.error) return r.error; if (r.p !== get().p) set(s => ({ ...hist(s, r.p), foco: null })); return null },
  nuevoBlanco: (w, d) => { get().usarProyecto(proyectoBlanco(w, d)); set({ foco: null, nivel: 1, traza: null }) },
  trazar: (piso, x1, z1, x2, z2) => set(s => { const r = s.herramienta === 'muro' ? agregarMuro(s.p, piso, x1, z1, x2, z2) : s.herramienta === 'ambiente' ? agregarAmbiente(s.p, piso, x1, z1, x2, z2) : null
    return r?.id ? { ...hist(s, r.p), sel: r.id } : s }),
  renombrar: (id, nombre) => set(s => ({ p: renombrarAmbiente(s.p, id, nombre) })),
  moverFinal: (id, x, z) => set(s => hist(s, moverFinal(s.p, id, x, z))),
  quitar: id => set(s => { const q = quitarElemento(s.p, id); return q === s.p ? s : { ...hist(s, q), sel: null, traza: null } }),
  ver3d: [], setVer3d: n => set({ ver3d: n }),
  capturas: [],
  capturar: () => { const c = document.querySelector('.main canvas') as HTMLCanvasElement | null; if (!c) return false
    try { const o = document.createElement('canvas'); o.width = c.width; o.height = c.height; const g = o.getContext('2d')!; g.fillStyle = '#F5F2EB'; g.fillRect(0, 0, o.width, o.height); g.drawImage(c, 0, 0); const url = o.toDataURL('image/jpeg', 0.85); set(s => ({ capturas: [...s.capturas, url].slice(-6) })); return true } catch { return false } },
  borrarCaptura: i => set(s => ({ capturas: s.capturas.filter((_, k) => k !== i) })),
  past: [], future: [],
  undo: () => set(s => (s.past.length ? { p: s.past[s.past.length - 1], past: s.past.slice(0, -1), future: [s.p, ...s.future] } : s)),
  redo: () => set(s => (s.future.length ? { p: s.future[0], future: s.future.slice(1), past: [...s.past, s.p] } : s)),
  moverRack: (id, x, z) => set(s => hist(s, moverRackE(s.p, id, x, z))),
  fallas: SIN_FALLAS,
  toggleOff: id => set(s => ({ fallas: { ...s.fallas, off: s.fallas.off.includes(id) ? s.fallas.off.filter(x => x !== id) : [...s.fallas.off, id] } })),
  toggleCut: id => set(s => ({ fallas: { ...s.fallas, cut: s.fallas.cut.includes(id) ? s.fallas.cut.filter(x => x !== id) : [...s.fallas.cut, id] } })),
  setApagon: v => set(s => ({ fallas: { ...s.fallas, apagon: v } })),
  limpiarFallas: () => set({ fallas: SIN_FALLAS }),
  usarProyecto: p => set(s => ({ ...hist(s, p), sel: null, traza: null, piso: 1, fallas: SIN_FALLAS })),
  importar: txt => { const g = deserializar(txt); if (!g) return false; set({ p: g.p, esc: g.esc as Escenario, sel: null, traza: null }); return true },
  reiniciar: () => { borrarLocal(); set({ p: demoProyecto('ok'), esc: 'ok', sel: null, traza: null, guardadoEn: null }) },
}))
// Autoguardado con debounce ante cualquier cambio del proyecto.
let t: ReturnType<typeof setTimeout> | undefined
useStore.subscribe((s, prev) => {
  if (s.p === prev.p && s.esc === prev.esc) return
  clearTimeout(t); t = setTimeout(() => { guardarLocal(s.p, s.esc); useStore.setState({ guardadoEn: new Date().toISOString() }) }, 500)
})
