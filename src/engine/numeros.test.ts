import { describe, it, expect } from 'vitest'
import { plegar, convertirNumeros, normalizar, valorPalabras } from './numeros'

describe('plegado', () => {
  it('quita tildes y mayúsculas conservando la longitud', () => {
    const t = 'Cámaras IP · Ñandú, ÁÉÍÓÚ ü'
    expect(plegar(t)).toBe('camaras ip · nandu, aeiou u'); expect(plegar(t)).toHaveLength(t.length)
  })
  it('normaliza espacios Unicode (p. ej. no separables de un PDF)', () => expect(plegar('45 pcs')).toBe('45 pcs'))
})
describe('números en palabras', () => {
  const c = (s: string) => normalizar(s)
  it('unidades, decenas compuestas y centenas', () => {
    expect(c('ocho camaras')).toBe('8 camaras'); expect(c('veintidós')).toBe('22'); expect(c('treinta y uno')).toBe('31')
    expect(c('cuarenta y cinco pcs')).toBe('45 pcs'); expect(c('ciento veinte puntos')).toBe('120 puntos'); expect(c('doscientos cincuenta y seis')).toBe('256')
  })
  it('miles', () => { expect(c('dos mil quinientos usuarios')).toBe('2500 usuarios'); expect(c('mil usuarios')).toBe('1000 usuarios'); expect(c('ciento veinte mil')).toBe('120000') })
  it('no toca artículos ni montos con «mil»/«millones»', () => {
    expect(c('una sala y un rack')).toBe('una sala y un rack'); expect(c('presupuesto de 12 mil')).toBe('presupuesto de 12 mil')
    expect(c('dos mil millones')).toBe('dos mil millones'); expect(c('doce millones')).toBe('12 millones')
  })
  it('no encadena números independientes', () => expect(c('dos tres cuatro')).toBe('2 3 4'))
  it('valorPalabras', () => { expect(valorPalabras('cuarenta y cinco')).toBe(45); expect(valorPalabras('mil quinientos')).toBe(1500) })
})
describe('trazabilidad: volver al texto original', () => {
  it('mapea posiciones del texto convertido al original', () => {
    const orig = 'Se piden ocho cámaras IP y cuarenta y cinco computadores.', f = plegar(orig), cv = convertirNumeros(f)
    expect(cv.texto).toBe('se piden 8 camaras ip y 45 computadores.')
    const i = cv.texto.indexOf('8 camaras'), j = i + '8 camaras ip'.length
    expect(orig.slice(cv.aOriginal(i, 'ini'), cv.aOriginal(j, 'fin'))).toBe('ocho cámaras IP')
    const k = cv.texto.indexOf('45 computadores'), m = k + '45 computadores'.length
    expect(orig.slice(cv.aOriginal(k, 'ini'), cv.aOriginal(m, 'fin'))).toBe('cuarenta y cinco computadores')
  })
})
describe('porcentajes', () => it('«por ciento» no es «por 100»', () => { expect(normalizar('treinta por ciento')).toBe('30 por ciento'); expect(normalizar('ciento veinte')).toBe('120') }))
