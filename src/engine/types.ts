export type Medio = 'cat5e' | 'cat6' | 'cat6a' | 'smf' | 'mmf' | 'power'
export type Origen = 'demo' | 'usuario' | 'estimado' | 'referencial'

export interface ModeloComercial {
  id: string; categoria: 'switch' | 'router' | 'ap' | 'ups' | 'pdu' | 'patch' | 'firewall' | 'organizador' | 'servidor' | 'bateria'
  fabricante: string; modelo: string
  u: number; pesoKg: number; profundidadMm: number
  puertos: number; velocidadMbps: number
  poeBudgetW: number; consumoW: number; // consumo propio, SIN PoE entregado
  capVA?: number; capW?: number; bateriaWh?: number // UPS / módulo de baterías (energía nominal)
  alcanceM?: number; usuarios?: number // AP
  sfp?: number // puertos de fibra (SFP) del switch / router
  precioCLPNeto: number; precioOrigen: Origen
  fuente: string; verificado: boolean
}
export interface Rack { id: string; piso: number; x: number; z: number; uTotal: number; maxKg: number; profundidadMm: number }
export interface Dispositivo {
  id: string; modeloId: string; piso: number; x: number; z: number
  rackId?: string; uPos?: number // U inferior ocupada (1 = abajo)
  cargaPoeW?: number // PD: demanda PoE de un dispositivo final
  ip?: string; prefijo?: number; vlan?: number; gateway?: string; etiqueta: string // gateway: solo si difiere del de la VLAN
}
export interface Cable {
  id: string; medio: Medio; origen: string; destino: string
  pOrigen?: number; pDestino?: number; ppId?: string; ppPuerto?: number // puertos individuales (RJ45 o SFP según medio) y puerto del patch panel; opcionales: proyectos antiguos se completan al cargar
  ruta: [number, number, number][] // metros (x, y, z) recorrido físico
  reservaM: number; patchM: number // reserva instalación y patch cords (extremos)
}
/** Geometría arquitectónica por piso (m). Los muros son siempre horizontales o verticales. */
export interface Muro { id: string; x1: number; z1: number; x2: number; z2: number; tipo: 'exterior' | 'interior' | 'vidrio' }
export interface Abertura { id: string; muroId: string; pos: number; ancho: number; tipo: 'puerta' | 'ventana' } // pos = distancia (m) desde el inicio del muro
export interface Ambiente { id: string; nombre: string; x: number; z: number; w: number; d: number; color: string; uso: 'general' | 'telecom' | 'recepcion' | 'reuniones' | 'ducto'; lx?: number; lz?: number }
export interface PlantaPiso { piso: number; muros: Muro[]; aberturas: Abertura[]; ambientes: Ambiente[] }
export interface Proyecto {
  nombre: string; cliente: string; demo: boolean
  racks: Rack[]; dispositivos: Dispositivo[]; cables: Cable[]
  tarifaCLPkWh: number; presupuestoClienteCLP: number
  upsId?: string; upsDeviceId?: string
  crecimiento: number // 0.3 = 30%
  huella?: { w: number; d: number } // lienzo (m), igual para todos los pisos; si falta: 24 × 14 m
  plantas?: PlantaPiso[] // si falta, se usa la planta tipo estimada 24 × 14 m
  supuestos?: string[]; textoOriginal?: string; perfil?: string
  redes?: Red[]
  infraV?: number // 1 = enlaces de infraestructura (uplinks) explícitos en `cables`; sin la marca se migran una sola vez al cargar
  requisitos?: Requisitos // lo que el cliente declaró y el generador dimensionó (para validar)
}
/** Red IPv4 de una VLAN (fuente de verdad del direccionamiento). Si el proyecto no la guarda se deriva de sus equipos. */
export interface Red { vlan: number; red: string; prefijo: number; gateway: string; nombre?: string }
export interface Requisitos { servidores?: number; puntosRed?: number; habitaciones?: number; vlans?: number; autonomiaMin?: number; firewall?: boolean; redundancia?: boolean }
export type Estado = 'cumple' | 'advertencia' | 'no_cumple' | 'pendiente' | 'na'
export type Tipo = 'normativo' | 'fabricante' | 'configuracion' | 'cliente' | 'diseno' | 'conectividad'
export interface Hallazgo {
  codigo: string; elemento: string; criterio: string; tipo: Tipo; estado: Estado
  calculado: number | null; limite: number | null; unidad: string
  explicacion: string; recomendacion: string; critico: boolean
}
