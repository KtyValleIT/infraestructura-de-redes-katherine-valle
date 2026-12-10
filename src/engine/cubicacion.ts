import type { Cable, PrecioEd, Proyecto } from './types'
import { modelo, COSTO_CABLE_M } from './catalog'
import { largoRuta, esCobre } from './calc'
import { esFibra, esHorizontal } from './puertos'
import { esEnlaceInfra } from './enlaces'
import { patchCordsRack, comercialDe, ENTRADA_ORGANIZADOR } from './patchcords'

export type CatItem = 'equipo' | 'material' | 'herramienta' | 'mano_obra'
export interface Item { key: string; cat: CatItem; desc: string; cant: number; unidad: string; unit: number; sub: number; tipo: 'calculado' | 'estimado'; criterio: string; origen: string; estado: 'referencial' | 'verificado' | 'cotizado'; meta?: PrecioEd }
export const MERMA = 0.1, IVA = 0.19, CONTINGENCIA = 0.05, TARIFA_HH = 8000
/** Precios unitarios NETOS referenciales (CLP) de materiales no catalogados. NO son cotizaciones: se reemplazan editando el ítem (proveedor, fuente, fecha, estado). */
/** Enlace de cobre entre equipos de infraestructura del MISMO rack: es un patch cord (no cable de planta). Entre racks distintos sí es cable de planta. */
const internoRack = (p: Proyecto, c: Cable) => esEnlaceInfra(p, c) && esCobre(c) && p.dispositivos.find(d => d.id === c.origen)?.rackId === p.dispositivos.find(d => d.id === c.destino)?.rackId
export const PRECIO_MAT: Record<string, { desc: string; unit: number; unidad: string }> = {
  jack6: { desc: 'Jack RJ45 Cat 6 (keystone)', unit: 3500, unidad: 'un' }, jack6a: { desc: 'Jack RJ45 Cat 6A (keystone)', unit: 6500, unidad: 'un' }, jack5e: { desc: 'Jack RJ45 Cat 5e (keystone)', unit: 2500, unidad: 'un' },
  face1: { desc: 'Faceplate simple (1 salida)', unit: 1800, unidad: 'un' }, face2: { desc: 'Faceplate doble (2 salidas)', unit: 2600, unidad: 'un' },
  pcUser: { desc: 'Patch cord de usuario 3 m', unit: 4500, unidad: 'un' }, pcRack: { desc: 'Patch cord de rack 0,3 a 1 m', unit: 2500, unidad: 'un' }, pcRackL: { desc: 'Patch cord de rack 1,5 a 5 m', unit: 4500, unidad: 'un' },
  orgH: { desc: 'Organizador horizontal 1U', unit: 12000, unidad: 'un' }, orgV: { desc: 'Organizador vertical', unit: 18000, unidad: 'un' },
  bandeja: { desc: 'Canaleta / bandeja horizontal', unit: 6500, unidad: 'm' }, bajante: { desc: 'Canaleta de bajada a salida', unit: 4500, unidad: 'm' },
  rack: { desc: 'Gabinete rack 19" (estructura)', unit: 350000, unidad: 'un' }, kitRack: { desc: 'Kit de montaje en rack (tuercas enjauladas y tornillos)', unit: 2500, unidad: 'un' },
  soporte: { desc: 'Soporte de techo y ferretería (AP / cámara)', unit: 9000, unidad: 'un' }, lc: { desc: 'Conector LC de fibra', unit: 3500, unidad: 'un' },
  cert: { desc: 'Arriendo certificador de cableado', unit: 45000, unidad: 'día' }, kitHerr: { desc: 'Herramientas menores (impacto, crimpado, corte)', unit: 60000, unidad: 'gl' }, epp: { desc: 'EPP y señalización de seguridad', unit: 40000, unidad: 'gl' },
  hh: { desc: 'Mano de obra', unit: TARIFA_HH, unidad: 'HH' } }
const r2 = (n: number) => Math.round(n * 100) / 100
/** Precio neto efectivo y metadatos: un precio editado con IVA incluido se convierte a neto (neto = bruto / 1,19). */
export function precioDe(p: Proyecto, key: string, base: number, origenBase: string): { unit: number; estado: Item['estado']; origen: string; meta?: PrecioEd } {
  const e = p.precios?.[key]; if (!e || e.unit === undefined || !(e.unit >= 0)) return { unit: base, estado: 'referencial', origen: origenBase, meta: e }
  return { unit: Math.round(e.incluyeIVA ? e.unit / (1 + IVA) : e.unit), estado: e.estado ?? 'referencial', origen: e.estado === 'cotizado' ? 'cotizado' : e.estado === 'verificado' ? 'verificado' : 'usuario', meta: e }
}
/** Longitud (m) de canaleta horizontal COMPARTIDA: se unen los tramos coincidentes de todos los cables (misma altura y eje), de modo que un ducto común se cuenta una sola vez. */
export function canaletaCompartida(p: Proyecto): { bandejaM: number; bajantesM: number } {
  const g = new Map<string, [number, number][]>(), dr = new Map<string, number>()
  p.cables.forEach(c => { if (c.medio === 'power') return
    for (let i = 0; i < c.ruta.length - 1; i++) { const a = c.ruta[i], b = c.ruta[i + 1]
      if (Math.abs(a[1] - b[1]) < 1e-6 && a[1] > 1.5) { const x = Math.abs(a[2] - b[2]) < 1e-6 && Math.abs(a[0] - b[0]) > 1e-6, z = Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[2] - b[2]) > 1e-6
        if (x || z) { const k = `${x ? 'x' : 'z'}|${a[1].toFixed(2)}|${(x ? a[2] : a[0]).toFixed(2)}`, v = x ? [a[0], b[0]] : [a[2], b[2]]; g.set(k, [...(g.get(k) ?? []), [Math.min(...v), Math.max(...v)]]) } }
      else if (Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[2] - b[2]) < 1e-6 && Math.abs(a[1] - b[1]) > 0.3 && !(c.origen && esEnlaceInfra(p, c))) { // bajante: un solo ducto por posición (x,z) aunque lleguen varios cables
        const k = `${a[0].toFixed(2)}|${a[2].toFixed(2)}|${Math.min(a[1], b[1]).toFixed(2)}`; dr.set(k, Math.max(dr.get(k) ?? 0, Math.abs(a[1] - b[1]))) } } })
  let bandejaM = 0; g.forEach(iv => { iv.sort((m, n) => m[0] - n[0]); let cur = [...iv[0]]; iv.slice(1).forEach(t => { if (t[0] <= cur[1] + 1e-6) cur[1] = Math.max(cur[1], t[1]); else { bandejaM += cur[1] - cur[0]; cur = [...t] } }); bandejaM += cur[1] - cur[0] })
  let bajantesM = 0; dr.forEach(v => (bajantesM += v)); return { bandejaM: r2(bandejaM), bajantesM: r2(bajantesM) }
}
/** Salidas de usuario: equipos finales con enlace horizontal agrupados por proximidad (≤ 1 m, mismo piso): 2 enlaces independientes en una salida doble. */
export function salidas(p: Proyecto): { simples: number; dobles: number; enlaces: number } {
  const fin = p.cables.filter(c => esHorizontal(p, c)).map(c => p.dispositivos.find(d => d.id === c.origen)!).filter(Boolean), usado = new Set<string>()
  let simples = 0, dobles = 0
  fin.forEach(a => { if (usado.has(a.id)) return; usado.add(a.id); const par = fin.find(b => !usado.has(b.id) && b.piso === a.piso && Math.hypot(a.x - b.x, a.z - b.z) <= 1); if (par) { usado.add(par.id); dobles++ } else simples++ })
  return { simples, dobles, enlaces: fin.length }
}
/** Cubicación completa del proyecto. Cada ítem declara si es CALCULADO (geometría del modelo) o ESTIMADO (regla de la industria / supuesto) y su criterio. Una sola fuente de cantidades. */
export function cubicar(p: Proyecto, merma = MERMA): Item[] {
  const out: Item[] = []
  const add = (key: string, cat: CatItem, desc: string, cant: number, unidad: string, baseUnit: number, tipo: Item['tipo'], criterio: string, origenBase = 'estimado') => {
    if (!(cant > 0)) return; const pr = precioDe(p, key, baseUnit, origenBase)
    out.push({ key, cat, desc, cant: Math.round(cant * 100) / 100, unidad, unit: pr.unit, sub: Math.round(cant * pr.unit), tipo, criterio, origen: pr.origen, estado: pr.estado, meta: pr.meta }) }
  // Equipos catalogados (una línea por modelo)
  const cuenta: Record<string, number> = {}; p.dispositivos.filter(d => d.modeloId).forEach(d => (cuenta[d.modeloId] = (cuenta[d.modeloId] ?? 0) + 1))
  for (const [id, n] of Object.entries(cuenta)) { const m = modelo(id); add(id, 'equipo', `${m.fabricante} ${m.modelo}`, n, 'un', m.precioCLPNeto, 'calculado', `${n} unidad(es) instaladas en el proyecto (inventario). Precio: ${m.precioOrigen}.`, m.precioOrigen) }
  // Cable por medio: longitud base, holgura y merma separadas
  const datos = p.cables.filter(c => c.medio !== 'power' && !internoRack(p, c))
  for (const mid of ['cat5e', 'cat6', 'cat6a', 'smf', 'mmf', 'power']) {
    const cs = p.cables.filter(c => c.medio === mid && !internoRack(p, c)); if (!cs.length) continue
    const base = cs.reduce((s, c) => s + largoRuta(c.ruta), 0), hol = cs.reduce((s, c) => s + c.reservaM, 0), nom = mid === 'power' ? 'cable de alimentación' : esFibra(cs[0]) ? `fibra ${mid.toUpperCase()}` : `UTP ${mid.replace('cat', 'Cat ')}`, pu = COSTO_CABLE_M[mid]
    add(`cab:${mid}`, 'material', `Cable ${nom} · longitud base`, Math.ceil(base), 'm', pu, 'calculado', `Σ largo de la ruta ortogonal (tramos horizontales + verticales) de ${cs.length} enlace(s).`)
    add(`cab:${mid}`, 'material', `Cable ${nom} · holgura de instalación`, Math.ceil(hol), 'm', pu, 'estimado', `Σ reserva por enlace (${(hol / cs.length).toFixed(1)} m promedio: bucle en toma y en rack). Editable por cable.`)
    add(`cab:${mid}`, 'material', `Cable ${nom} · merma (${Math.round(merma * 100)} %)`, Math.ceil((base + hol) * merma), 'm', pu, 'estimado', `(base + holgura) × ${Math.round(merma * 100)} % por cortes, errores de terminación y rollos parciales (supuesto).`)
  }
  // Salidas: jacks y faceplates
  const sal = salidas(p), jm = p.cables.filter(c => esHorizontal(p, c)).some(c => c.medio === 'cat6a') ? 'jack6a' : 'jack6'
  const nJ: Record<string, number> = { jack5e: 0, jack6: 0, jack6a: 0 }; p.cables.filter(c => esHorizontal(p, c)).forEach(c => { nJ[c.medio === 'cat5e' ? 'jack5e' : c.medio === 'cat6a' ? 'jack6a' : 'jack6']++ })
  Object.entries(nJ).forEach(([k, n]) => add(k, 'material', PRECIO_MAT[k].desc, n, 'un', PRECIO_MAT[k].unit, 'calculado', `1 jack por enlace horizontal (extremo de usuario): ${n} enlace(s) ${k.replace('jack', 'Cat ').replace('5e', '5e')}. El extremo del rack termina en el puerto del patch panel (incluido en el panel).`))
  void jm
  add('face1', 'material', PRECIO_MAT.face1.desc, sal.simples, 'un', PRECIO_MAT.face1.unit, 'calculado', `Salidas con 1 enlace: equipos finales aislados (≥ 1 m de otro) = ${sal.simples}.`)
  add('face2', 'material', PRECIO_MAT.face2.desc, sal.dobles, 'un', PRECIO_MAT.face2.unit, 'calculado', `Salidas dobles: pares de equipos a ≤ 1 m en el mismo piso (2 enlaces independientes c/u) = ${sal.dobles}.`)
  // Patch cords
  const hz = p.cables.filter(c => esHorizontal(p, c)).length, inf = p.cables.filter(c => internoRack(p, c)).length
  add('pcUser', 'material', PRECIO_MAT.pcUser.desc, hz, 'un', PRECIO_MAT.pcUser.unit, 'calculado', '1 por enlace horizontal (toma → equipo de usuario).')
  const cords = patchCordsRack(p), largo = (cid: string) => cords.find(k => k.cableId === cid)?.comercial ?? 0.5
  const comerc = [...p.cables.filter(c => esHorizontal(p, c)).map(c => largo(c.id)), ...p.cables.filter(c => internoRack(p, c)).map(c => comercialDe(largoRuta(c.ruta) + 2 * ENTRADA_ORGANIZADOR))]
  const corto = comerc.filter(l => l <= 1).length, largoN = comerc.length - corto
  add('pcRack', 'material', PRECIO_MAT.pcRack.desc, corto, 'un', PRECIO_MAT.pcRack.unit, 'calculado', `Longitud comercial ≤ 1 m (cantidad calculada; longitud = menor estándar ≥ recorrido frontal + 0,1 m). Incluye 1 por enlace horizontal (patch panel → switch, ${hz}) y 1 por enlace interno del mismo rack (${inf}). Derivados de los enlaces: no se suman a los cables de planta.`)
  add('pcRackL', 'material', PRECIO_MAT.pcRackL.desc, largoN, 'un', PRECIO_MAT.pcRackL.unit, 'estimado', `Patch cords de rack con longitud comercial > 1 m (equipos muy separados en U). Precio referencial propio, editable.`)
  // Organizadores (descontando los ya incluidos como equipos)
  const orgInst = p.dispositivos.filter(d => d.modeloId && modelo(d.modeloId).categoria === 'organizador').length
  const eqRack = p.dispositivos.filter(d => d.rackId && d.modeloId && ['switch', 'patch', 'router', 'firewall'].includes(modelo(d.modeloId).categoria))
  add('orgH', 'material', PRECIO_MAT.orgH.desc, Math.max(0, eqRack.length - orgInst), 'un', PRECIO_MAT.orgH.unit, 'estimado', `1 por patch panel, switch, router o firewall del rack (${eqRack.length}) menos ${orgInst} organizador(es) ya incluidos como equipo.`)
  add('orgV', 'material', PRECIO_MAT.orgV.desc, p.racks.length, 'un', PRECIO_MAT.orgV.unit, 'estimado', '1 por rack.')
  // Canalizaciones
  const can = canaletaCompartida(p)
  add('bandeja', 'material', PRECIO_MAT.bandeja.desc, Math.ceil(can.bandejaM), 'm', PRECIO_MAT.bandeja.unit, 'calculado', 'Tramos horizontales de todas las rutas UNIDOS: los tramos que comparten eje y altura se cuentan una sola vez (canalización compartida).')
  add('bajante', 'material', PRECIO_MAT.bajante.desc, Math.ceil(can.bajantesM), 'm', PRECIO_MAT.bajante.unit, 'calculado', 'Bajadas verticales: un ducto por posición (x, z), aunque lleguen varios cables.')
  // Racks y accesorios, soportes
  add('rack', 'material', PRECIO_MAT.rack.desc, p.racks.length, 'un', PRECIO_MAT.rack.unit, 'calculado', 'Racks del proyecto (sin contar los equipos que contienen).')
  add('kitRack', 'material', PRECIO_MAT.kitRack.desc, p.dispositivos.filter(d => d.rackId && d.modeloId).length, 'un', PRECIO_MAT.kitRack.unit, 'estimado', '1 kit por equipo montado en rack.')
  const aps = p.dispositivos.filter(d => d.modeloId && modelo(d.modeloId).categoria === 'ap').length, cams = p.dispositivos.filter(d => !d.modeloId && d.id.includes('CAM')).length
  add('soporte', 'material', PRECIO_MAT.soporte.desc, aps + cams, 'un', PRECIO_MAT.soporte.unit, 'estimado', `1 soporte con ferretería por AP (${aps}) y por cámara (${cams}).`)
  const lc = p.cables.filter(esFibra).length * 2; add('lc', 'material', PRECIO_MAT.lc.desc, lc, 'un', PRECIO_MAT.lc.unit, 'calculado', '2 conectores por enlace de fibra (uno por extremo).')
  // Mano de obra por actividad (HH) y herramientas
  const mTot = datos.reduce((s, c) => s + largoRuta(c.ruta), 0), nEq = p.dispositivos.filter(d => d.modeloId).length, nCab = datos.length, sals = sal.simples + sal.dobles
  const hh: [string, string, number, string][] = [
    ['Tendido de cable', 'tendido', 0.3 * nCab + mTot / 50, '0,3 HH por enlace + 1 HH cada 50 m de cable tendido (supuesto de rendimiento).'],
    ['Canalizaciones y bandejas', 'canal', 0.15 * (can.bandejaM + can.bajantesM), '0,15 HH por metro de canaleta instalada.'],
    ['Terminación y jacks', 'term', 0.4 * hz + 0.1 * sals, '0,4 HH por enlace horizontal (punch-down y jack) + 0,1 HH por faceplate.'],
    ['Instalación de racks y equipos', 'rackhh', 4 * p.racks.length + 1 * nEq, '4 HH por rack + 1 HH por equipo catalogado montado.'],
    ['Etiquetado', 'etq', 0.1 * nCab, '0,1 HH por enlace.'],
    ['Pruebas y certificación', 'pruebas', 0.25 * nCab, '0,25 HH por enlace (prueba y registro).'],
    ['Documentación y entrega', 'doc', 8, '8 HH fijas (planos as-built y registro).']]
  hh.forEach(([n, k, v, crit]) => add(`hh:${k}`, 'mano_obra', `Mano de obra · ${n}`, Math.ceil(v * 10) / 10, 'HH', TARIFA_HH, 'estimado', `${crit} Tarifa referencial ${TARIFA_HH.toLocaleString('es-CL')} CLP/HH.`))
  const diasPrueba = Math.max(1, Math.ceil(nCab / 30))
  add('cert', 'herramienta', PRECIO_MAT.cert.desc, diasPrueba, 'día', PRECIO_MAT.cert.unit, 'estimado', 'Un día por cada 30 enlaces certificados (coincide con la tarea de pruebas del plan).')
  add('kitHerr', 'herramienta', PRECIO_MAT.kitHerr.desc, 1, 'gl', PRECIO_MAT.kitHerr.unit, 'estimado', 'Global, supuesto.')
  add('epp', 'herramienta', PRECIO_MAT.epp.desc, 1, 'gl', PRECIO_MAT.epp.unit, 'estimado', 'Global: casco, guantes, arnés para trabajo en altura y señalización.')
  return out
}
