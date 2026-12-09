/** Estado NO reactivo del recorrido: cámara orbital guardada (se restaura al salir), pose del visitante (se conserva al inspeccionar un rack) y acciones que la interfaz invoca. */
export interface Cam { pos: number[]; tgt: number[] }
export interface PoseRec { x: number; z: number; yaw: number; pitch: number; piso: number }
export const camRec = { actual: null as Cam | null, restaurar: null as Cam | null, fp: null as PoseRec | null, ctl: {} as { reanudar?: () => void; restablecer?: () => void; soltar?: () => void; colocar?: (x: number, z: number, yaw: number, pitch?: number) => void } }
if (typeof location !== 'undefined' && location.search.includes('diag')) (window as any).__camRec = camRec // ?diag: expone la pose para pruebas
