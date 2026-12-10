import * as THREE from 'three'
/** Identificación visual por tipo de equipo de rack (independiente de estados, LEDs, fallas, selección y resaltado). */
export const ID_TIPO: Record<string, { color: string; nombre: string }> = {
  switch: { color: '#38A5E8', nombre: 'SWITCH' }, router: { color: '#E59A45', nombre: 'ROUTER' }, patch: { color: '#B8C3CE', nombre: 'PATCH PANEL · pasivo' },
  firewall: { color: '#A78BFA', nombre: 'FIREWALL' }, ups: { color: '#D4B94E', nombre: 'UPS' } }
export const colorTipo = (cat: string) => ID_TIPO[cat]?.color
const mats = new Map<string, THREE.MeshBasicMaterial>(), texs = new Map<string, THREE.CanvasTexture>()
export const matTipo = (cat: string) => { const c = colorTipo(cat); if (!c) return null; let m = mats.get(c); if (!m) { m = new THREE.MeshBasicMaterial({ color: c, toneMapped: false }); mats.set(c, m) } return m }
/** Etiqueta con tipo e ID sobre el color del tipo (textura en caché por tipo+ID). */
export const texEtiqueta = (cat: string, id: string) => { const k = `${cat}|${id}`; let t = texs.get(k); if (t) return t
  const c = document.createElement('canvas'); c.width = 1024; c.height = 40; const g = c.getContext('2d')!; g.fillStyle = colorTipo(cat) ?? '#999'; g.fillRect(0, 0, 1024, 40)
  g.fillStyle = '#1B1D21'; g.font = '700 28px "IBM Plex Sans",Arial,sans-serif'; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillText(ID_TIPO[cat]?.nombre ?? cat, 14, 21); g.textAlign = 'right'; g.fillText(id, 1010, 21)
  t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; texs.set(k, t); return t }
