import { useEffect, useState } from 'react'
import { supabase, type Destinatario, type Perfil, type Tienda } from './supabase'

export function Ajustes({ tiendas, onTiendas }: { tiendas: Tienda[]; onTiendas: () => void }) {
  const [perfiles, setPerfiles] = useState<Perfil[]>([])
  const [destinatarios, setDestinatarios] = useState<Destinatario[]>([])
  const [error, setError] = useState('')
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

  async function renombrarTienda(id: number, nombre: string) {
    if (!nombre.trim()) return
    const { error } = await supabase.from('tiendas').update({ nombre: nombre.trim() }).eq('id', id)
    if (error) setError(error.message)
    else onTiendas()
  }

  async function cambiarPerfil(id: string, cambios: Partial<Perfil>) {
    const { error } = await supabase.from('perfiles').update(cambios).eq('id', id)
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

  return (
    <div>
      {error && <p className="error">{error}</p>}

      <section className="tarjeta">
        <h2>Tiendas</h2>
        {tiendas.map((t) => (
          <input key={t.id} defaultValue={t.nombre} onBlur={(e) => renombrarTienda(t.id, e.target.value)} />
        ))}
      </section>

      <section className="tarjeta">
        <h2>Avisos por WhatsApp</h2>
        <p className="ayuda">
          Cada mañana se envía a estos teléfonos la lista de productos que caducan en los próximos 3 días.
        </p>
        {destinatarios.map((d) => (
          <div key={d.id} className="lote">
            <div className="lote-info">
              <strong>{d.nombre}</strong>
              <div className="ayuda">
                +{d.telefono} · {d.tienda_id ? tiendas.find((t) => t.id === d.tienda_id)?.nombre : 'Todas las tiendas'}
              </div>
            </div>
            <div className="acciones">
              <button onClick={() => borrarDestinatario(d.id)}>Quitar</button>
            </div>
          </div>
        ))}
        <form onSubmit={anadirDestinatario}>
          <input
            placeholder="Nombre"
            value={nuevo.nombre}
            onChange={(e) => setNuevo({ ...nuevo, nombre: e.target.value })}
            required
          />
          <input
            placeholder="Teléfono (ej. 612345678)"
            inputMode="tel"
            value={nuevo.telefono}
            onChange={(e) => setNuevo({ ...nuevo, telefono: e.target.value })}
            required
          />
          <select value={nuevo.tienda_id} onChange={(e) => setNuevo({ ...nuevo, tienda_id: Number(e.target.value) })}>
            <option value={0}>Todas las tiendas</option>
            {tiendas.map((t) => (
              <option key={t.id} value={t.id}>{t.nombre}</option>
            ))}
          </select>
          <button className="grande">Añadir teléfono</button>
        </form>
      </section>

      <section className="tarjeta">
        <h2>Usuarios</h2>
        <p className="ayuda">Los usuarios se crean en Supabase (Authentication → Add user). Aquí eliges su tienda.</p>
        {perfiles.map((p) => (
          <div key={p.id} className="usuario">
            <strong>{p.email}</strong>
            <div className="fila">
              <select value={p.rol} onChange={(e) => cambiarPerfil(p.id, { rol: e.target.value as Perfil['rol'] })}>
                <option value="tienda">Tienda</option>
                <option value="dueno">Dueño (ve todo)</option>
              </select>
              <select
                value={p.tienda_id ?? 0}
                onChange={(e) => cambiarPerfil(p.id, { tienda_id: Number(e.target.value) || null })}
              >
                <option value={0}>Sin tienda</option>
                {tiendas.map((t) => (
                  <option key={t.id} value={t.id}>{t.nombre}</option>
                ))}
              </select>
            </div>
          </div>
        ))}
      </section>
    </div>
  )
}
