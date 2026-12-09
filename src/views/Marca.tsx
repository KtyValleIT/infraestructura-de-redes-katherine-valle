/** Marca NEXORA: símbolo N construido con nodos y enlaces de red (original). `tono`: 'claro' sobre grafito, 'oscuro' sobre blanco. */
export function SimboloN({ size = 28, tono = 'claro' }: { size?: number; tono?: 'claro' | 'oscuro' }) {
  const c = tono === 'claro' ? '#FFFFFF' : '#292D32'
  return <svg width={size} height={size} viewBox="0 0 32 32" role="img" aria-label="NEXORA" style={{ flex: 'none' }}>
    <path d="M7 25V7l18 18V7" fill="none" stroke={c} strokeWidth={2.6} strokeLinejoin="miter" strokeLinecap="square" />
    <g fill={tono === 'claro' ? '#292D32' : '#FFFFFF'} stroke={c} strokeWidth={2}><circle cx={7} cy={25} r={2.6} /><circle cx={7} cy={7} r={2.6} /><circle cx={25} cy={25} r={2.6} /></g>
    <circle cx={25} cy={7} r={3.2} fill="#EA580C" stroke={tono === 'claro' ? '#292D32' : '#FFFFFF'} strokeWidth={1.2} />
  </svg>
}
/** Símbolo + logotipo tipográfico. `compacto` deja solo el símbolo. */
export function Marca({ tono = 'claro', compacto = false, size = 28, subtitulo = true }: { tono?: 'claro' | 'oscuro'; compacto?: boolean; size?: number; subtitulo?: boolean }) {
  const t = tono === 'claro' ? '#FFFFFF' : '#292D32'
  return <span className="logo" style={{ display: 'inline-flex', alignItems: 'center', gap: 9 }}><SimboloN size={size} tono={tono} />
    {!compacto && <span style={{ display: 'inline-flex', flexDirection: 'column', lineHeight: 1 }}><b style={{ fontFamily: 'var(--font-h)', fontWeight: 700, fontSize: size * 0.7, letterSpacing: '.24em', color: t }}>NEXORA</b>{subtitulo && <span className="marca-sub">NETWORK ARCHITECTURE STUDIO</span>}</span>}</span>
}
