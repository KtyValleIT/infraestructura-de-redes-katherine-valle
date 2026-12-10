# NEXORA, Etapa 10.1: Auditoría de ingeniería y cumplimiento de rúbrica

Base: versión 9.4 (319 tests). Resultado: 339 tests aprobados, TypeScript sin errores, build de producción correcto.
Nota: la pauta oficial de la Unidad 3 no venía adjunta. La matriz usa los apartados 1 a 9 del prompt de la etapa como criterios 2.1 a 2.9 (en ese orden). Si la numeración real difiere, solo hay que reasignar las filas.

## 1. Hallazgos confirmados y causas

| # | Sev. | Hallazgo | Causa | Estado |
|---|------|----------|-------|--------|
| H1 | Crítico | Enlace entre switches del mismo rack con ~3,7 m verticales | `ruta()` (demo.ts) subía siempre a la bandeja del cielo (cota piso + 2,7 m) y bajaba a 1,0 m, aunque ambos equipos estuvieran en el mismo rack. Cálculo: (2,7 − 0,75) + (2,7 − 1,0) = 3,65 m | Corregido |
| H2 | Alto | Caso switch $1.900.000 → +$2.967.563 | No era un error aritmético: 1.900.000 × 1,25 (mano de obra 25 %) × 1,05 (contingencia 5 %) × 1,19 (IVA) = 2.967.562,5. El defecto de diseño era que la mano de obra era un % del precio de los equipos | Corregido (modelo nuevo) |
| H3 | Alto | La cubicación solo tenía equipos y metros de cable. Faltaban jacks, faceplates, patch cords, organizadores, canaletas, rack, accesorios, soportes, herramientas | Motor de presupuesto mínimo | Corregido (cubicacion.ts) |
| H4 | Alto | Sin estructura para precios reales (proveedor, fuente, fecha, estado) ni descuento | No existía | Corregido |
| H5 | Alto | Sin matriz de riesgos ni medidas de seguridad. Plan sin fase de etiquetado, duraciones no persistentes | No existía | Corregido |
| H6 | Medio | Autonomía UPS no consideraba la eficiencia del inversor | Solo 80 % utilizable | Corregido (factor 0,9 documentado) |
| H7 | Medio | En enlaces rack a equipo final, el extremo del rack termina a 1,0 m de altura fija, no en la U real del patch panel | Convención del modelo | Documentado, no cambiado (afectaría todas las longitudes) |
| H8 | Medio | No existe el concepto «salida doble» en el modelo de datos | Cada equipo final tiene su propio cable | Mitigado: la cubicación agrupa equipos a ≤ 1 m del mismo piso en una salida doble (2 enlaces independientes) |
| H9 | Bajo | Cada tecla en los campos de precio crea un paso de deshacer | Store con historial por acción | Aceptado |

Revisados sin hallazgos de resultados incorrectos: consumo y PoE (propio + PoE entregado una sola vez, BTU/h solo con potencia propia), VA = W / FP, WiFi entre pisos (distancia 3D y atenuación de entrepiso, verificado con fórmula independiente), reglas 90 m / 100 m (marcadas «numeral pendiente de verificar»), IVA 19 % redondeado al peso.

## 2. Correcciones realizadas

1. Enlace interno de rack: recorre solo la diferencia de U reales (`yDeU`, fuente única). Antes 3,65 m, ahora 2 U = 0,0889 m. Los enlaces internos no admiten puntos intermedios.
2. Nuevo motor `cubicacion.ts`: cada línea declara categoría, tipo (calculado o estimado), criterio y estado del precio.
3. Presupuesto separado en equipos, materiales, herramientas y mano de obra; descuento comercial; contingencia 5 %; IVA 19 %.
4. Precios editables por ítem: proveedor, producto, precio unitario, neto o IVA incluido, fuente o URL, fecha, estado (referencial, verificado, cotizado). Persisten en el proyecto.
5. Matriz de riesgos P × I editable, medidas de seguridad, sección en el informe integral. Plan con etiquetado, metodología y justificación, duraciones editables y persistentes.
6. Autonomía UPS con eficiencia 0,9.

## 3. Fórmulas y criterios

- Cable por medio: base = Σ largo de ruta ortogonal (calculado); holgura = Σ reserva por enlace (estimado); merma = 10 % × (base + holgura) (estimado).
- Jacks = enlaces horizontales (1 por extremo de usuario); el extremo del rack termina en el patch panel.
- Faceplates: salida doble si dos equipos están a ≤ 1 m en el mismo piso; simples + 2 × dobles = enlaces.
- Patch cords: usuario = enlaces horizontales; rack = enlaces horizontales + enlaces internos de cobre.
- Canaleta: tramos horizontales de todos los cables unidos por eje y altura (un ducto compartido se cuenta una vez); bajantes: un ducto por posición (x, z).
- Organizadores horizontales: 1 por patch panel, switch, router o firewall, menos los organizadores ya instalados como equipo; vertical: 1 por rack.
- Mano de obra: tendido 0,3 HH por enlace + 1 HH cada 50 m; canaletas 0,15 HH/m; terminación 0,4 HH por enlace + 0,1 HH por faceplate; racks 4 HH por rack + 1 HH por equipo; etiquetado 0,1 HH por enlace; pruebas 0,25 HH por enlace; documentación 8 HH. Tarifa referencial 8.000 CLP/HH (supuesto).
- Contingencia = 5 % × (equipos + materiales + herramientas + mano de obra − descuento). IVA = round(neto × 0,19). Precio con IVA incluido: neto = bruto / 1,19.
- Autonomía = Wh × 0,8 × 0,9 × 60 / W. VA = W / 0,9.
- Riesgo = P × I (1 a 5): 1-4 bajo, 5-9 medio, 10-14 alto, 15-25 crítico.

## 4. Ejemplos numéricos antes y después

- Enlace SW U12 a SW U10 en el mismo rack: 3,65 m, ahora 0,0889 m.
- Demo, presupuesto: antes equipos + cable + 25 % de mano de obra, ahora: equipos $3.600.000, materiales $1.945.300, herramientas $145.000, mano de obra $604.000, contingencia $314.715, neto $6.609.015, IVA $1.255.713, total $7.864.728 (sin descuento).
- Instalar un switch con neto $1.900.000: equipos +$1.900.000, materiales +$14.500 (kit y organizador), mano de obra +$8.000 (1 HH), neto +$1.922.500 × 1,05 = $2.018.625, con IVA +$2.402.164. Antes: +$2.967.563 porque se agregaba 25 % de mano de obra sobre el precio del equipo.

## 5. Archivos modificados

engine: `alturas.ts`, `demo.ts`, `enlaces.ts`, `recorrido.ts`, `calc.ts`, `types.ts`, `plan.ts`, `cubicacion.ts` (nuevo), `riesgos.ts` (nuevo), `auditoria101.test.ts` (nuevo). store: `store.ts`. views: `Paginas.tsx`, `Extra2.tsx`, `Informes.tsx`.

## 6. Resultados

Tests: 339 aprobados (319 previos + 20 de regresión con valores calculados de forma independiente). TypeScript sin errores. Build correcto. Chrome: Presupuesto (41 filas, edición de precio con proveedor y estado cotizado, descuento 5 %, total recalculado), Plan (matriz de riesgos con nivel recalculado al cambiar P), Informes (sección Riesgos y seguridad disponible).

## 7. Matriz de cumplimiento (criterios por apartado del prompt)

| Crit. | Peso | Estado | Evidencia | Pendiente para el nivel máximo |
|-------|------|--------|-----------|-------------------------------|
| 2.1 Interpretación del plano | 5 % | Cumple parcial | Plano 2D con escala, simbología de racks, AP y equipos; salidas agrupadas en simples y dobles en la cubicación | Simbología gráfica distinta para salida doble en el plano; justificar por escrito la ubicación del rack; cargar el plano real del cliente |
| 2.2 Trazado y normativa | 15 % | Cumple | Estrella, rutas ortogonales, L-PERM y L-CANAL, trazabilidad por enlace, uplinks y enlaces internos diferenciados, H1 corregido | Tabla de registro de enlaces exportable (ID salida, destino, puerto, longitud); propuesta automática de rack adicional |
| 2.3 Cubicación | 15 % | Cumple | cubicacion.ts con criterio por línea, calculado o estimado, canalización compartida, tests | Precios reales; validar rendimientos de mano de obra con el docente |
| 2.4 Presupuesto | 10 % | Cumple con estructura, falta contenido | Separación materiales, herramientas y mano de obra, IVA 19 %, descuento, campos editables | Ingresar cotizaciones reales con fuente y fecha (intervención humana) |
| 2.5 Red inalámbrica | 10 % | Cumple | Modelo 3D con entrepisos, RSSI, 2,4 y 5 GHz, rotulado como estimación | Justificación escrita de cantidad y ubicación de AP en el informe; no es certificación RF |
| 2.6 Gantt y metodología | 10 % | Cumple | Fases completas incluido etiquetado, dependencias, hitos, ruta crítica, metodología, duraciones editables | Responsables reales (los entrega el equipo) |
| 2.7 Riesgos y seguridad | 5 % | Cumple | Matriz P × I, categorías, prevención, mitigación, responsable, en pantalla y en el PDF integral | Revisar los valores de P e I con criterio del equipo |
| 2.8 Auditoría complementaria | extra | Cumple | Energía, UPS, rack y direccionamiento con tests numéricos | Ninguno crítico |
| 2.9 GitHub, Cloudflare, evidencias | resto | No evaluado en esta etapa | Sin cambios de identidad, despliegue ni commits | README con integrantes, historial de aportes reales, despliegue en Cloudflare Pages (etapa final) |

## 8. Limitaciones y supuestos para la defensa

- Todos los precios y las tarifas de mano de obra son referenciales, no cotizaciones. Los rendimientos (HH por enlace, por metro) son supuestos editables.
- Salida doble: se infiere por proximidad (≤ 1 m), no es un objeto del modelo.
- Extremo de rack de los enlaces horizontales a 1,0 m de altura fija (convención); el efecto es de decenas de centímetros por enlace.
- Límites de 90 m y 100 m: criterio convencional, con numeral de la norma pendiente de verificar; no se declara certificación.
- WiFi y térmica son estimaciones, no estudio profesional. La simulación de conectividad es simplificada, no emula protocolos.
- Autonomía UPS: supuestos de 80 % utilizable y 90 % de eficiencia.

## 9. Pendientes que requieren intervención humana

Cotizaciones reales (proveedor, fuente, fecha), caso del docente (plano real y requerimientos), responsables reales del plan, historial de aportes por integrante, README con integrantes, despliegue en Cloudflare Pages.
