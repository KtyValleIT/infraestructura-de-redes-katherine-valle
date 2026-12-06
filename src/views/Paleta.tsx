import { useEffect } from 'react'
import { useStore } from '../store'
import { TIPOS_FINAL, eliminable, type TipoFinal } from '../engine/edicion'
import type { Herramienta } from '../store'

const ARQ: [Exclude<Herramienta, TipoFinal | 'rack' | null>, string, string][] = [['muro', '+ Muro', 'Dos clics: inicio y fin (se fuerza horizontal o vertical, a 0,5 m)'], ['puerta', '+ Puerta', 'Clic sobre un muro'], ['ventana', '+ Ventana', 'Clic sobre un muro'], ['ambiente', '+ Ambiente', 'Dos clics: esquinas opuestas']]
export const NOMBRE_HERR = (h: NonNullable<Herramienta>) => (h === 'rack' ? 'Rack (vacío, 24 U)' : h in TIPOS_FINAL ? TIPOS_FINAL[h as TipoFinal].nombre : ARQ.find(a => a[0] === h)![1].slice(2))
export const PASOS_2 = (h: Herramienta) => h === 'muro' || h === 'ambiente'

/** Paleta de edición compartida por el plano 2D y el 3D (mismo estado en el store). */
export default function PaletaEdicion({ pista = false, arquitectura = false }: { pista?: boolean; arquitectura?: boolean }) {
  const { editar, setEditar, herramienta, setHerramienta, sel, p, quitar } = useStore()
  useEffect(() => { if (!editar) return
    const k = (e: KeyboardEvent) => { if ((e.key === 'Delete' || e.key === 'Backspace') && sel && eliminable(p, sel) && !/INPUT|SELECT|TEXTAREA/.test((e.target as Element).tagName)) quitar(sel); if (e.key === 'Escape') setHerramienta(null) }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [editar, sel, p, quitar, setHerramienta])
  return <>
    <button className={'btn' + (editar ? ' on' : '')} onClick={() => setEditar(!editar)} title="Agregar, mover y quitar equipos y racks">✎ Editar</button>
    {editar && <>
      {(Object.keys(TIPOS_FINAL) as TipoFinal[]).map(t => <button key={t} className={'btn' + (herramienta === t ? ' on' : '')} onClick={() => setHerramienta(herramienta === t ? null : t)} title={`Clic en el plano para colocar: ${TIPOS_FINAL[t].nombre}`}>+ {TIPOS_FINAL[t].nombre}</button>)}
      <button className={'btn' + (herramienta === 'rack' ? ' on' : '')} onClick={() => setHerramienta(herramienta === 'rack' ? null : 'rack')} title="Clic en el plano para colocar un rack vacío de 24 U">+ Rack</button>
      {arquitectura && ARQ.map(([h, t, tip]) => <button key={h} className={'btn' + (herramienta === h ? ' on' : '')} onClick={() => setHerramienta(herramienta === h ? null : h)} title={tip}>{t}</button>)}
      <button className="btn" disabled={!sel || !eliminable(p, sel)} onClick={() => sel && quitar(sel)} title="Elimina la selección (tecla Supr). Los equipos dentro de un rack y el último rack no se pueden eliminar aquí.">Eliminar{sel && eliminable(p, sel) ? ` ${sel}` : ''}</button>
      {pista && <span style={{ fontSize: 11, alignSelf: 'center', color: '#C46B49', fontWeight: 700 }}>{herramienta ? 'Clic en el piso para colocar · Esc cancela' : 'Arrastra equipos y racks para moverlos'}</span>}
    </>}
  </>
}
