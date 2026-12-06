import { describe, it, expect } from 'vitest'
import { parseReq, analizar, normalizar } from './requerimientos'
import { generar } from './generar'
import { validar } from './validate'
import { presupuesto } from './calc'
const TXT = 'Necesito implementar una red para una empresa de dos pisos, con 60 trabajadores, 45 computadores, ocho cámaras IP, seis access points, una sala de servidores, red de invitados independiente, telefonía IP, respaldo energético y capacidad de crecimiento del 30 %'
describe('parser', () => {
  it('normaliza números en palabras', () => expect(normalizar('cuarenta y cinco pcs y ocho camaras')).toBe('45 pcs y 8 camaras'))
  it('extrae el ejemplo del prompt', () => {
    const r = parseReq(TXT)
    expect([r.pisos, r.usuarios, r.pcs, r.camaras, r.aps, r.crecimiento]).toEqual([2, 60, 45, 8, 6, 0.3])
    expect(r.invitados && r.ups && r.telefoniaIP).toBe(true); expect(r.fuentes.camaras).toContain('8')
  })
  it('detecta faltantes y no inventa datos', () => {
    const r = parseReq('quiero una red'); expect(r.usuarios).toBeNull(); expect(analizar(r).bloqueante).toBe(true)
  })
  it('presupuesto en millones', () => expect(parseReq('presupuesto de 12 millones').presupuestoCLP).toBe(12_000_000))
})
describe('generador', () => {
  const r = parseReq(TXT)
  it.each(['economico', 'equilibrado', 'empresarial'] as const)('perfil %s: sin críticos de cableado/PoE/UPS/rack', perfil => {
    const p = generar(r, perfil, TXT)
    const crit = validar(p).filter(h => h.critico && h.estado === 'no_cumple')
    expect(crit).toEqual([]); expect(p.dispositivos.filter(d => !d.modeloId)).toHaveLength(98)
    expect(p.dispositivos.filter(d => d.modeloId === 'ap-omada')).toHaveLength(6)
  })
  it('escala de costos: económico ≤ equilibrado ≤ empresarial', () => {
    const c = (x: 'economico' | 'equilibrado' | 'empresarial') => presupuesto(generar(r, x)).total
    expect(c('economico')).toBeLessThanOrEqual(c('equilibrado')); expect(c('equilibrado')).toBeLessThanOrEqual(c('empresarial'))
  })
  it('empresarial difiere del equilibrado (redundancia y rack)', () => {
    const a = generar(r, 'equilibrado'), b = generar(r, 'empresarial')
    expect(b.dispositivos.some(d => d.id === 'P01-RT02')).toBe(true); expect(a.dispositivos.some(d => d.id === 'P01-RT02')).toBe(false)
    expect(presupuesto(b).total).toBeGreaterThan(presupuesto(a).total)
  })
  it('registra supuestos y texto original', () => { const p = generar(r, 'equilibrado', TXT); expect(p.textoOriginal).toBe(TXT); expect(p.supuestos!.length).toBeGreaterThan(2) })
})
