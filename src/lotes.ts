import { useCallback, useEffect, useState } from 'react'
import { supabase, type Estado, type Lote } from './supabase'

// Productos pendientes (activos o rebajados) de una tienda, con acciones para cambiarlos.
export function useLotes(tiendaId: number) {
  const [lotes, setLotes] = useState<Lote[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')

  const recargar = useCallback(async () => {
    const { data, error } = await supabase
      .from('lotes')
      .select('id, tienda_id, ean, fecha_caducidad, cantidad, descuento, estado, creado_por_email, productos(nombre, marca, foto_url)')
      .eq('tienda_id', tiendaId)
      .in('estado', ['activo', 'rebajado'])
      .order('fecha_caducidad')
    if (error) setError(error.message)
    else setLotes((data ?? []) as unknown as Lote[])
    setCargando(false)
  }, [tiendaId])

  useEffect(() => {
    recargar()
  }, [recargar])

  const cambiarEstado = useCallback(async (lote: Lote, estado: Estado, descuento?: number | null) => {
    const cambios = estado === 'rebajado' ? { estado, descuento: descuento ?? null } : { estado }
    const { error } = await supabase.from('lotes').update(cambios).eq('id', lote.id)
    if (error) return setError(error.message)
    setLotes((ls) =>
      estado === 'rebajado'
        ? ls.map((l) => (l.id === lote.id ? { ...l, ...cambios } : l))
        : ls.filter((l) => l.id !== lote.id),
    )
  }, [])

  // Restar o sumar unidades. Si llega a 0 se da por vendido.
  const cambiarCantidad = useCallback(
    async (lote: Lote, delta: number) => {
      const cantidad = lote.cantidad + delta
      if (cantidad <= 0) return cambiarEstado(lote, 'vendido')
      const { error } = await supabase.from('lotes').update({ cantidad }).eq('id', lote.id)
      if (error) return setError(error.message)
      setLotes((ls) => ls.map((l) => (l.id === lote.id ? { ...l, cantidad } : l)))
    },
    [cambiarEstado],
  )

  return { lotes, cargando, error, recargar, cambiarEstado, cambiarCantidad }
}

export type AccionesLote = {
  onEstado: (l: Lote, e: Estado, descuento?: number | null) => void
  onCantidad: (l: Lote, delta: number) => void
  onRecargar: () => void
}
