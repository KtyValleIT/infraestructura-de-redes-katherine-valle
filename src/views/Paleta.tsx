import { useEffect } from 'react'
import { useStore } from '../store'
import { TIPOS_FINAL, eliminable, type TipoFinal } from '../engine/edicion'

/** Paleta de edición compartida por el plano 2D y el 3D (mismo estado en el store). */
export default function PaletaEdicion({ pista = false }: { pista?: boolean }) {
  const { editar, setEditar, herramienta, setHerramienta, sel, p, quitar } = useStore()
  useEffect(() => { if (!editar) return
    const k = (e: KeyboardEvent) => { if ((e.key === 'Delete' || e.key === 'Backspace') && sel && eliminable(p, sel) && !/INPUT|SELECT|TEXTAREA/.test((e.target as Element).tagName)) quitar(sel); if (e.key === 'Escape') setHerramienta(null) }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [editar, sel, p, quitar, setHerramienta])
  return <>
    <button className={'btn' + (editar ? ' on' : '')} onClick={() => setEditar(!editar)} title="Agregar, mover y quitar equipos y racks">✎ Editar</button>
    {editar && <>
      {(Object.keys(TIPOS_FINAL) as TipoFinal[]).map(t => <button key={t} className={'btn' + (herramienta === t ? ' on' : '')} onClick={() => setHerramienta(herramienta === t ? null : t)} title={`Clic en el plano para colocar: ${TIPOS_FINAL[t].nombre}`}>+ {TIPOS_FINAL[t].nombre}</button>)}
      <button className={'btn' + (herramienta === 'rack' ? ' on' : '')} onClick={() => setHerramienta(herramienta === 'rack' ? null : 'rack')} title="Clic en el plano para colocar un rack vacío de 24 U">+ Rack</button>
      <button className="btn" disabled={!sel || !eliminable(p, sel)} onClick={() => sel && quitar(sel)} title="Elimina la selección (tecla Supr). Los equipos dentro de un rack y el último rack no se pueden eliminar aquí.">Eliminar{sel && eliminable(p, sel) ? ` ${sel}` : ''}</button>
      {pista && <span style={{ fontSize: 11, alignSelf: 'center', color: '#C46B49', fontWeight: 700 }}>{herramienta ? 'Clic en el piso para colocar · Esc cancela' : 'Arrastra equipos y racks para moverlos'}</span>}
    </>}
  </>
}
