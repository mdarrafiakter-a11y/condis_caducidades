import { useCallback, useEffect, useState } from 'react'
import { supabase, type Revision as TRevision } from './supabase'
import { hoy } from './fechas'
import { localeActual, t } from './i18n'

// Revisión diaria: un empleado confirma que ha mirado en la estantería los productos de la lista.
export function Revision({ tiendaId, pendientes }: { tiendaId: number; pendientes: number }) {
  const [revision, setRevision] = useState<TRevision | null | undefined>(undefined)
  const [error, setError] = useState('')
  const fecha = hoy()

  const cargar = useCallback(async () => {
    const { data, error } = await supabase
      .from('revisiones')
      .select('*')
      .eq('tienda_id', tiendaId)
      .eq('fecha', fecha)
      .maybeSingle()
    if (error) setError(error.message)
    setRevision((data as TRevision) ?? null)
  }, [tiendaId, fecha])

  useEffect(() => {
    cargar()
  }, [cargar])

  async function marcar() {
    const { data: u } = await supabase.auth.getUser()
    const { error } = await supabase
      .from('revisiones')
      .insert({ tienda_id: tiendaId, fecha, usuario_email: u.user?.email, productos_revisados: pendientes })
    if (error && !error.message.includes('duplicate')) return setError(error.message)
    cargar()
  }

  if (revision === undefined) return null
  if (revision) {
    const hora = new Date(revision.hecha_en).toLocaleTimeString(localeActual(), { hour: '2-digit', minute: '2-digit' })
    const quien = revision.usuario_email?.split('@')[0] ?? t('alguien')
    return <div className="revision hecha">{t('revisionHechaPor', { quien, hora })}</div>
  }
  return (
    <div className="revision">
      <div>
        <b>{t('revisionHoy')}</b>
        <div className="ayuda">
          {pendientes > 0
            ? t('revisionMira', { n: pendientes })
            : t('revisionNada')}
        </div>
        {error && <p className="error">{error}</p>}
      </div>
      <button className="grande" onClick={marcar}>{t('revisionHecha')}</button>
    </div>
  )
}
