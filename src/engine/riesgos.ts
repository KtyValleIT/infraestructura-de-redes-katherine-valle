import type { Proyecto, Riesgo } from './types'
export const nivelRiesgo = (r: Pick<Riesgo, 'p' | 'i'>) => r.p * r.i
/** Clasificación P × I (escala 1-5 cada una): 1-4 bajo, 5-9 medio, 10-14 alto, 15-25 crítico. Escala cualitativa del simulador, no una norma. */
export const etiquetaRiesgo = (n: number) => (n >= 15 ? 'crítico' : n >= 10 ? 'alto' : n >= 5 ? 'medio' : 'bajo')
export const CAT_RIESGO: Record<Riesgo['categoria'], string> = { tecnico: 'Técnico', economico: 'Económico', plazo: 'Plazo', seguridad: 'Seguridad' }
const R = (id: string, nombre: string, categoria: Riesgo['categoria'], p: number, i: number, prevencion: string, mitigacion: string, responsable: string): Riesgo => ({ id, nombre, categoria, p, i, prevencion, mitigacion, responsable })
/** Matriz inicial (editable). Responsables = ROLES, no personas reales. */
export const riesgosBase = (p: Proyecto): Riesgo[] => [
  R('R1', 'Retraso en la entrega de equipos y materiales', 'plazo', 3, 4, 'Cotizar con anticipación y pedir plazos por escrito; ordenar primero los equipos de mayor plazo.', 'Reprogramar tendido; usar equipo equivalente homologado.', 'Compras'),
  R('R2', 'Error de cubicación (faltante o exceso de cable y materiales)', 'economico', 3, 3, 'Verificar longitudes in situ contra el modelo; mantener merma del 10 %.', 'Compra complementaria acotada; control de bodega.', 'Ingeniero de proyecto'),
  R('R3', `Enlaces excesivos sobre 90 m / 100 m (${p.cables.filter(c => c.medio.startsWith('cat') && c.ruta.length > 4).length} enlaces de cobre modelados)`, 'tecnico', 2, 5, 'Revisar auditoría de longitudes antes de aprobar el diseño.', 'Reubicar el rack, agregar un rack/IDF adicional o usar fibra.', 'Ingeniero de proyecto'),
  R('R4', 'Incompatibilidad de equipos, medios o interfaces', 'tecnico', 2, 4, 'Validar puertos, SFP, PoE y VLAN con el validador del proyecto.', 'Sustituir el equipo por un modelo compatible.', 'Ingeniero de redes'),
  R('R5', 'Daños en cables o equipos durante la instalación', 'tecnico', 3, 3, 'Respetar radio mínimo de curvatura y no tensar; transportar equipos embalados.', 'Reemplazar el tramo dañado y recertificarlo.', 'Cuadrilla de instalación'),
  R('R6', 'Trabajos en altura (bandejas, cielo falso, AP)', 'seguridad', 3, 5, 'Escalas o andamios certificados, arnés y segundo trabajador; no trabajar solo.', 'Detener la tarea y revisar el procedimiento tras cualquier incidente.', 'Prevencionista de riesgos'),
  R('R7', 'Riesgo eléctrico (tableros, UPS, PDU)', 'seguridad', 2, 5, 'Bloqueo y etiquetado (LOTO), herramientas aisladas y personal autorizado.', 'Corte de energía inmediato y atención de emergencia.', 'Prevencionista de riesgos'),
  R('R8', 'Tropiezos y caídas por cables y materiales en pasillos', 'seguridad', 3, 2, 'Señalizar y mantener orden en la zona de trabajo.', 'Retirar el obstáculo y reponer la señalización.', 'Cuadrilla de instalación'),
  R('R9', 'Precios desactualizados o no verificados', 'economico', 4, 3, 'Reemplazar los precios referenciales por cotizaciones con fecha y fuente.', 'Reservar la contingencia del 5 % y actualizar el presupuesto.', 'Compras')]
export const riesgosDe = (p: Proyecto): Riesgo[] => p.riesgos ?? riesgosBase(p)
/** Medidas de seguridad laboral aplicables a la instalación (listado de buenas prácticas; no sustituye el reglamento de la empresa ni la normativa vigente). */
export const MEDIDAS_SEGURIDAD = ['EPP básico: casco, guantes, lentes y calzado de seguridad', 'Trabajo en altura con arnés, línea de vida y escalera certificada; nunca en solitario', 'Bloqueo y etiquetado de energía antes de intervenir tableros, UPS o PDU', 'Orden y señalización de la zona de trabajo para evitar tropiezos', 'Levantamiento de carga entre dos personas para racks, UPS y baterías', 'Charla de seguridad de 5 minutos al inicio de cada jornada']
