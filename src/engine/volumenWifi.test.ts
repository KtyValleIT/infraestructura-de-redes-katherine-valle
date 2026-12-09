import { describe, it, expect } from 'vitest'
import { demoProyecto } from './demo'
import { apsDe, paramsDe, rssi } from './wifi'
import { volumenAP, alcanceMedio } from './volumenWifi'
import { huellaDe } from './planta'

describe('volumen WiFi 3D (coherente con el modelo de propagación)', () => {
  const p = demoProyecto('ok'), prm = paramsDe(p), ap = apsDe(p)[0]
  it('el alcance de cada dirección respeta los umbrales del modelo y el nivel fuerte no supera al aceptable', () => {
    const v = volumenAP(p, ap, prm, '5')
    v.aceptable.forEach((r, k) => { const t = (2 * Math.PI * k) / v.aceptable.length, x = ap.x + Math.cos(t) * r, z = ap.z + Math.sin(t) * r; if (r > 0) expect(rssi(p, ap, x, z, prm, '5').dbm).toBeGreaterThanOrEqual(prm.umbrales.aceptable); expect(v.fuerte[k]).toBeLessThanOrEqual(r + 1e-9) })
    expect(alcanceMedio(v.fuerte)).toBeGreaterThan(2)
  })
  it('queda dentro de la huella y no modifica el proyecto ni el cálculo', () => {
    const { w, d } = huellaDe(p), antes = JSON.stringify(p), v = volumenAP(p, ap, prm, '2.4')
    v.aceptable.forEach((r, k) => { const t = (2 * Math.PI * k) / v.aceptable.length; expect(ap.x + Math.cos(t) * r).toBeLessThanOrEqual(w + 0.3); expect(ap.z + Math.sin(t) * r).toBeLessThanOrEqual(d + 0.3) })
    expect(JSON.stringify(p)).toBe(antes); expect(volumenAP(p, ap, prm, '2.4')).toBe(v)
  })
})
