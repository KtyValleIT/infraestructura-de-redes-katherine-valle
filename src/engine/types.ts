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
  ruta: [number, number, number][] // metros (x, y, z) recorrido físico (es lo que se dibuja y lo que se mide: una sola fuente)
  via?: [number, number][] // puntos intermedios (x, z) del tramo horizontal; la ruta es siempre ortogonal y pasa por ellos
  reservaM: number; patchM: number // reserva instalación y patch cords (extremos)
}
/** Geometría arquitectónica por piso (m). Los muros son siempre horizontales o verticales. */
export type MaterialMuro = 'tabique' | 'madera' | 'vidrio' | 'ladrillo' | 'hormigon'
export interface Muro { id: string; x1: number; z1: number; x2: number; z2: number; tipo: 'exterior' | 'interior' | 'vidrio'; material?: MaterialMuro; alto?: number; color?: string } // color = acabado visual (hex); independiente del material constructivo, que es lo único que usan los cálculos. material: si falta, se deduce del tipo
export interface Abertura { id: string; muroId: string; pos: number; ancho: number; tipo: 'puerta' | 'ventana' } // pos = distancia (m) desde el inicio del muro
export interface Ambiente { id: string; nombre: string; x: number; z: number; w: number; d: number; color: string; uso: 'general' | 'telecom' | 'recepcion' | 'reuniones' | 'ducto'; lx?: number; lz?: number }
/** Altura interior (suelo a cielo) y espesor de la separación vertical entre plantas (losa y cielo falso), en m. */
export interface PisoAltura { piso: number; alto: number; losa: number }
export interface PlantaPiso { piso: number; muros: Muro[]; aberturas: Abertura[]; ambientes: Ambiente[] }
/** Mobiliario REFERENCIAL (decorativo): no es inventario, no entra al presupuesto y no interviene en ningún cálculo técnico. Estado central compartido por 2D y 3D. */
export type TipoMueble = 'escritorio' | 'escritorioDoble' | 'escritorioEjecutivo' | 'estacionGrupo' | 'divisor' | 'cajonera' | 'archivadorAlto' | 'archivadorBajo' | 'estanteria' | 'biblioteca' | 'mostrador' | 'sofa' | 'sillon' | 'mesaCentro' | 'mesaReuniones' | 'silla' | 'sillaVisita' | 'pizarra' | 'pantalla' | 'mesaTecnica' | 'auxiliar' | 'plantaS' | 'plantaM' | 'plantaL' | 'papelero' | 'mesaDescanso'
export interface Mueble { id: string; tipo: TipoMueble; piso: number; x: number; z: number; rot: 0 | 90 | 180 | 270; w?: number; ambId?: string; auto?: boolean } // x,z = centro (m); rot: hacia dónde mira el frente (0 = +z); w: largo variable (mesas)
/** Metadatos editables de precio por ítem (modelo de equipo o material). Nunca se inventan: sin edición el ítem queda «referencial». */
export interface PrecioEd { proveedor?: string; producto?: string; unit?: number; incluyeIVA?: boolean; fuente?: string; fecha?: string; estado?: 'referencial' | 'verificado' | 'cotizado' }
export interface Riesgo { id: string; nombre: string; categoria: 'tecnico' | 'economico' | 'plazo' | 'seguridad'; p: number; i: number; prevencion: string; mitigacion: string; responsable: string }
export interface Proyecto {
  nombre: string; cliente: string; demo: boolean
  racks: Rack[]; dispositivos: Dispositivo[]; cables: Cable[]
  tarifaCLPkWh: number; presupuestoClienteCLP: number
  upsId?: string; upsDeviceId?: string
  crecimiento: number // 0.3 = 30%
  mobiliario?: Mueble[]; mobGen?: string[]; mobNivel?: 'minimalista' | 'profesional' | 'completa' // ambientes ya amueblados (no se vuelven a generar salvo orden explícita)
  pisos?: PisoAltura[] // alturas por piso; si falta: 2,7 m interiores + 0,3 m de losa (paso de 3 m)
  huella?: { w: number; d: number } // lienzo (m), igual para todos los pisos; si falta: 24 × 14 m
  plantas?: PlantaPiso[] // si falta, se usa la planta tipo estimada 24 × 14 m
  precios?: Record<string, PrecioEd>; descuentoPct?: number // precios editables por ítem y descuento comercial (sobre equipos y materiales)
  riesgos?: Riesgo[]; planDias?: Record<string, number> // matriz de riesgos y duraciones editadas del plan
  supuestos?: string[]; textoOriginal?: string; perfil?: string
  redes?: Red[]
  wifi?: ParamsWifiEdit // parámetros de propagación editados por el usuario (el resto usa los valores por defecto asumidos)
  infraV?: number // 1 = enlaces de infraestructura (uplinks) explícitos en `cables`; sin la marca se migran una sola vez al cargar
  requisitos?: Requisitos // lo que el cliente declaró y el generador dimensionó (para validar)
}
/** Red IPv4 de una VLAN (fuente de verdad del direccionamiento). Si el proyecto no la guarda se deriva de sus equipos. */
export interface Red { vlan: number; red: string; prefijo: number; gateway: string; nombre?: string }
/** Parámetros WiFi editables; todo es opcional para mantener compatibilidad con proyectos guardados. Valores por defecto en engine/wifi.ts (estimaciones). */
export type BandaWifi = '2.4' | '5'
export interface ParamsWifiEdit { txDbm?: Partial<Record<BandaWifi, number>>; exponente?: number; atenuacion?: Partial<Record<MaterialMuro, Partial<Record<BandaWifi, number>>>>; umbrales?: { fuerte?: number; aceptable?: number; debil?: number }; objetivoPct?: number; soporta5?: boolean; requiere?: Record<string, boolean>; entrepiso?: { material?: MaterialMuro; db?: { '2.4'?: number; '5'?: number } } }
export interface Requisitos { servidores?: number; puntosRed?: number; habitaciones?: number; vlans?: number; autonomiaMin?: number; firewall?: boolean; redundancia?: boolean }
export type Estado = 'cumple' | 'advertencia' | 'no_cumple' | 'pendiente' | 'na'
export type Tipo = 'normativo' | 'fabricante' | 'configuracion' | 'cliente' | 'diseno' | 'conectividad'
export interface Hallazgo {
  codigo: string; elemento: string; criterio: string; tipo: Tipo; estado: Estado
  calculado: number | null; limite: number | null; unidad: string
  explicacion: string; recomendacion: string; critico: boolean
}
