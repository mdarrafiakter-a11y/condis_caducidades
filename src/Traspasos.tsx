import { useCallback, useEffect, useState } from 'react'
import { supabase, type Traspaso } from './supabase'
import { Foto } from './FilaLote'
import { formatoFecha } from './fechas'
import { nombreTienda, useApp } from './contexto'
import { t } from './i18n'

// Productos que otra tienda ha enviado a esta y que hay que confirmar al llegar.
export function PorRecibir({ tiendaId, onRecibido }: { tiendaId: number; onRecibido: () => void }) {
  const { tiendas } = useApp()
  const [lista, setLista] = useState<Traspaso[]>([])
  const [error, setError] = useState('')

  const cargar = useCallback(async () => {
    const { data, error } = await supabase
      .from('traspasos')
      .select('*, productos(nombre, foto_url)')
      .eq('tienda_destino', tiendaId)
      .eq('estado', 'enviado')
      .order('enviado_en')
    if (error) setError(error.message)
    setLista((data ?? []) as Traspaso[])
  }, [tiendaId])

  useEffect(() => {
    cargar()
  }, [cargar])

  async function recibir(tr: Traspaso) {
    const { error } = await supabase.rpc('recibir_traspaso', { p_traspaso: tr.id })
    if (error) return setError(error.message)
    cargar()
    onRecibido()
  }

  if (lista.length === 0) return null
  return (
    <section>
      <h2>{t('porRecibir')}</h2>
      {error && <p className="error">{error}</p>}
      {lista.map((tr) => {
        const nombre = tr.productos?.nombre ?? tr.ean
        return (
          <div key={tr.id} className="lote azul">
            <Foto url={tr.productos?.foto_url} nombre={nombre} />
            <div className="lote-info">
              <strong>{nombre}</strong>
              <div className="ayuda">
                {tr.cantidad} {t('ud')} · {t('caducaEl', { fecha: formatoFecha(tr.fecha_caducidad) })} · {t('desde', { tienda: nombreTienda(tiendas, tr.tienda_origen) })}
              </div>
              <div className="acciones">
                <button className="destacado" onClick={() => recibir(tr)}>{t('recibido')}</button>
              </div>
            </div>
          </div>
        )
      })}
    </section>
  )
}
