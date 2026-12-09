import { describe, it, expect } from 'vitest'
import { dispPuertos, posPuerto } from './Telecom3D'
import { CATALOGO } from '../engine/catalog'

describe('9.2 · disposición visual de puertos', () => {
  it('cada puerto del catálogo cae dentro del frente (0,56 m) y sin solaparse', () => {
    CATALOGO.filter(m => ['switch', 'patch', 'router', 'firewall'].includes(m.categoria) && m.puertos > 0).forEach(m => {
      const d = dispPuertos(m.categoria, m.puertos, m.sfp), pts = Array.from({ length: m.puertos }, (_, i) => posPuerto(d, i, 0.04))
      pts.forEach(([x]) => { expect(x).toBeGreaterThanOrEqual(-0.28); expect(x).toBeLessThanOrEqual(0.28) })
      expect(new Set(pts.map(q => q.join())).size).toBe(m.puertos)
    })
  })
})
