import { useEffect, useState } from 'react'
import { supabase, type Lote } from './supabase'
import { FilaLote } from './FilaLote'
import { convienePasar, useAjustes } from './ajustes'
import { diasHasta } from './fechas'
import { nombreTienda, useApp } from './contexto'
import type { AccionesLote } from './lotes'
import { t } from './i18n'

// Productos con muchas unidades que caducan en unos días: mejor pasarlos a otra tienda antes de tener que rebajarlos.
// Para cada uno propone la tienda que menos unidades tiene de ese producto.
export function SugerenciasTraspaso({ lotes, ...acciones }: { lotes: Lote[] } & AccionesLote) {
  const ajustes = useAjustes()
  const { tiendas, tiendaId } = useApp()
  const candidatos = lotes.filter((l) => convienePasar(diasHasta(l.fecha_caducidad), l.cantidad, ajustes))
  const eans = [...new Set(candidatos.map((l) => l.ean))].sort().join(',')
  const [enOtras, setEnOtras] = useState<{ tienda_id: number; ean: string; cantidad: number }[]>([])

  useEffect(() => {
    if (!eans) return
    supabase
      .from('lotes')
      .select('tienda_id, ean, cantidad')
      .in('ean', eans.split(','))
      .in('estado', ['activo', 'rebajado'])
      .then(({ data }) => setEnOtras((data ?? []).filter((l) => l.tienda_id !== tiendaId)))
  }, [eans, tiendaId])

  if (candidatos.length === 0) return null

  function mejorTienda(ean: string) {
    const otras = tiendas.filter((t) => t.id !== tiendaId)
    const unidades = (id: number) =>
      enOtras.filter((l) => l.tienda_id === id && l.ean === ean).reduce((s, l) => s + l.cantidad, 0)
    const mejor = otras.reduce((a, b) => (unidades(b.id) < unidades(a.id) ? b : a), otras[0])
    const u = unidades(mejor.id)
    return { id: mejor.id, nota: u ? t('notaTiene', { tienda: nombreTienda(tiendas, mejor.id), n: u }) : t('notaNoTiene', { tienda: nombreTienda(tiendas, mejor.id) }) }
  }

  return (
    <section>
      <h2 className="azul">{t('mejorPasar')}</h2>
      {candidatos.map((l) => {
        const m = mejorTienda(l.ean)
        return <FilaLote key={l.id} lote={l} nota={m.nota} tiendaSugerida={m.id} {...acciones} />
      })}
    </section>
  )
}
