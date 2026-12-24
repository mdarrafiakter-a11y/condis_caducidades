import { useMemo, useState } from 'react'
import { useLotes } from './lotes'
import { Acciones, Autor, Etiquetas, Foto } from './FilaLote'
import { colorDias, diasHasta, formatoFecha, textoDias } from './fechas'
import type { Lote } from './supabase'
import { t } from './i18n'

// Todos los productos de la tienda, agrupados, con cada fecha y sus unidades.
export function Productos({ tiendaId }: { tiendaId: number }) {
  const { lotes, cargando, error, recargar, cambiarEstado, cambiarCantidad } = useLotes(tiendaId)
  const [texto, setTexto] = useState('')
  const [abierto, setAbierto] = useState<string | null>(null)

  const grupos = useMemo(() => {
    const m = new Map<string, Lote[]>()
    for (const l of lotes) m.set(l.ean, [...(m.get(l.ean) ?? []), l])
    const q = texto.trim().toLowerCase()
    return [...m.values()]
      .filter((ls) => !q || ls[0].productos?.nombre.toLowerCase().includes(q) || ls[0].ean.includes(q))
      .sort((a, b) => a[0].fecha_caducidad.localeCompare(b[0].fecha_caducidad))
  }, [lotes, texto])

  return (
    <div>
      <div className="filtros">
        <input placeholder={t('buscar')} value={texto} onChange={(e) => setTexto(e.target.value)} />
        <button className="secundario" onClick={recargar} aria-label={t('actualizar')}>↻</button>
      </div>
      {error && <p className="error">{error}</p>}
      {cargando && <p>{t('cargando')}</p>}
      {!cargando && grupos.length === 0 && <p className="ayuda">{t('sinProductos')}</p>}

      {grupos.map((ls) => {
        const p = ls[0]
        const nombre = p.productos?.nombre ?? p.ean
        const unidades = ls.reduce((s, l) => s + l.cantidad, 0)
        const dias = diasHasta(p.fecha_caducidad)
        const esAbierto = abierto === p.ean
        return (
          <div key={p.ean} className={`producto ${colorDias(dias)}`}>
            <button className="producto-cabecera" onClick={() => setAbierto(esAbierto ? null : p.ean)}>
              <Foto url={p.productos?.foto_url} nombre={nombre} />
              <div className="lote-info">
                <strong>{nombre}</strong>
                <div className="ayuda">
                  {unidades} {t('ud')} · {ls.length === 1 ? t('unaFecha') : t('nFechas', { n: ls.length })} · {t('proxima', { fecha: formatoFecha(p.fecha_caducidad) })}
                </div>
                <div className={`dias ${colorDias(dias)}`}>{textoDias(dias)}</div>
              </div>
              <span className="flecha">{esAbierto ? '▴' : '▾'}</span>
            </button>
            {esAbierto &&
              ls.map((l) => (
                <div key={l.id} className="sub-lote">
                  <div>
                    <b>{formatoFecha(l.fecha_caducidad)}</b>
                    <Etiquetas lote={l} />
                    <div className="ayuda">
                      {textoDias(diasHasta(l.fecha_caducidad))}
                      <Autor lote={l} />
                    </div>
                  </div>
                  <Acciones lote={l} onEstado={cambiarEstado} onCantidad={cambiarCantidad} onRecargar={recargar} />
                </div>
              ))}
          </div>
        )
      })}
    </div>
  )
}
