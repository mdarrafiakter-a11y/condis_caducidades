import { useState } from 'react'
import { supabase, type Lote } from './supabase'
import { useApp } from './contexto'
import type { AccionesLote } from './lotes'
import { colorDias, diasHasta, formatoFecha, textoDias } from './fechas'
import { convienePasar, descuentoSugerido, useAjustes } from './ajustes'
import { t } from './i18n'

export function Foto({ url, nombre, grande }: { url?: string | null; nombre: string; grande?: boolean }) {
  const clase = grande ? 'foto grande-foto' : 'foto'
  if (url) return <img className={clase} src={url} alt={nombre} loading="lazy" />
  return <div className={clase + ' sin-foto'}>{nombre.slice(0, 1).toUpperCase()}</div>
}

export function Etiquetas({ lote }: { lote: Lote }) {
  const ajustes = useAjustes()
  const dias = diasHasta(lote.fecha_caducidad)
  if (lote.estado === 'rebajado')
    return <span className="etiqueta">{t('rebajado')}{lote.descuento ? ` −${lote.descuento}%` : ''}</span>
  if (dias < 0) return <span className="etiqueta roja">{t('retirar')}</span>
  if (convienePasar(dias, lote.cantidad, ajustes)) return <span className="etiqueta pasar-et">{t('pasarOtra')}</span>
  const d = descuentoSugerido(dias, ajustes)
  return d ? <span className="etiqueta sugerida">{t('rebajar')} −{d}%</span> : null
}

// Botones de unidades, rebajar, retirado y vendido.
// Enviar unidades de este producto a otra tienda.
function Pasar({ lote, sugerida, onHecho }: { lote: Lote; sugerida?: number; onHecho: () => void }) {
  const { tiendas, tiendaId } = useApp()
  const otras = tiendas.filter((t) => t.id !== tiendaId)
  const [destino, setDestino] = useState(sugerida ?? otras[0]?.id ?? 0)
  const [cantidad, setCantidad] = useState(lote.cantidad)
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)

  async function enviar() {
    setEnviando(true)
    const { error } = await supabase.rpc('enviar_traspaso', { p_lote: lote.id, p_destino: destino, p_cantidad: cantidad })
    setEnviando(false)
    if (error) return setError(error.message)
    onHecho()
  }

  return (
    <div className="pasar">
      <b>{t('pasarOtra')}</b>
      <select value={destino} onChange={(e) => setDestino(Number(e.target.value))}>
        {otras.map((t) => <option key={t.id} value={t.id}>{t.nombre}</option>)}
      </select>
      <div className="contador">
        <button type="button" onClick={() => setCantidad(Math.max(1, cantidad - 1))}>−</button>
        <input type="number" value={cantidad} min={1} max={lote.cantidad}
          onChange={(e) => setCantidad(Math.min(lote.cantidad, Math.max(1, Number(e.target.value) || 1)))} />
        <button type="button" onClick={() => setCantidad(Math.min(lote.cantidad, cantidad + 1))}>+</button>
      </div>
      {error && <p className="error">{error}</p>}
      <button className="grande" disabled={enviando} onClick={enviar}>{t('enviarUd', { n: cantidad })}</button>
    </div>
  )
}

export function Acciones({
  lote,
  onEstado,
  onCantidad,
  onRecargar,
  tiendaSugerida,
}: { lote: Lote; tiendaSugerida?: number } & AccionesLote) {
  const ajustes = useAjustes()
  const [pasando, setPasando] = useState(false)
  const dias = diasHasta(lote.fecha_caducidad)
  const sugerido = descuentoSugerido(dias, ajustes)
  return (
    <div className="acciones">
      <span className="unidades">
        <button onClick={() => onCantidad(lote, -1)} aria-label={t('quitarUnidad')}>−</button>
        <b>{lote.cantidad} {t('ud')}</b>
        <button onClick={() => onCantidad(lote, 1)} aria-label={t('anadirUnidad')}>+</button>
      </span>
      {lote.estado !== 'rebajado' && dias >= 0 && (
        <button className={sugerido ? 'destacado' : ''} onClick={() => onEstado(lote, 'rebajado', sugerido)}>
          {t('rebajar')}{sugerido ? ` −${sugerido}%` : ''}
        </button>
      )}
      <button className={dias < 0 ? 'destacado rojo' : ''} onClick={() => onEstado(lote, 'retirado')}>{t('retirado')}</button>
      <button onClick={() => onEstado(lote, 'vendido')}>{t('vendido')}</button>
      {dias >= 0 && (
        <button className={convienePasar(dias, lote.cantidad, ajustes) ? 'destacado' : ''} onClick={() => setPasando(!pasando)}>
          {t('pasar')}
        </button>
      )}
      {pasando && <Pasar lote={lote} sugerida={tiendaSugerida} onHecho={() => { setPasando(false); onRecargar() }} />}
    </div>
  )
}

export function Autor({ lote }: { lote: Lote }) {
  if (!lote.creado_por_email) return null
  return <>{t('puestoPor', { quien: lote.creado_por_email.split('@')[0] })}</>
}

export function FilaLote({
  lote,
  conFecha = true,
  nota,
  ...acciones
}: { lote: Lote; conFecha?: boolean; nota?: string; tiendaSugerida?: number } & AccionesLote) {
  const dias = diasHasta(lote.fecha_caducidad)
  const nombre = lote.productos?.nombre ?? lote.ean
  return (
    <div className={`lote ${colorDias(dias)}`}>
      <Foto url={lote.productos?.foto_url} nombre={nombre} />
      <div className="lote-info">
        <strong>{nombre}</strong> <Etiquetas lote={lote} />
        <div className="ayuda">
          {conFecha && <>{formatoFecha(lote.fecha_caducidad)} · </>}
          {textoDias(dias)}
          <Autor lote={lote} />
        </div>
        {nota && <div className="nota">{nota}</div>}
        <Acciones lote={lote} {...acciones} />
      </div>
    </div>
  )
}
