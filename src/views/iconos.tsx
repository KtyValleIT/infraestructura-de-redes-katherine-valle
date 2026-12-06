import type { ReactNode } from 'react'

/** Símbolos propios de infraestructura de red (estilo esquemático inspirado en la iconografía de topologías;
 *  NO son los logotipos ni símbolos registrados de ningún fabricante). Caja de dibujo 24 × 24, centro (12,12). */
export type TipoIcono = 'router' | 'switch' | 'ap' | 'camara' | 'pc' | 'telefono' | 'impresora' | 'ups' | 'rack' | 'patch' | 'firewall'

const G = '#252923', T = '#C46B49', V = '#849580', B = '#FAF9F6'
const flecha = (x1: number, y1: number, x2: number, y2: number, c = B) => {
  const a = Math.atan2(y2 - y1, x2 - x1), l = 3.2
  const p = (d: number) => `${(x2 - l * Math.cos(a + d)).toFixed(2)},${(y2 - l * Math.sin(a + d)).toFixed(2)}`
  return <g key={`${x1}${y1}${x2}${y2}`}><line x1={x1} y1={y1} x2={x2} y2={y2} stroke={c} strokeWidth={1.7} strokeLinecap="round" /><polygon points={`${x2},${y2} ${p(0.5)} ${p(-0.5)}`} fill={c} /></g>
}

const DIBUJOS: Record<TipoIcono, ReactNode> = {
  // Router: disco con flechas cruzadas (encaminamiento)
  router: <>
    <circle cx={12} cy={12} r={10.5} fill={T} stroke={G} strokeWidth={1.4} />
    {flecha(12, 12, 12, 3.8)}{flecha(12, 12, 12, 20.2)}{flecha(12, 12, 3.8, 12)}{flecha(12, 12, 20.2, 12)}
  </>,
  // Switch: caja con flechas opuestas (conmutación)
  switch: <>
    <rect x={1.5} y={5.5} width={21} height={13} rx={2.5} fill={V} stroke={G} strokeWidth={1.4} />
    {flecha(5, 10, 19, 10)}{flecha(19, 14, 5, 14)}
  </>,
  firewall: <>
    <rect x={2} y={4} width={20} height={16} rx={2} fill="#B3321F" stroke={G} strokeWidth={1.4} />
    <path d="M2 9.3H22M2 14.6H22M9 4V9.3M15 9.3V14.6M9 14.6V20" stroke={B} strokeWidth={1.2} fill="none" />
  </>,
  // Access point: base + ondas
  ap: <>
    <circle cx={12} cy={12} r={10.5} fill={B} stroke={G} strokeWidth={1.4} />
    <circle cx={12} cy={16} r={1.7} fill={V} />
    <path d="M8.2 12.6a5.4 5.4 0 0 1 7.6 0M5.6 9.8a9 9 0 0 1 12.8 0" fill="none" stroke={V} strokeWidth={1.8} strokeLinecap="round" />
  </>,
  // Cámara IP tipo domo
  camara: <>
    <circle cx={12} cy={12} r={10.5} fill={B} stroke={G} strokeWidth={1.4} />
    <path d="M5 14a7 7 0 0 1 14 0z" fill={G} />
    <circle cx={12} cy={11.4} r={2.4} fill={B} stroke={T} strokeWidth={1.3} />
    <rect x={9} y={15.6} width={6} height={2.2} rx={1} fill={G} />
  </>,
  // PC: monitor + teclado
  pc: <>
    <rect x={3} y={3.5} width={18} height={12} rx={1.5} fill={G} />
    <rect x={4.8} y={5.2} width={14.4} height={8.6} rx={0.6} fill="#DCE5E1" />
    <rect x={10.2} y={15.5} width={3.6} height={2.6} fill={G} />
    <rect x={6} y={18.1} width={12} height={2.4} rx={1} fill="#A39E94" stroke={G} strokeWidth={0.8} />
  </>,
  // Teléfono IP de escritorio
  telefono: <>
    <rect x={3} y={8} width={18} height={12} rx={2.4} fill={B} stroke={G} strokeWidth={1.3} />
    <path d="M3.5 8.4C6 3.4 18 3.4 20.5 8.4" fill="none" stroke={G} strokeWidth={2.6} strokeLinecap="round" />
    {[0, 1, 2].map(i => [0, 1, 2].map(j => <circle key={`${i}${j}`} cx={9 + i * 3} cy={11.6 + j * 2.6} r={0.95} fill={G} />))}
    <rect x={16.2} y={11.2} width={3} height={3} rx={0.6} fill={T} />
  </>,
  impresora: <>
    <rect x={6} y={2.8} width={12} height={6} rx={0.6} fill={B} stroke={G} strokeWidth={1.2} />
    <rect x={2.5} y={8.4} width={19} height={9} rx={2} fill="#A39E94" stroke={G} strokeWidth={1.3} />
    <rect x={6} y={14} width={12} height={7} rx={0.6} fill={B} stroke={G} strokeWidth={1.2} />
    <circle cx={18.4} cy={11.4} r={1} fill={V} />
  </>,
  ups: <>
    <rect x={2} y={4} width={20} height={16} rx={2.4} fill="#3b3f38" stroke={G} strokeWidth={1.3} />
    <polygon points="13.4,6.4 7.6,13.2 11.4,13.2 10.4,17.8 16.4,10.8 12.4,10.8" fill="#D5BD91" />
  </>,
  patch: <>
    <rect x={1.5} y={7} width={21} height={10} rx={1.5} fill="#A39E94" stroke={G} strokeWidth={1.3} />
    {Array.from({ length: 6 }, (_, i) => <rect key={i} x={3.6 + i * 3.1} y={10} width={2.2} height={4} fill={G} />)}
  </>,
  // Rack: elevación frontal con ranuras y LED
  rack: <>
    <rect x={5} y={1.5} width={14} height={21} rx={1.4} fill="#3b3f38" stroke={G} strokeWidth={1.4} />
    {[0, 1, 2, 3].map(i => <rect key={i} x={6.8} y={3.6 + i * 4.4} width={10.4} height={3} rx={0.5} fill={i === 1 ? V : '#E6D7C8'} />)}
    <circle cx={8.2} cy={5.1} r={0.6} fill="#2ecc71" /><circle cx={8.2} cy={9.5} r={0.6} fill="#E0A800" />
  </>,
}

export function Icono({ tipo, x, y, size = 24, titulo }: { tipo: TipoIcono; x: number; y: number; size?: number; titulo?: string }) {
  const k = size / 24
  return <g transform={`translate(${x - size / 2},${y - size / 2}) scale(${k})`}>{titulo && <title>{titulo}</title>}{DIBUJOS[tipo]}</g>
}
export const ETIQUETA_ICONO: Record<TipoIcono, string> = { router: 'Router', switch: 'Switch', firewall: 'Firewall', ap: 'Access point', camara: 'Cámara IP', pc: 'Computador', telefono: 'Teléfono IP', impresora: 'Impresora', ups: 'UPS', rack: 'Rack', patch: 'Patch panel' }
