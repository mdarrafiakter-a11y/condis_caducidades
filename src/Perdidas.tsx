import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from './supabase'
import { Foto } from './FilaLote'
import { MESES, hoy } from './fechas'
import { useApp } from './contexto'

type Tirado = {
  tienda_id: number
  ean: string
  cantidad: number
  productos: { nombre: string; foto_url: string | null; precio_coste: number | null } | null
}

const euros = (n: number) => n.toLocaleString('es-ES', { style: 'currency', currency: 'EUR' })

// Resumen mensual de lo que se ha tirado en cada tienda y cuánto dinero supone.
export function Perdidas() {
  const { tiendas } = useApp()
  const h = hoy()
  const [mes, setMes] = useState({ anio: Number(h.slice(0, 4)), mes: Number(h.slice(5, 7)) - 1 })
  const [datos, setDatos] = useState<Tirado[]>([])
  const [error, setError] = useState('')

  const cargar = useCallback(async () => {
    const desde = new Date(Date.UTC(mes.anio, mes.mes, 1)).toISOString()
    const hasta = new Date(Date.UTC(mes.anio, mes.mes + 1, 1)).toISOString()
    const { data, error } = await supabase
      .from('lotes')
      .select('tienda_id, ean, cantidad, productos(nombre, foto_url, precio_coste)')
      .eq('estado', 'retirado')
      .gte('retirado_en', desde)
      .lt('retirado_en', hasta)
    if (error) setError(error.message)
    setDatos((data ?? []) as unknown as Tirado[])
  }, [mes])

  useEffect(() => {
    cargar()
  }, [cargar])

  async function ponerPrecio(ean: string, valor: string) {
    const precio = Number(valor.replace(',', '.'))
    if (!valor.trim() || Number.isNaN(precio) || precio < 0) return
    const { error } = await supabase.from('productos').update({ precio_coste: precio }).eq('ean', ean)
    if (error) return setError(error.message)
    cargar()
  }

  const { porTienda, porProducto, total, sinPrecio } = useMemo(() => {
    const porTienda = new Map<number, { euros: number; unidades: number }>()
    const porProducto = new Map<string, { nombre: string; foto: string | null; unidades: number; euros: number; precio: number | null }>()
    let total = 0
    for (const d of datos) {
      const precio = d.productos?.precio_coste ?? null
      const valor = precio != null ? Number(precio) * d.cantidad : 0
      total += valor
      const t = porTienda.get(d.tienda_id) ?? { euros: 0, unidades: 0 }
      porTienda.set(d.tienda_id, { euros: t.euros + valor, unidades: t.unidades + d.cantidad })
      const p = porProducto.get(d.ean) ?? { nombre: d.productos?.nombre ?? d.ean, foto: d.productos?.foto_url ?? null, unidades: 0, euros: 0, precio }
      porProducto.set(d.ean, { ...p, unidades: p.unidades + d.cantidad, euros: p.euros + valor })
    }
    const lista = [...porProducto.entries()].sort((a, b) => b[1].euros - a[1].euros || b[1].unidades - a[1].unidades)
    return { porTienda, porProducto: lista, total, sinPrecio: lista.filter(([, p]) => p.precio == null) }
  }, [datos])

  function moverMes(delta: number) {
    const d = new Date(Date.UTC(mes.anio, mes.mes + delta, 1))
    setMes({ anio: d.getUTCFullYear(), mes: d.getUTCMonth() })
  }

  return (
    <div>
      <div className="cal-cabecera tarjeta">
        <button onClick={() => moverMes(-1)} aria-label="Mes anterior">‹</button>
        <strong>{MESES[mes.mes]} {mes.anio}</strong>
        <button onClick={() => moverMes(1)} aria-label="Mes siguiente">›</button>
      </div>
      {error && <p className="error">{error}</p>}

      <div className="tarjeta">
        <div className="total-perdido">{euros(total)}</div>
        <p className="ayuda centro-texto">perdidos en productos tirados este mes</p>
        {tiendas.map((t) => {
          const v = porTienda.get(t.id) ?? { euros: 0, unidades: 0 }
          return (
            <div key={t.id} className="fila-tienda">
              <span>{t.nombre}</span>
              <span className="ayuda">{v.unidades} ud</span>
              <b>{euros(v.euros)}</b>
            </div>
          )
        })}
      </div>

      {sinPrecio.length > 0 && (
        <section className="tarjeta">
          <h2>Falta el precio de coste</h2>
          <p className="ayuda">
            Estos productos se han tirado pero no tienen precio, así que no cuentan en el total. Escribe lo que os cuesta
            cada unidad.
          </p>
          {sinPrecio.map(([ean, p]) => (
            <div key={ean} className="fila-precio">
              <Foto url={p.foto} nombre={p.nombre} />
              <span>{p.nombre} <small className="ayuda">({p.unidades} ud)</small></span>
              <input inputMode="decimal" placeholder="€/ud" onBlur={(e) => ponerPrecio(ean, e.target.value)} />
            </div>
          ))}
        </section>
      )}

      <section>
        <h2>Productos más tirados</h2>
        {porProducto.length === 0 && <p className="ayuda">Este mes no se ha tirado nada. 👏</p>}
        {porProducto.slice(0, 20).map(([ean, p]) => (
          <div key={ean} className="lote">
            <Foto url={p.foto} nombre={p.nombre} />
            <div className="lote-info">
              <strong>{p.nombre}</strong>
              <div className="ayuda">
                {p.unidades} ud tiradas{p.precio != null ? ` · ${euros(p.euros)}` : ' · sin precio'}
              </div>
            </div>
          </div>
        ))}
        {porProducto.length > 0 && (
          <p className="ayuda">Si un producto sale aquí cada mes, conviene pedir menos cantidad.</p>
        )}
      </section>
    </div>
  )
}
