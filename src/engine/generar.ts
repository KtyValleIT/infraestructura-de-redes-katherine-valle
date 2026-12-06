import type { Cable, Dispositivo, Proyecto } from './types'
import type { Req } from './requerimientos'
import { CATALOGO, modelo } from './catalog'
import { ruta } from './demo'
import { HUELLA_TIPO } from './planta'
import { cargaUPS } from './calc'

export type Perfil = 'economico' | 'equilibrado' | 'empresarial'
const MARGEN_POE: Record<Perfil, number> = { economico: 1.1, equilibrado: 1.2, empresarial: 1.5 }
const FACTOR_UPS: Record<Perfil, number> = { economico: 0.9, equilibrado: 0.8, empresarial: 0.7 }
const RACKS = [6, 9, 12, 18, 24, 42]
const KG_RACK: Record<number, number> = { 6: 40, 9: 50, 12: 60, 18: 70, 24: 80, 42: 150 } // supuesto referencial
const POE_W = { cam: 12, ap: 13, tel: 7 } // potencias típicas ESTIMADAS por clase de dispositivo
const reparte = (n: number, k: number) => Array.from({ length: k }, (_, i) => Math.floor(n / k) + (i < n % k ? 1 : 0))

export function generar(req: Req, perfil: Perfil, texto = ''): Proyecto {
  const sup: string[] = []
  const g = req.crecimiento ?? (sup.push('Crecimiento no indicado: se asume 30 %.'), 0.3)
  const pisos = req.pisos ?? (sup.push('Pisos no indicados: se asume 1.'), 1)
  const pcs = req.pcs ?? req.usuarios ?? 0
  if (req.pcs === null) sup.push('Computadores no indicados: se asume uno por usuario.')
  const tel = req.telefoniaIP ? (req.telefonos ?? (sup.push('Teléfonos IP: se asume uno por computador.'), pcs)) : (req.telefonos ?? 0)
  const camaras = req.camaras ?? 0, aps = req.aps ?? 0, imp = req.impresoras ?? 0
  sup.push(`Planta tipo estimada de ${HUELLA_TIPO.w} × ${HUELLA_TIPO.d} m por piso (sin plano real). Distancias no válidas para cumplimiento dimensional definitivo.`)
  sup.push(`Potencia PoE estimada: cámara ${POE_W.cam} W, AP ${POE_W.ap} W, teléfono ${POE_W.tel} W.`)
  sup.push('Rack único en sala de telecomunicaciones del piso 1; todos los pisos se cablean a él (sin distribuidores por piso).')

  const dispositivos: Dispositivo[] = [], cables: Cable[] = []
  const ipN: Record<number, number> = {}
  const ip = (vlan: number) => `192.168.${vlan}.${(ipN[vlan] = (ipN[vlan] ?? 9) + 1)}`
  const fin: Dispositivo[] = []
  const porPiso = (n: number) => reparte(n, pisos)
  const pcP = porPiso(pcs), camP = porPiso(camaras), apP = porPiso(aps), telP = porPiso(tel)
  const mk = (id: string, piso: number, x: number, z: number, vlan: number, poe = 0, modeloId = ''): Dispositivo =>
    ({ id, modeloId, piso, x, z, etiqueta: id, vlan, ip: ip(vlan), prefijo: 24, cargaPoeW: poe || undefined })
  const grid = (i: number, n: number): [number, number] => { const cols = Math.max(4, Math.ceil(n / 4)), step = Math.min(4, 17 / cols); return [6 + (i % cols) * step, 3 + Math.floor(i / cols) * 3] }
  for (let f = 1; f <= pisos; f++) {
    const P = `P0${f}`
    for (let i = 0; i < pcP[f - 1]; i++) { const [x, z] = grid(i, pcP[f - 1]); fin.push(mk(`${P}-PC${i + 1}`, f, x, z, 10)) }
    for (let i = 0; i < telP[f - 1]; i++) { const [x, z] = grid(i, telP[f - 1]); fin.push(mk(`${P}-TEL${i + 1}`, f, x + 0.5, z + 0.5, 40, POE_W.tel)) }
    for (let i = 0; i < camP[f - 1]; i++) fin.push(mk(`${P}-CAM${i + 1}`, f, (24 * (i + 0.5)) / camP[f - 1], 12.8, 30, POE_W.cam))
    for (let i = 0; i < apP[f - 1]; i++) fin.push(mk(`${P}-AP${i + 1}`, f, (24 * (i + 0.5)) / apP[f - 1], 7, req.invitados ? 20 : 10, POE_W.ap, 'ap-omada'))
  }
  for (let i = 0; i < imp; i++) fin.push(mk(`P01-IMP${i + 1}`, 1, 22, 3 + i * 1.5, 50))

  // Switches por piso: menor k de equipos que satisface puertos y PoE; elección según perfil.
  const swCat = CATALOGO.filter(m => m.categoria === 'switch')
  const swsPiso: { id: string; modeloId: string; piso: number; n: number }[] = []
  for (let f = 1; f <= pisos; f++) {
    const ds = fin.filter(d => d.piso === f)
    const need = Math.ceil(ds.length * (1 + g)), dem = ds.reduce((s, d) => s + (d.cargaPoeW ?? 0), 0)
    let elegido: { k: number; m: typeof swCat[0] } | null = null
    for (let k = 1; k <= 8 && !elegido; k++) {
      const ok = swCat.filter(m => m.puertos >= Math.ceil(need / k) && m.poeBudgetW >= Math.ceil(dem / k) * MARGEN_POE[perfil])
      if (ok.length) elegido = { k, m: perfil === 'empresarial' ? ok.sort((a, b) => b.poeBudgetW - a.poeBudgetW)[0] : ok.sort((a, b) => a.precioCLPNeto - b.precioCLPNeto)[0] }
    }
    if (!elegido) { elegido = { k: 8, m: swCat.sort((a, b) => b.puertos - a.puertos)[0] }; sup.push(`Piso ${f}: ningún modelo del catálogo cumple con 8 switches; revisar manualmente.`) }
    reparte(ds.length, elegido.k).forEach((n, i) => swsPiso.push({ id: `P0${f}-SW0${i + 1}`, modeloId: elegido!.m.id, piso: f, n }))
  }
  // Rack: UPS (2U, abajo) + router + [patch panel, organizador, switch] por switch.
  const pila: { id: string; modeloId: string }[] = [{ id: 'P01-RT01', modeloId: 'rt-mikrotik' }]
  if (perfil === 'empresarial') { pila.push({ id: 'P01-RT02', modeloId: 'rt-mikrotik' }); sup.push('Empresarial: segundo router (redundancia de salida WAN, a configurar) y reserva de rack ≥ 50 %.') }
  swsPiso.forEach(s => { const pp = Math.ceil(s.n / 24); for (let i = 0; i < pp; i++) pila.push({ id: `${s.id.replace('SW', 'PP')}${pp > 1 ? '-' + (i + 1) : ''}`, modeloId: 'pp-24' }); pila.push({ id: s.id.replace('SW', 'ORG'), modeloId: 'org-1u' }, { id: s.id, modeloId: s.modeloId }) })
  const uUsadas = 2 + pila.reduce((s, x) => s + modelo(x.modeloId).u, 0)
  const uTotal = RACKS.find(u => (u - uUsadas) / u >= (perfil === 'empresarial' ? Math.max(g, 0.5) : g)) ?? (sup.push('Ningún rack estándar ≤42 U deja la reserva solicitada; revisar con segundo rack.'), 42)
  let u = 3
  pila.forEach(x => { dispositivos.push({ id: x.id, modeloId: x.modeloId, piso: 1, x: 2, z: 2, rackId: 'RACK-01', uPos: u, etiqueta: x.id }); u += modelo(x.modeloId).u })
  const raiz = dispositivos.find(d => d.id === swsPiso[0].id)!
  // Cables: cada dispositivo final al switch de su piso (reparto equilibrado).
  const cont: Record<string, number> = {}
  fin.forEach(d => {
    const cand = swsPiso.filter(s => s.piso === d.piso)
    const s = cand.reduce((a, b) => ((cont[a.id] ?? 0) / a.n <= (cont[b.id] ?? 0) / b.n ? a : b)); cont[s.id] = (cont[s.id] ?? 0) + 1
    dispositivos.push(d)
    cables.push({ id: `CBL-${d.id}`, medio: 'cat6', origen: d.id, destino: s.id, ruta: ruta(d, raiz), reservaM: 3, patchM: 5 })
  })
  const p: Proyecto = { nombre: `Propuesta · ${perfil}`, cliente: 'Según requerimientos ingresados', demo: false, racks: [{ id: 'RACK-01', piso: 1, x: 2, z: 2, uTotal, maxKg: KG_RACK[uTotal], profundidadMm: 800 }],
    dispositivos, cables, tarifaCLPkWh: 150, presupuestoClienteCLP: req.presupuestoCLP ?? 0, crecimiento: g, supuestos: sup, textoOriginal: texto, perfil }
  if (req.ups !== false) {
    const w = cargaUPS(p).w, ups = CATALOGO.filter(m => m.categoria === 'ups').sort((a, b) => a.capW! - b.capW!)
    const f = FACTOR_UPS[perfil]
    const sel = ups.find(m => m.capW! * f >= w && m.capVA! * f >= w / 0.9) ?? (sup.push('Carga mayor que toda UPS del catálogo: se requiere UPS mayor o dos unidades.'), ups[ups.length - 1])
    dispositivos.push({ id: 'UPS-01', modeloId: sel.id, piso: 1, x: 2, z: 2, rackId: 'RACK-01', uPos: 1, etiqueta: 'UPS-01' })
    p.upsId = sel.id; p.upsDeviceId = 'UPS-01'
    sup.push(`UPS dimensionada con factor de carga máximo ${f * 100} % (criterio del perfil ${perfil}) y FP 0,9 supuesto.`)
  } else sup.push('Cliente no solicitó respaldo energético: sin UPS.')
  return p
}
