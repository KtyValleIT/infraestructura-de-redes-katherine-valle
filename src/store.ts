import { create } from 'zustand'
import { demoProyecto, ruta, type Escenario } from './engine/demo'
import type { Proyecto } from './engine/types'
import { focoPara, type Foco } from './views/foco'
import { SIN_FALLAS, type Fallas } from './engine/simulacion'
import { cargarLocal, guardarLocal, borrarLocal, deserializar } from './engine/persist'

export type Vista = 'resumen' | 'plano' | '3d' | 'rack' | 'auditoria' | 'presupuesto' | 'inventario' | 'topologia' | 'comparador' | 'informes' | 'requerimientos' | 'simulacion'
interface S {
  esc: Escenario; p: Proyecto; vista: Vista; piso: number; sel: string | null
  capas: { cables: boolean; wifi: boolean; etiquetas: boolean; xray: boolean; auditoria: boolean }; foco: Foco | null; localizar: (id: string) => boolean
  explosion: number; nivel: number; traza: string | null; presentacion: boolean; paso: number; setPaso: (n: number) => void
  setEsc: (e: Escenario) => void; setVista: (v: Vista) => void; setPiso: (n: number) => void
  select: (id: string | null) => void; capa: (k: keyof S['capas']) => void
  setExplosion: (n: number) => void; setNivel: (n: number) => void; setTraza: (id: string | null) => void
  corregirRecorrido: (cableId: string) => void; cambiarModelo: (devId: string, modeloId: string) => void
  togglePresent: () => void
  fallas: Fallas; toggleOff: (id: string) => void; toggleCut: (id: string) => void; setApagon: (v: boolean) => void; limpiarFallas: () => void
  usarProyecto: (p: Proyecto) => void; guardadoEn: string | null; importar: (txt: string) => boolean; reiniciar: () => void
}
const ini = cargarLocal()
export const useStore = create<S>((set, get) => ({
  esc: (ini?.esc as Escenario) ?? 'ok', p: ini?.p ?? demoProyecto('ok'), guardadoEn: ini?.guardadoEn ?? null, vista: 'resumen', piso: 1, sel: null,
  capas: { cables: true, wifi: true, etiquetas: false, xray: false, auditoria: false }, foco: null,
  localizar: id => { const f = focoPara(get().p, id, get().explosion); if (!f) return false; set({ foco: f, sel: id, vista: '3d' }); return true }, explosion: 0, nivel: 1, traza: null, presentacion: false, paso: 0, setPaso: n => set({ paso: n }),
  setEsc: e => set({ fallas: SIN_FALLAS, esc: e, p: demoProyecto(e), sel: null, traza: null }),
  setVista: v => set({ vista: v }), setPiso: n => set({ piso: n }),
  select: id => set({ sel: id }), capa: k => set(s => ({ capas: { ...s.capas, [k]: !s.capas[k] } })),
  setExplosion: n => set({ explosion: n }), setNivel: n => set({ nivel: n, foco: null }), setTraza: id => set({ traza: id }),
  corregirRecorrido: id => set(s => {
    const c = s.p.cables.find(x => x.id === id); if (!c) return s
    const a = s.p.dispositivos.find(d => d.id === c.origen)!, b = s.p.dispositivos.find(d => d.id === c.destino)!
    return { p: { ...s.p, cables: s.p.cables.map(x => (x.id === id ? { ...x, ruta: ruta(a, b) } : x)) } }
  }),
  cambiarModelo: (devId, modeloId) => set(s => ({ p: { ...s.p, dispositivos: s.p.dispositivos.map(d => (d.id === devId ? { ...d, modeloId } : d)) } })),
  togglePresent: () => set({ presentacion: !get().presentacion }),
  fallas: SIN_FALLAS,
  toggleOff: id => set(s => ({ fallas: { ...s.fallas, off: s.fallas.off.includes(id) ? s.fallas.off.filter(x => x !== id) : [...s.fallas.off, id] } })),
  toggleCut: id => set(s => ({ fallas: { ...s.fallas, cut: s.fallas.cut.includes(id) ? s.fallas.cut.filter(x => x !== id) : [...s.fallas.cut, id] } })),
  setApagon: v => set(s => ({ fallas: { ...s.fallas, apagon: v } })),
  limpiarFallas: () => set({ fallas: SIN_FALLAS }),
  usarProyecto: p => set({ p, sel: null, traza: null, piso: 1, fallas: SIN_FALLAS }),
  importar: txt => { const g = deserializar(txt); if (!g) return false; set({ p: g.p, esc: g.esc as Escenario, sel: null, traza: null }); return true },
  reiniciar: () => { borrarLocal(); set({ p: demoProyecto('ok'), esc: 'ok', sel: null, traza: null, guardadoEn: null }) },
}))
// Autoguardado con debounce ante cualquier cambio del proyecto.
let t: ReturnType<typeof setTimeout> | undefined
useStore.subscribe((s, prev) => {
  if (s.p === prev.p && s.esc === prev.esc) return
  clearTimeout(t); t = setTimeout(() => { guardarLocal(s.p, s.esc); useStore.setState({ guardadoEn: new Date().toISOString() }) }, 500)
})
