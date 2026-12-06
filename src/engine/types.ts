export type Medio = 'cat5e' | 'cat6' | 'cat6a' | 'smf' | 'mmf' | 'power'
export type Origen = 'demo' | 'usuario' | 'estimado' | 'referencial'

export interface ModeloComercial {
  id: string; categoria: 'switch' | 'router' | 'ap' | 'ups' | 'pdu' | 'patch' | 'firewall' | 'organizador'
  fabricante: string; modelo: string
  u: number; pesoKg: number; profundidadMm: number
  puertos: number; velocidadMbps: number
  poeBudgetW: number; consumoW: number; // consumo propio, SIN PoE entregado
  capVA?: number; capW?: number; // UPS
  alcanceM?: number; usuarios?: number // AP
  precioCLPNeto: number; precioOrigen: Origen
  fuente: string; verificado: boolean
}
export interface Rack { id: string; piso: number; x: number; z: number; uTotal: number; maxKg: number; profundidadMm: number }
export interface Dispositivo {
  id: string; modeloId: string; piso: number; x: number; z: number
  rackId?: string; uPos?: number // U inferior ocupada (1 = abajo)
  cargaPoeW?: number // PD: demanda PoE de un dispositivo final
  ip?: string; prefijo?: number; vlan?: number; etiqueta: string
}
export interface Cable {
  id: string; medio: Medio; origen: string; destino: string
  ruta: [number, number, number][] // metros (x, y, z) recorrido físico
  reservaM: number; patchM: number // reserva instalación y patch cords (extremos)
}
export interface Proyecto {
  nombre: string; cliente: string; demo: boolean
  racks: Rack[]; dispositivos: Dispositivo[]; cables: Cable[]
  tarifaCLPkWh: number; presupuestoClienteCLP: number
  upsId?: string; upsDeviceId?: string
  crecimiento: number // 0.3 = 30%
  supuestos?: string[]; textoOriginal?: string; perfil?: string
}
export type Estado = 'cumple' | 'advertencia' | 'no_cumple' | 'pendiente' | 'na'
export type Tipo = 'normativo' | 'fabricante' | 'configuracion' | 'cliente' | 'diseno'
export interface Hallazgo {
  codigo: string; elemento: string; criterio: string; tipo: Tipo; estado: Estado
  calculado: number | null; limite: number | null; unidad: string
  explicacion: string; recomendacion: string; critico: boolean
}
