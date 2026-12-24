import { useMemo, useState } from 'react'
import { useLotes } from './lotes'
import { FilaLote } from './FilaLote'
import { colorDias, diasHasta, diasSemana, formatoFecha, hoy, nombreMes } from './fechas'
import type { Lote } from './supabase'
import { useAjustes } from './ajustes'
import { Revision } from './Revision'
import { PorRecibir } from './Traspasos'
import { SugerenciasTraspaso } from './Sugerencias'
import { t } from './i18n'


function diasDelMes(anio: number, mes: number): (string | null)[] {
  const primero = new Date(Date.UTC(anio, mes, 1))
  const huecos = (primero.getUTCDay() + 6) % 7 // lunes = 0
  const total = new Date(Date.UTC(anio, mes + 1, 0)).getUTCDate()
  const celdas: (string | null)[] = Array(huecos).fill(null)
  for (let d = 1; d <= total; d++) celdas.push(new Date(Date.UTC(anio, mes, d)).toISOString().slice(0, 10))
  return celdas
}

export function Inicio({ tiendaId }: { tiendaId: number }) {
  const { lotes, cargando, error, recargar, cambiarEstado, cambiarCantidad } = useLotes(tiendaId)
  const { dias_aviso } = useAjustes()
  const hoyStr = hoy()
  const [mes, setMes] = useState(() => ({ anio: Number(hoyStr.slice(0, 4)), mes: Number(hoyStr.slice(5, 7)) - 1 }))
  const [dia, setDia] = useState(hoyStr)

  const porDia = useMemo(() => {
    const m = new Map<string, Lote[]>()
    for (const l of lotes) m.set(l.fecha_caducidad, [...(m.get(l.fecha_caducidad) ?? []), l])
    return m
  }, [lotes])

  const caducados = lotes.filter((l) => diasHasta(l.fecha_caducidad) < 0)
  const deHoy = porDia.get(hoyStr) ?? []
  const proximos = lotes.filter((l) => {
    const d = diasHasta(l.fecha_caducidad)
    return d > 0 && d <= dias_aviso
  })
  const delDia = porDia.get(dia) ?? []

  function moverMes(delta: number) {
    const d = new Date(Date.UTC(mes.anio, mes.mes + delta, 1))
    setMes({ anio: d.getUTCFullYear(), mes: d.getUTCMonth() })
  }

  const acciones = { onEstado: cambiarEstado, onCantidad: cambiarCantidad, onRecargar: recargar }

  return (
    <div>
      {error && <p className="error">{error}</p>}

      <div className="resumen">
        <div className="caja rojo"><b>{caducados.length}</b>{t('caducados')}</div>
        <div className="caja rojo"><b>{deHoy.length}</b>{t('caducanHoyMin')}</div>
        <div className="caja naranja"><b>{proximos.length}</b>{t('enDias', { n: dias_aviso })}</div>
      </div>

      <PorRecibir tiendaId={tiendaId} onRecibido={recargar} />

      <Revision tiendaId={tiendaId} pendientes={caducados.length + deHoy.length + proximos.length} />

      {caducados.length > 0 && (
        <section>
          <h2 className="rojo">{t('caducadosRetirar')}</h2>
          {caducados.map((l) => <FilaLote key={l.id} lote={l} {...acciones} />)}
        </section>
      )}

      <SugerenciasTraspaso lotes={lotes} {...acciones} />

      <section className="tarjeta calendario">
        <div className="cal-cabecera">
          <button onClick={() => moverMes(-1)} aria-label={t('mesAnterior')}>‹</button>
          <strong>{nombreMes(mes.mes)} {mes.anio}</strong>
          <button onClick={() => moverMes(1)} aria-label={t('mesSiguiente')}>›</button>
        </div>
        <div className="cal-grid">
          {diasSemana().map((d, i) => <div key={i} className="cal-semana">{d}</div>)}
          {diasDelMes(mes.anio, mes.mes).map((f, i) => {
            if (!f) return <div key={'h' + i} />
            const n = porDia.get(f)?.length ?? 0
            const clases = ['cal-dia']
            if (f === hoyStr) clases.push('hoy')
            if (f === dia) clases.push('elegido')
            if (n) clases.push('con-' + colorDias(diasHasta(f)))
            return (
              <button key={f} className={clases.join(' ')} onClick={() => setDia(f)}>
                <span>{Number(f.slice(8))}</span>
                {n > 0 && <small>{n}</small>}
              </button>
            )
          })}
        </div>
      </section>

      <section>
        <h2>{dia === hoyStr ? t('caducanHoy') : t('caducanEl', { fecha: formatoFecha(dia) })}</h2>
        {cargando && <p>{t('cargando')}</p>}
        {!cargando && delDia.length === 0 && <p className="ayuda">{t('ningunoDia')}</p>}
        {delDia.map((l) => <FilaLote key={l.id} lote={l} conFecha={false} {...acciones} />)}
      </section>

      {dia === hoyStr && proximos.length > 0 && (
        <section>
          <h2 className="naranja">{t('proximosDias', { n: dias_aviso })}</h2>
          {proximos.map((l) => <FilaLote key={l.id} lote={l} {...acciones} />)}
        </section>
      )}
    </div>
  )
}
