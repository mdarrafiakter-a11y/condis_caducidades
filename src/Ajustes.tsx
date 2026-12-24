import { useEffect, useState } from 'react'
import { supabase, type Ajustes as TAjustes, type Destinatario, type Perfil, type Rol } from './supabase'
import { useAjustes } from './ajustes'
import { useApp } from './contexto'
import { t } from './i18n'

export function Ajustes({ onCambio }: { onCambio: () => void }) {
  const { tiendas } = useApp()
  const ajustes = useAjustes()
  const [valores, setValores] = useState<TAjustes>(ajustes)
  const [perfiles, setPerfiles] = useState<Perfil[]>([])
  const [destinatarios, setDestinatarios] = useState<Destinatario[]>([])
  const [error, setError] = useState('')
  const [ok, setOk] = useState('')
  const [nuevo, setNuevo] = useState({ nombre: '', telefono: '', tienda_id: 0 })

  async function cargar() {
    const [p, d] = await Promise.all([
      supabase.from('perfiles').select('*').order('email'),
      supabase.from('destinatarios').select('*').order('id'),
    ])
    setError(p.error?.message ?? d.error?.message ?? '')
    setPerfiles((p.data ?? []) as Perfil[])
    setDestinatarios((d.data ?? []) as Destinatario[])
  }

  useEffect(() => {
    cargar()
  }, [])

  async function guardarAjustes(e: React.FormEvent) {
    e.preventDefault()
    const { error } = await supabase.from('ajustes').update(valores).eq('id', 1)
    if (error) return setError(error.message)
    setOk(t('guardado'))
    onCambio()
  }

  async function renombrarTienda(id: number, nombre: string) {
    if (!nombre.trim()) return
    const { error } = await supabase.from('tiendas').update({ nombre: nombre.trim() }).eq('id', id)
    if (error) setError(error.message)
    else onCambio()
  }

  async function cambiarRol(id: string, rol: Rol) {
    const { error } = await supabase.from('perfiles').update({ rol }).eq('id', id)
    if (error) setError(error.message)
    else cargar()
  }

  async function anadirDestinatario(e: React.FormEvent) {
    e.preventDefault()
    const telefono = nuevo.telefono.replace(/\D/g, '')
    const { error } = await supabase.from('destinatarios').insert({
      nombre: nuevo.nombre.trim(),
      telefono: telefono.length === 9 ? '34' + telefono : telefono,
      tienda_id: nuevo.tienda_id || null,
    })
    if (error) return setError(error.message)
    setNuevo({ nombre: '', telefono: '', tienda_id: 0 })
    cargar()
  }

  async function borrarDestinatario(id: number) {
    const { error } = await supabase.from('destinatarios').delete().eq('id', id)
    if (error) setError(error.message)
    else cargar()
  }

  const numero = (k: keyof TAjustes) => ({
    type: 'number',
    value: valores[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setValores({ ...valores, [k]: Number(e.target.value) }),
  })

  const pendientes = perfiles.filter((p) => p.rol === 'pendiente')

  return (
    <div>
      {error && <p className="error">{error}</p>}

      {pendientes.length > 0 && (
        <section className="tarjeta aviso">
          <h2>{t('esperandoAprobacion')}</h2>
          {pendientes.map((p) => (
            <div key={p.id} className="fila-tienda">
              <span>{p.email}</span>
              <button className="destacado" onClick={() => cambiarRol(p.id, 'empleado')}>{t('aprobar')}</button>
            </div>
          ))}
        </section>
      )}

      <form className="tarjeta" onSubmit={guardarAjustes}>
        <h2>{t('avisosRebajas')}</h2>
        <label>{t('diasAviso')}<input min={1} max={30} {...numero('dias_aviso')} /></label>
        <label>{t('descPronto')}<input min={0} max={90} {...numero('descuento_pronto')} /></label>
        <label>{t('descUltimo')}<input min={0} max={90} {...numero('descuento_ultimo_dia')} /></label>
        <label>{t('diasTraspaso')}<input min={1} max={60} {...numero('dias_traspaso')} /></label>
        <label>{t('unidadesTraspaso')}<input min={1} max={1000} {...numero('unidades_traspaso')} /></label>
        {ok && <p className="ok">{ok}</p>}
        <button className="grande">{t('guardar')}</button>
      </form>

      <section className="tarjeta">
        <h2>{t('whatsapp')}</h2>
        <p className="ayuda">{t('whatsappAyuda')}</p>
        {destinatarios.map((d) => (
          <div key={d.id} className="fila-tienda">
            <span>
              <b>{d.nombre}</b>
              <div className="ayuda">
                +{d.telefono} · {d.tienda_id ? tiendas.find((ti) => ti.id === d.tienda_id)?.nombre : t('todasTiendas')}
              </div>
            </span>
            <button onClick={() => borrarDestinatario(d.id)}>{t('quitar')}</button>
          </div>
        ))}
        <form onSubmit={anadirDestinatario}>
          <input placeholder={t('nombre')} value={nuevo.nombre} onChange={(e) => setNuevo({ ...nuevo, nombre: e.target.value })} required />
          <input placeholder={t('telefono')} inputMode="tel" value={nuevo.telefono}
            onChange={(e) => setNuevo({ ...nuevo, telefono: e.target.value })} required />
          <select value={nuevo.tienda_id} onChange={(e) => setNuevo({ ...nuevo, tienda_id: Number(e.target.value) })}>
            <option value={0}>{t('todasTiendas')}</option>
            {tiendas.map((ti) => <option key={ti.id} value={ti.id}>{ti.nombre}</option>)}
          </select>
          <button className="grande">{t('anadirTelefono')}</button>
        </form>
      </section>

      <section className="tarjeta">
        <h2>{t('usuarios')}</h2>
        {perfiles.map((p) => (
          <div key={p.id} className="fila-tienda">
            <span>{p.email}</span>
            <select value={p.rol} onChange={(e) => cambiarRol(p.id, e.target.value as Rol)}>
              <option value="pendiente">{t('sinAcceso')}</option>
              <option value="empleado">{t('empleado')}</option>
              <option value="dueno">{t('dueno')}</option>
            </select>
          </div>
        ))}
      </section>

      <section className="tarjeta">
        <h2>{t('tiendas')}</h2>
        {tiendas.map((ti) => (
          <input key={ti.id} defaultValue={ti.nombre} onBlur={(e) => renombrarTienda(ti.id, e.target.value)} />
        ))}
      </section>
    </div>
  )
}
