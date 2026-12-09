import { describe, it, expect } from 'vitest'
import { parseReq, analizar, contarDetectados } from './requerimientos'

const un = (t: string) => parseReq(t)
describe('cantidades: distintas formas de redactar', () => {
  it.each([
    ['Hay 45 computadores en la oficina', 45], ['Computadores: 45', 45], ['Computadores = 45', 45], ['Computadores | 45', 45], ['Computadores .......... 45', 45],
    ['Computadores\t45', 45], ['Cantidad de computadores: 45', 45], ['Nº de computadores: 45', 45], ['Total computadores: 45', 45], ['Computadores (45)', 45],
    ['- Computadores 45', 45], ['cuarenta y cinco computadores', 45], ['Computadores: cuarenta y cinco', 45], ['45 PCs de escritorio', 45], ['1.200 computadores', 1200],
  ])('%s → %i', (t, n) => expect(un(t).pcs).toBe(n))
  it('números escritos con palabras hasta miles', () => {
    expect(un('ciento veinte usuarios').usuarios).toBe(120); expect(un('dos mil quinientos usuarios').usuarios).toBe(2500); expect(un('mil usuarios').usuarios).toBe(1000)
    expect(un('veintiún trabajadores').usuarios).toBe(21); expect(un('treinta y cinco notebooks').pcs).toBe(35)
  })
  it('«un/una» antes del sustantivo es 1, pero no una palabra suelta', () => {
    expect(un('un servidor y una impresora').servidores).toBe(1); expect(un('una cámara IP').camaras).toBe(1)
    expect(un('una sala de servidores y una red de invitados').servidores).toBeNull()
  })
  it('no confunde la numeración de listas ni los pisos con cantidades', () => {
    const r = un('1) Piso 2: 25 computadores\n2) Cámaras IP: 8')
    expect(r.pisos).toBeNull(); expect(r.camaras).toBe(8); expect(r.pcs).toBe(25)
  })
  it('no toma como pisos otras cosas llamadas «niveles»', () => expect(un('Se piden 3 niveles de seguridad').pisos).toBeNull())
  it('descarta valores con unidad de otra magnitud', () => expect(un('Usuarios: 60 %').usuarios).toBeNull())
})
describe('sinónimos técnicos en español e inglés', () => {
  it('español', () => {
    const r = un('70 empleados, 50 notebooks, 12 puntos de acceso inalámbricos, 6 cámaras de seguridad, 4 multifuncionales, 20 anexos, 3 niveles de edificio, 90 puntos de datos, 2 servidores, 40 habitaciones')
    expect([r.usuarios, r.pcs, r.aps, r.camaras, r.impresoras, r.telefonos, r.puntosRed, r.servidores, r.habitaciones]).toEqual([70, 50, 12, 6, 4, 20, 90, 2, 40])
  })
  it('inglés', () => {
    const r = un('60 employees, 45 workstations, 8 IP cameras, 6 access points, 3 printers, 2 servers, 30 rooms, 2 floors, 100 network drops, 20 VoIP phones')
    expect([r.usuarios, r.pcs, r.camaras, r.aps, r.impresoras, r.servidores, r.habitaciones, r.pisos, r.puntosRed, r.telefonos]).toEqual([60, 45, 8, 6, 3, 2, 30, 2, 100, 20])
  })
  it('etiquetas en inglés', () => { const r = un('Number of users: 80\nAccess points: 9\nFloors: 3'); expect([r.usuarios, r.aps, r.pisos]).toEqual([80, 9, 3]) })
})
describe('listas y tablas simples', () => {
  it('lista con viñetas y etiquetas', () => {
    const r = un('Requerimientos:\n- Usuarios: 60\n• Computadores: 45\n* Cámaras IP: ocho\n1. Access points ... 6\nImpresoras = 3')
    expect([r.usuarios, r.pcs, r.camaras, r.aps, r.impresoras]).toEqual([60, 45, 8, 6, 3])
  })
  it('tabla de dos columnas (pipes, tabulaciones o espacios)', () => {
    expect(un('| Concepto | Cantidad |\n| Usuarios | 60 |\n| Servidores | 2 |')).toMatchObject({ usuarios: 60, servidores: 2 })
    expect(un('Concepto\tCantidad\nUsuarios\t60\nCámaras IP\t8')).toMatchObject({ usuarios: 60, camaras: 8 })
    expect(un('Usuarios          60\nComputadores      45')).toMatchObject({ usuarios: 60, pcs: 45 })
  })
  it('tabla con encabezados por columna: usa el total si existe', () => {
    const r = un('Piso\tUsuarios\tComputadores\tCámaras IP\n1\t30\t22\t4\n2\t30\t23\t4\nTotal\t60\t45\t8')
    expect([r.usuarios, r.pcs, r.camaras, r.pisos]).toEqual([60, 45, 8, null])
    expect(r.alertas!.some(a => /coincide con la suma/.test(a.mensaje))).toBe(true)
  })
  it('tabla por columnas sin total: suma las secciones', () => {
    const r = un('| Piso | Usuarios | Computadores |\n| 1 | 30 | 22 |\n| 2 | 25 | 23 |')
    expect([r.usuarios, r.pcs]).toEqual([55, 45]); expect(r.alertas!.some(a => /se sumaron las secciones/.test(a.mensaje))).toBe(true)
  })
  it('un total que no coincide con las secciones se señala y prevalece el total', () => {
    const r = un('Piso\tUsuarios\n1\t30\n2\t30\nTotal\t70')
    expect(r.usuarios).toBe(70); expect(r.alertas!.some(a => a.nivel === 'ambiguo' && /suman 60/.test(a.mensaje))).toBe(true)
  })
})
describe('secciones por piso en texto corrido', () => {
  it('suma pisos con el mismo valor (4 + 4 = 8, no 4)', () => expect(un('Piso 1: 4 cámaras. Piso 2: 4 cámaras.').camaras).toBe(8))
  it('encabezados «Piso N» aplican a las líneas siguientes', () => expect(un('Piso 1\n- 20 computadores\nPiso 2\n- 25 computadores').pcs).toBe(45))
  it('el ámbito más cercano manda dentro de una misma oración', () => expect(un('En el piso 2 van 6 access points y en el piso 1, 4 access points.').aps).toBe(10))
  it('un valor global manda sobre las secciones y se avisa si no cuadran', () => {
    const r = un('En total hay 50 computadores. Piso 1: 20 computadores. Piso 2: 25 computadores.')
    expect(r.pcs).toBe(50); expect(r.alertas!.some(a => a.nivel === 'ambiguo' && /suman 45/.test(a.mensaje))).toBe(true)
  })
})
describe('duplicados y contradicciones', () => {
  it('la misma cantidad repetida en varias secciones o páginas no se duplica', () => {
    const r = un('--- Página 1 ---\nSon 60 trabajadores y 45 computadores.\n--- Página 2 ---\nUsuarios: 60\nComputadores: 45\n--- Página 5 ---\nTotal: cuarenta y cinco computadores')
    expect([r.usuarios, r.pcs]).toEqual([60, 45]); expect(r.evidencia!.pcs.menciones).toBe(3); expect(r.evidencia!.pcs.pagina).toBe(1)
  })
  it('valores distintos: no se elige en silencio, se ofrecen candidatos y se bloquea hasta resolver', () => {
    const r = un('--- Página 1 ---\nSe requieren 45 computadores.\n--- Página 4 ---\nComputadores: 50 (con reposición)')
    expect(r.pcs).toBeNull(); expect(r.candidatos!.pcs.map(c => [c.valor, c.pagina])).toEqual([[45, 1], [50, 4]])
    const a = analizar(r); expect(a.contradicciones.join()).toMatch(/45 \(p\. 1\).*50 \(p\. 4\)/); expect(a.bloqueante).toBe(true)
  })
  it('la contradicción desaparece cuando la persona fija el valor', () => {
    const r = un('Computadores: 45\nComputadores: 50')
    expect(analizar(r).contradicciones).toHaveLength(1); expect(analizar({ ...r, pcs: 45 }).contradicciones).toHaveLength(0)
  })
  it('un total explícito prevalece sobre menciones parciales', () => expect(un('Usuarios: 40\nUsuarios totales: 60').usuarios).toBe(60))
})
describe('desconocido no es cero, y no se inventa', () => {
  it('texto sin requerimientos: todo null, sin banderas ni detalles', () => {
    const r = un('Se necesita una red moderna, rápida y segura para la empresa.')
    expect(r).toMatchObject({ usuarios: null, pcs: null, camaras: null, aps: null, impresoras: null, telefonos: null, pisos: null, presupuestoCLP: null, crecimiento: null, servidores: null, habitaciones: null, puntosRed: null })
    expect([r.invitados, r.ups, r.telefoniaIP]).toEqual([false, false, false]); expect(r.detalles).toHaveLength(0); expect(contarDetectados(r)).toBe(0)
  })
  it('un sustantivo sin cantidad no genera ni un cero', () => expect(un('Se requieren impresoras en cada piso y cámaras en los accesos').impresoras).toBeNull())
  it('«por definir» no es un número', () => expect(un('Usuarios: por definir').usuarios).toBeNull())
  it('cero explícito sí se respeta y queda con su evidencia', () => {
    const r = un('Sin impresoras. No se requieren cámaras. 0 servidores.')
    expect([r.impresoras, r.camaras, r.servidores]).toEqual([0, 0, 0]); expect(r.evidencia!.impresoras.fragmento).toContain('Sin impresoras')
  })
  it('lo declarado y luego negado es una contradicción, no un cero', () => expect(un('Se requieren 2 servidores.\nNo se requieren servidores.').servidores).toBeNull())
  it('la negación desactiva los requisitos sí/no y deja constancia', () => {
    const r = un('No se requiere telefonía IP. Sin red de invitados. Sin UPS.')
    expect([r.telefoniaIP, r.invitados, r.ups]).toEqual([false, false, false]); expect(r.evidencia!.telefoniaIP.nota).toMatch(/NO se requiere/)
  })
  it('«respaldo» sigue activando el UPS, pero un respaldo de datos no', () => {
    expect(un('con respaldo').ups).toBe(true); expect(un('respaldo energético con UPS').ups).toBe(true)
    expect(un('respaldo de datos en la nube y copias de seguridad').ups).toBe(false)
  })
})
describe('trazabilidad: fragmento original y página', () => {
  const r = un('--- Página 1 ---\nIntro del cliente.\n--- Página 3 ---\nSe instalarán ocho cámaras IP en los accesos.')
  it('conserva el texto original (tildes y palabras) y la página', () => {
    expect(r.camaras).toBe(8); expect(r.evidencia!.camaras).toMatchObject({ pagina: 3 }); expect(r.evidencia!.camaras.fragmento).toContain('ocho cámaras IP')
  })
  it('sin marcadores de página no se inventa una', () => expect(un('8 cámaras').evidencia!.camaras.pagina).toBeUndefined())
  it('mantiene el texto interpretado (compatibilidad)', () => expect(r.fuentes.camaras).toContain('8'))
})
describe('presupuesto en CLP', () => {
  it.each([
    ['Presupuesto: $ 12.500.000', 12_500_000], ['Presupuesto máximo de CLP 8.000.000', 8_000_000], ['presupuesto de 12 millones', 12_000_000], ['Presupuesto: doce millones de pesos', 12_000_000],
    ['presupuesto de 12,5 millones', 12_500_000], ['presupuesto disponible: $9.500.000 IVA incluido', 9_500_000], ['Budget: CLP 9,500,000', 9_500_000], ['presupuesto de 850 mil pesos', 850_000],
  ])('%s', (t, v) => expect(un(t).presupuestoCLP).toBe(v))
  it('una cifra sin moneda ni unidad no se toma como presupuesto', () => {
    const r = un('presupuesto de 12 personas'); expect(r.presupuestoCLP).toBeNull(); expect(r.alertas!.some(a => /sin unidad de moneda/.test(a.mensaje))).toBe(true)
  })
  it('UF o dólares no se convierten solos', () => {
    for (const t of ['Presupuesto: 500 UF', 'Presupuesto: US$ 10.000', 'presupuesto de 15.000 dólares']) { const r = un(t); expect(r.presupuestoCLP).toBeNull(); expect(r.alertas!.some(a => /otra moneda|UF/.test(a.mensaje))).toBe(true) }
  })
  it('advierte si el monto es neto (+ IVA)', () => expect(un('Presupuesto: $ 8.000.000 + IVA').alertas!.some(a => /neto/.test(a.mensaje))).toBe(true))
  it('dos presupuestos distintos son una contradicción', () => expect(un('Presupuesto: $ 8.000.000\nPresupuesto: $ 12.000.000').presupuestoCLP).toBeNull())
})
describe('crecimiento, dimensiones, autonomía y VLAN', () => {
  it.each([['crecimiento del 30 %', 0.3], ['capacidad de crecimiento de treinta por ciento', 0.3], ['20% de holgura', 0.2], ['expected growth 25%', 0.25], ['reserva de puertos del 15 %', 0.15]])('crecimiento: %s', (t, v) => expect(un(t).crecimiento).toBeCloseTo(v))
  it('dimensiones y superficie', () => {
    expect(un('Planta de 24 x 14 m')).toMatchObject({ largoM: 24, anchoM: 14 }); expect(un('14 por 24 metros')).toMatchObject({ largoM: 24, anchoM: 14 })
    expect(un('Superficie 336 m2').areaM2).toBe(336); expect(un('3.500 metros cuadrados').areaM2).toBe(3500); expect(un('altura libre de 2,8 m').alturaM).toBe(2.8)
  })
  it('autonomía del UPS en minutos u horas', () => {
    expect(un('autonomía de 30 minutos').autonomiaUpsMin).toBe(30); expect(un('UPS con autonomía de 2 horas').autonomiaUpsMin).toBe(120); expect(un('respaldo de 45 min').autonomiaUpsMin).toBe(45)
    expect(un('15 minutos de autonomía').autonomiaUpsMin).toBe(15)
  })
  it('VLAN: conteo explícito o VLAN nombradas', () => {
    expect(un('Se requieren 4 VLANs').vlans).toBe(4); expect(un('VLAN 10 usuarios, VLAN 20 invitados y VLAN 30 cámaras').vlans).toBe(3); expect(un('Sin segmentación').vlans).toBeNull()
  })
})
describe('requerimientos cualitativos', () => {
  const tipos = (t: string) => un(t).detalles!.map(d => `${d.tipo}:${d.etiqueta}`)
  it('seguridad, segmentación y redundancia', () => {
    const d = tipos('Se requiere firewall, VPN, autenticación 802.1X, segmentación por VLAN, doble enlace con doble ISP y alta disponibilidad.')
    expect(d).toEqual(expect.arrayContaining(['seguridad:Firewall', 'seguridad:VPN', 'seguridad:802.1X / RADIUS / NAC', 'segmentacion:VLAN', 'segmentacion:Segmentación / redes separadas', 'redundancia:Doble enlace / proveedor', 'redundancia:Redundancia / alta disponibilidad']))
  })
  it('requisitos técnicos y normas', () => expect(tipos('Cableado categoría 6A según TIA/EIA-568, fibra óptica monomodo, enlaces de 10 Gbps y PoE+')).toEqual(expect.arrayContaining(['tecnico:Cableado Cat 6A', 'norma:TIA/EIA-568', 'tecnico:Fibra óptica', 'tecnico:Enlaces 10 Gbps', 'tecnico:PoE'])))
  it('no registra lo que el texto excluye', () => expect(tipos('Sin VPN. No se requiere firewall.')).toEqual([]))
  it('restricciones: oración completa, no los títulos', () => {
    const d = un('4. Restricciones\nNo se permite perforar muros exteriores del edificio. El cliente prefiere trabajar de noche.').detalles!.filter(x => x.tipo === 'restriccion')
    expect(d.map(x => x.etiqueta)).toEqual(['No se permite perforar muros exteriores del edificio.'])
  })
  it('cuenta menciones sin duplicar', () => expect(un('Firewall perimetral.\nIncluir firewall en el piso 2.').detalles!.find(d => d.etiqueta === 'Firewall')!.menciones).toBe(2))
})
describe('análisis previo a generar', () => {
  it('lo declarado pero no modelado se informa', () => {
    const a = analizar(un('60 usuarios, 2 servidores, 24 x 14 m, 4 VLANs, autonomía de 30 minutos, firewall'))
    expect(a.noModelados.join(' ')).toMatch(/Servidores declarados: 2/); expect(a.noModelados.join(' ')).toMatch(/24 × 14/); expect(a.noModelados.join(' ')).toMatch(/Seguridad declaradas: Firewall/)
  })
  it('pide la autonomía si hay UPS sin ese dato', () => expect(analizar(un('60 usuarios con UPS')).faltantes.join()).toMatch(/Autonomía/))
  it('un documento formal completo se interpreta de punta a punta', () => {
    const r = un(`BASES TÉCNICAS
1. Antecedentes
La empresa opera un edificio de tres pisos con una dotación de sesenta trabajadores y cuarenta y cinco computadores de escritorio.
2. Requerimientos
- Cámaras IP: 8
- Access points: seis
- Telefonía IP (40 anexos)
- Red de invitados aislada por VLAN
- Respaldo energético: autonomía de 30 minutos
- Crecimiento esperado: 25 %
- Presupuesto máximo: $ 18.500.000 IVA incluido`)
    expect(r).toMatchObject({ pisos: 3, usuarios: 60, pcs: 45, camaras: 8, aps: 6, telefonos: 40, telefoniaIP: true, invitados: true, ups: true, autonomiaUpsMin: 30, crecimiento: 0.25, presupuestoCLP: 18_500_000 })
    expect(analizar(r).bloqueante).toBe(false)
  })
})
describe('robustez', () => {
  it('entradas extrañas no fallan', () => { for (const t of ['', '   \n\n', '!!!', '45', 'Computadores:', '--- Página 1 ---', '\t\t', 'x'.repeat(5000)]) expect(() => parseReq(t)).not.toThrow() })
  it('texto grande en tiempo razonable', () => {
    const t = Array.from({ length: 4000 }, (_, i) => `Línea ${i}: se menciona la oficina ${i} con ${i % 7} usuarios y algunos equipos en la sala.`).join('\n')
    const t0 = performance.now(); parseReq(t); expect(performance.now() - t0).toBeLessThan(3000)
  })
})
