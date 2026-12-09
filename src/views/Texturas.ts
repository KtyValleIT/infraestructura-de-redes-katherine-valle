/** Texturas procedurales ligeras (etapa 9.3.1): se dibujan una sola vez en un canvas pequeño, se cachean y se reutilizan. Sin imágenes ni servicios externos. */
import * as THREE from 'three'

export type TipoTextura = 'madera' | 'maderaOscura' | 'ceramica' | 'hormigon' | 'ladrillo' | 'pintura' | 'metal' | 'cielo'
/** Metros que cubre una repetición de cada textura (el mapeo es por coordenadas del mundo: la escala real no depende del tamaño del muro o piso). */
export const ESCALA_M: Record<TipoTextura, number> = { madera: 2, maderaOscura: 2, ceramica: 1.2, hormigon: 2, ladrillo: 1, pintura: 1.5, metal: 0.25, cielo: 1.2 }
const N = 512

const rng = (seed: number) => () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
/** Tablones: filas de 0,15 m con juntas escalonadas. Cada fila suma exactamente el ancho del lienzo (la textura repite sin costura). Puro y determinista. */
export function layoutTablones(seed = 7, filas = 13, ancho = N): { fila: number; x0: number; x1: number }[] {
  const r = rng(seed), out: { fila: number; x0: number; x1: number }[] = []
  for (let f = 0; f < filas; f++) { let x = Math.floor(r() * 120) - 60; const fin = x + ancho
    while (x < fin) { const largo = 160 + Math.floor(r() * 160), x1 = Math.min(fin, x + largo), resto = fin - x1; const e = resto < 90 ? fin : x1; out.push({ fila: f, x0: x, x1: e }); x = e } }
  return out
}
/** Ladrillos a soga: filas alternadas con medio ladrillo de desfase. */
export function layoutLadrillo(filas = 10, porFila = 4): { fila: number; col: number; desfase: number }[] {
  const out: { fila: number; col: number; desfase: number }[] = []
  for (let f = 0; f < filas; f++) for (let c = 0; c < porFila + (f % 2); c++) out.push({ fila: f, col: c, desfase: f % 2 ? -0.5 : 0 })
  return out
}

function dibuja(t: TipoTextura): HTMLCanvasElement {
  const cv = document.createElement('canvas'); cv.width = cv.height = N; const g = cv.getContext('2d')!, r = rng(t.length * 131 + t.charCodeAt(0))
  const manchas = (n: number, rmin: number, rmax: number, clar: string, osc: string, a: number) => { for (let i = 0; i < n; i++) { const x = r() * N, y = r() * N, rad = rmin + r() * (rmax - rmin); const col = r() > 0.5 ? clar : osc, al = a * (0.4 + r() * 0.6); for (const dx of [-N, 0, N]) for (const dy of [-N, 0, N]) { const gr = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, rad); gr.addColorStop(0, col); gr.addColorStop(1, col + '00'); g.globalAlpha = al; g.fillStyle = gr; g.fillRect(x + dx - rad, y + dy - rad, rad * 2, rad * 2) } } g.globalAlpha = 1 }
  if (t === 'madera' || t === 'maderaOscura') {
    const osc = t === 'maderaOscura', h = osc ? 22 : 30, l0 = osc ? 22 : 52, alto = N / 13
    g.fillStyle = osc ? '#2A1B10' : '#3A2614'; g.fillRect(0, 0, N, N)
    layoutTablones(osc ? 11 : 7).forEach(s => {
      const y = s.fila * alto, w = s.x1 - s.x0, l = l0 + (r() - 0.5) * 9, sat = 38 + r() * 14
      for (const off of [0, N, -N]) { const x0 = s.x0 + off; if (x0 + w < 0 || x0 > N) continue
        g.fillStyle = `hsl(${h + (r() - 0.5) * 5},${sat}%,${l}%)`; g.fillRect(x0 + 1, y + 1, w - 2, alto - 2)
        g.lineWidth = 1; for (let k = 0; k < 9; k++) { const yy = y + 2 + r() * (alto - 4), a = 0.04 + r() * 0.09; g.strokeStyle = r() > 0.4 ? `rgba(40,22,8,${a})` : `rgba(255,230,190,${a * 0.7})`; g.beginPath(); g.moveTo(x0 + 1, yy); for (let x = 0; x <= w; x += 24) g.lineTo(x0 + 1 + x, yy + Math.sin((x0 + x) * 0.03 + k) * 0.9); g.stroke() }
        if (r() > 0.8) { g.fillStyle = 'rgba(40,22,8,0.22)'; g.beginPath(); g.ellipse(x0 + w * (0.2 + r() * 0.6), y + alto / 2, 5 + r() * 6, 2 + r() * 1.5, 0, 0, 7); g.fill() } }
    })
  } else if (t === 'ceramica') {
    g.fillStyle = '#8F8E8A'; g.fillRect(0, 0, N, N); const lado = N / 2
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { const v = 218 + Math.floor((r() - 0.5) * 12); g.fillStyle = `rgb(${v},${v - 2},${v - 6})`; g.fillRect(i * lado + 3, j * lado + 3, lado - 6, lado - 6)
      for (let k = 0; k < 160; k++) { g.fillStyle = r() > 0.5 ? 'rgba(255,255,255,0.18)' : 'rgba(90,90,90,0.07)'; g.fillRect(i * lado + 4 + r() * (lado - 8), j * lado + 4 + r() * (lado - 8), 2 + r() * 3, 2 + r() * 3) } }
  } else if (t === 'hormigon') {
    g.fillStyle = '#B4B6BA'; g.fillRect(0, 0, N, N); manchas(70, 20, 70, '#C4C6CA', '#9EA1A6', 0.16); manchas(220, 1, 3, '#D8DADD', '#7E8187', 0.35)
    g.strokeStyle = 'rgba(70,72,78,0.18)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(0, N / 2); g.lineTo(N, N / 2); g.moveTo(N / 2, 0); g.lineTo(N / 2, N); g.stroke() // juntas de paño, muy discretas
  } else if (t === 'ladrillo') {
    g.fillStyle = '#C9C2B6'; g.fillRect(0, 0, N, N); const bh = N / 10, bw = N / 4
    layoutLadrillo().forEach(b => { const x = (b.col + b.desfase) * bw, y = b.fila * bh, v = (r() - 0.5) * 22
      for (const off of [0, N, -N]) { g.fillStyle = `rgb(${168 + v},${86 + v * 0.6},${66 + v * 0.5})`; g.fillRect(x + off + 2, y + 2, bw - 4, bh - 4) }
      g.fillStyle = 'rgba(0,0,0,0.07)'; g.fillRect(x + 2, y + bh - 5, bw - 4, 3) })
    manchas(40, 6, 22, '#D2A087', '#7A3E30', 0.1)
  } else if (t === 'pintura') {
    g.fillStyle = '#F4F4F4'; g.fillRect(0, 0, N, N); manchas(60, 30, 90, '#FFFFFF', '#E0E0E0', 0.2); manchas(300, 1, 2, '#FFFFFF', '#CFCFCF', 0.25)
  } else if (t === 'cielo') {
    g.fillStyle = '#9CA0A6'; g.fillRect(0, 0, N, N); const lado = N / 2
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { g.fillStyle = '#EFEFEC'; g.fillRect(i * lado + 4, j * lado + 4, lado - 8, lado - 8); for (let k = 0; k < 260; k++) { g.fillStyle = `rgba(90,92,96,${0.1 + r() * 0.16})`; g.fillRect(i * lado + 8 + r() * (lado - 16), j * lado + 8 + r() * (lado - 16), 1.5, 1.5) } }
  } else {
    g.fillStyle = '#C8CCD2'; g.fillRect(0, 0, N, N); for (let y = 0; y < N; y += 2) { g.fillStyle = r() > 0.5 ? `rgba(255,255,255,${0.1 + r() * 0.2})` : `rgba(60,64,72,${0.06 + r() * 0.16})`; g.fillRect(0, y, N, 2) }
  }
  return cv
}
const cache = new Map<TipoTextura, THREE.CanvasTexture>()
export function textura(t: TipoTextura): THREE.CanvasTexture {
  let x = cache.get(t); if (x) return x
  if (typeof document === 'undefined') return new THREE.CanvasTexture(null as unknown as HTMLCanvasElement) // pruebas sin DOM
  x = new THREE.CanvasTexture(dibuja(t)); x.wrapS = x.wrapT = THREE.RepeatWrapping; x.colorSpace = THREE.SRGBColorSpace; x.anisotropy = 4; cache.set(t, x); return x
}
/** Material estándar con textura mapeada por coordenadas del MUNDO (triplanar sencillo: suelo por X/Z, muros por su plano). Mantiene la escala real sin importar el tamaño de cada pieza. */
const matCache = new Map<string, THREE.MeshStandardMaterial>()
export function matTextura(t: TipoTextura, color = '#FFFFFF', rough = 0.8, metal = 0, extra: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
  const k = `${t}|${color}|${rough}|${metal}|${JSON.stringify(extra)}`; let m = matCache.get(k); if (m) return m
  m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, map: textura(t), ...extra })
  const esc = (1 / ESCALA_M[t]).toFixed(5)
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP = (modelMatrix * vec4(position, 1.0)).xyz; vWN = normalize(mat3(modelMatrix) * normal);')
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN;').replace('#include <map_fragment>', `vec3 an = abs(normalize(vWN)); vec2 uvT = (an.y > 0.6 ? vWP.xz : (an.x > an.z ? vWP.zy : vWP.xy)) * ${esc}; diffuseColor *= texture2D(map, uvT);`)
  }
  m.customProgramCacheKey = () => 'mundo' + esc
  matCache.set(k, m); return m
}
