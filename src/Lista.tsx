import { useEffect, useState } from 'react'
import { supabase, type Estado, type Lote, type Perfil, type Tienda } from './supabase'
import { diasHasta, formatoFecha, textoDias } from './fechas'

const DIAS_AVISO = 3

const SECCIONES: { titulo: string; clase: string; cumple: (d: number) => boolean }[] = [
  { titulo: 'Caducados', clase: 'rojo', cumple: (d) => d < 0 },
  { titulo: 'Caducan hoy', clase: 'rojo', cumple: (d) => d === 0 },
  { titulo: `Próximos ${DIAS_AVISO} días`, clase: 'naranja', cumple: (d) => d > 0 && d <= DIAS_AVISO },
  { titulo: 'Más adelante', clase: 'verde', cumple: (d) => d > DIAS_AVISO },
]

export function Lista({ perfil, tiendas }: { perfil: Perfil; tiendas: Tienda[] }) {
  const [lotes, setLotes] = useState<Lote[]>([])
  const [cargando, setCargando] = useState(true)
  const [filtroTienda, setFiltroTienda] = useState<number | 0>(0)
  const [texto, setTexto] = useState('')
  const [error, setError] = useState('')

  async function cargar() {
    setCargando(true)
    const { data, error } = await supabase
      .from('lotes')
      .select('id, tienda_id, ean, fecha_caducidad, cantidad, estado, productos(nombre, marca)')
      .in('estado', ['activo', 'rebajado'])
      .order('fecha_caducidad')
    if (error) setError(error.message)
    else setLotes((data ?? []) as unknown as Lote[])
    setCargando(false)
  }

  useEffect(() => {
    cargar()
  }, [])

  async function cambiarEstado(lote: Lote, estado: Estado) {
    const { error } = await supabase.from('lotes').update({ estado }).eq('id', lote.id)
    if (error) return setError(error.message)
    setLotes((ls) =>
      estado === 'rebajado'
        ? ls.map((l) => (l.id === lote.id ? { ...l, estado } : l))
        : ls.filter((l) => l.id !== lote.id),
    )
  }

  const nombreTienda = (id: number) => tiendas.find((t) => t.id === id)?.nombre ?? ''
  const t = texto.trim().toLowerCase()
  const visibles = lotes.filter(
    (l) =>
      (!filtroTienda || l.tienda_id === filtroTienda) &&
      (!t || l.productos?.nombre.toLowerCase().includes(t) || l.ean.includes(t)),
  )
  const verTienda = perfil.rol === 'dueno' && !filtroTienda

  return (
    <div>
      <div className="filtros">
        {perfil.rol === 'dueno' && (
          <select value={filtroTienda} onChange={(e) => setFiltroTienda(Number(e.target.value))}>
            <option value={0}>Todas las tiendas</option>
            {tiendas.map((t) => (
              <option key={t.id} value={t.id}>{t.nombre}</option>
            ))}
          </select>
        )}
        <input placeholder="Buscar producto" value={texto} onChange={(e) => setTexto(e.target.value)} />
        <button className="secundario" onClick={cargar}>↻</button>
      </div>

      {error && <p className="error">{error}</p>}
      {cargando && <p>Cargando…</p>}
      {!cargando && visibles.length === 0 && <p className="ayuda">No hay productos registrados.</p>}

      {SECCIONES.map((s) => {
        const items = visibles.filter((l) => s.cumple(diasHasta(l.fecha_caducidad)))
        if (items.length === 0) return null
        return (
          <section key={s.titulo}>
            <h2 className={s.clase}>{s.titulo} ({items.length})</h2>
            {items.map((l) => (
              <div key={l.id} className={`lote ${s.clase}`}>
                <div className="lote-info">
                  <strong>{l.productos?.nombre ?? l.ean}</strong>
                  {l.estado === 'rebajado' && <span className="etiqueta">Rebajado</span>}
                  <div className="ayuda">
                    {l.cantidad} ud · {formatoFecha(l.fecha_caducidad)} · {textoDias(diasHasta(l.fecha_caducidad))}
                    {verTienda && <> · {nombreTienda(l.tienda_id)}</>}
                  </div>
                </div>
                <div className="acciones">
                  {l.estado !== 'rebajado' && (
                    <button onClick={() => cambiarEstado(l, 'rebajado')}>Rebajar</button>
                  )}
                  <button onClick={() => cambiarEstado(l, 'retirado')}>Retirado</button>
                  <button onClick={() => cambiarEstado(l, 'vendido')}>Vendido</button>
                </div>
              </div>
            ))}
          </section>
        )
      })}
    </div>
  )
}
