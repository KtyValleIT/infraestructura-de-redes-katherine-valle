import { useMemo } from 'react'
import { useStore } from '../store'
import { simular } from '../engine/simulacion'
export const useSim = () => { const p = useStore(s => s.p), f = useStore(s => s.fallas); return useMemo(() => simular(p, f), [p, f]) }
