import { useCallback, useEffect, useState } from 'react'
import { supabase, type Traspaso } from './supabase'
import { Foto } from './FilaLote'
import { formatoFecha } from './fechas'
import { nombreTienda, useApp } from './contexto'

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

  async function recibir(t: Traspaso) {
    const { error } = await supabase.rpc('recibir_traspaso', { p_traspaso: t.id })
    if (error) return setError(error.message)
    cargar()
    onRecibido()
  }

  if (lista.length === 0) return null
  return (
    <section>
      <h2>📦 Por recibir de otras tiendas</h2>
      {error && <p className="error">{error}</p>}
      {lista.map((t) => {
        const nombre = t.productos?.nombre ?? t.ean
        return (
          <div key={t.id} className="lote azul">
            <Foto url={t.productos?.foto_url} nombre={nombre} />
            <div className="lote-info">
              <strong>{nombre}</strong>
              <div className="ayuda">
                {t.cantidad} ud · caduca el {formatoFecha(t.fecha_caducidad)} · desde {nombreTienda(tiendas, t.tienda_origen)}
              </div>
              <div className="acciones">
                <button className="destacado" onClick={() => recibir(t)}>✓ Recibido</button>
              </div>
            </div>
          </div>
        )
      })}
    </section>
  )
}
