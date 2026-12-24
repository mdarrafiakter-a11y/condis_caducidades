import { useEffect, useState } from 'react'
import { supabase, type Ajustes as TAjustes, type Destinatario, type Perfil, type Rol } from './supabase'
import { useAjustes } from './ajustes'
import { useApp } from './contexto'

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
    setOk('✓ Guardado')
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
          <h2>Usuarios esperando aprobación</h2>
          {pendientes.map((p) => (
            <div key={p.id} className="fila-tienda">
              <span>{p.email}</span>
              <button className="destacado" onClick={() => cambiarRol(p.id, 'empleado')}>Aprobar</button>
            </div>
          ))}
        </section>
      )}

      <form className="tarjeta" onSubmit={guardarAjustes}>
        <h2>Avisos y rebajas</h2>
        <label>Avisar con cuántos días de antelación<input min={1} max={30} {...numero('dias_aviso')} /></label>
        <label>Rebaja sugerida cuando falten esos días (%)<input min={0} max={90} {...numero('descuento_pronto')} /></label>
        <label>Rebaja sugerida el último día (%)<input min={0} max={90} {...numero('descuento_ultimo_dia')} /></label>
        <label>Sugerir pasar a otra tienda cuando falten (días)<input min={1} max={60} {...numero('dias_traspaso')} /></label>
        <label>…y queden al menos (unidades)<input min={1} max={1000} {...numero('unidades_traspaso')} /></label>
        {ok && <p className="ok">{ok}</p>}
        <button className="grande">Guardar</button>
      </form>

      <section className="tarjeta">
        <h2>Avisos por WhatsApp</h2>
        <p className="ayuda">Cada mañana se envía a estos teléfonos la lista de productos que caducan pronto.</p>
        {destinatarios.map((d) => (
          <div key={d.id} className="fila-tienda">
            <span>
              <b>{d.nombre}</b>
              <div className="ayuda">
                +{d.telefono} · {d.tienda_id ? tiendas.find((t) => t.id === d.tienda_id)?.nombre : 'Todas las tiendas'}
              </div>
            </span>
            <button onClick={() => borrarDestinatario(d.id)}>Quitar</button>
          </div>
        ))}
        <form onSubmit={anadirDestinatario}>
          <input placeholder="Nombre" value={nuevo.nombre} onChange={(e) => setNuevo({ ...nuevo, nombre: e.target.value })} required />
          <input placeholder="Teléfono (ej. 612345678)" inputMode="tel" value={nuevo.telefono}
            onChange={(e) => setNuevo({ ...nuevo, telefono: e.target.value })} required />
          <select value={nuevo.tienda_id} onChange={(e) => setNuevo({ ...nuevo, tienda_id: Number(e.target.value) })}>
            <option value={0}>Todas las tiendas</option>
            {tiendas.map((t) => <option key={t.id} value={t.id}>{t.nombre}</option>)}
          </select>
          <button className="grande">Añadir teléfono</button>
        </form>
      </section>

      <section className="tarjeta">
        <h2>Usuarios</h2>
        {perfiles.map((p) => (
          <div key={p.id} className="fila-tienda">
            <span>{p.email}</span>
            <select value={p.rol} onChange={(e) => cambiarRol(p.id, e.target.value as Rol)}>
              <option value="pendiente">Sin acceso</option>
              <option value="empleado">Empleado</option>
              <option value="dueno">Dueño (ve todo)</option>
            </select>
          </div>
        ))}
      </section>

      <section className="tarjeta">
        <h2>Tiendas</h2>
        {tiendas.map((t) => (
          <input key={t.id} defaultValue={t.nombre} onBlur={(e) => renombrarTienda(t.id, e.target.value)} />
        ))}
      </section>
    </div>
  )
}
