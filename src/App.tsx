import { useCallback, useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase, type Perfil, type Tienda } from './supabase'
import { Anadir } from './Anadir'
import { Lista } from './Lista'
import { Ajustes } from './Ajustes'

type Pestana = 'anadir' | 'lista' | 'ajustes'

function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [entrando, setEntrando] = useState(false)

  async function entrar(e: React.FormEvent) {
    e.preventDefault()
    setEntrando(true)
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    setEntrando(false)
    if (error) setError('Usuario o contraseña incorrectos')
  }

  return (
    <form className="tarjeta login" onSubmit={entrar}>
      <h1>Caducidades</h1>
      <input type="email" placeholder="Usuario (email)" value={email} onChange={(e) => setEmail(e.target.value)} required />
      <input type="password" placeholder="Contraseña" value={password} onChange={(e) => setPassword(e.target.value)} required />
      {error && <p className="error">{error}</p>}
      <button className="grande" disabled={entrando}>Entrar</button>
    </form>
  )
}

export default function App() {
  const [sesion, setSesion] = useState<Session | null | undefined>(undefined)
  const [perfil, setPerfil] = useState<Perfil | null>(null)
  const [tiendas, setTiendas] = useState<Tienda[]>([])
  const [pestana, setPestana] = useState<Pestana>('lista')

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSesion(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSesion(s))
    return () => data.subscription.unsubscribe()
  }, [])

  const cargarTiendas = useCallback(async () => {
    const { data } = await supabase.from('tiendas').select('id, nombre').order('id')
    setTiendas(data ?? [])
  }, [])

  useEffect(() => {
    if (!sesion) return setPerfil(null)
    supabase
      .from('perfiles')
      .select('*')
      .eq('id', sesion.user.id)
      .single()
      .then(({ data }) => setPerfil(data as Perfil))
    cargarTiendas()
  }, [sesion, cargarTiendas])

  if (sesion === undefined) return null
  if (!sesion) return <Login />
  if (!perfil) return <p className="centro">Cargando…</p>
  if (perfil.rol !== 'dueno' && !perfil.tienda_id)
    return (
      <div className="tarjeta centro">
        <p>Tu usuario todavía no tiene tienda asignada. Pide al encargado que te la asigne.</p>
        <button className="secundario" onClick={() => supabase.auth.signOut()}>Salir</button>
      </div>
    )

  const tituloTienda =
    perfil.rol === 'dueno' ? 'Todas las tiendas' : tiendas.find((t) => t.id === perfil.tienda_id)?.nombre

  return (
    <div className="app">
      <header>
        <div>
          <h1>Caducidades</h1>
          <span>{tituloTienda}</span>
        </div>
        <button className="secundario" onClick={() => supabase.auth.signOut()}>Salir</button>
      </header>
      <main>
        {pestana === 'anadir' && <Anadir perfil={perfil} tiendas={tiendas} />}
        {pestana === 'lista' && <Lista perfil={perfil} tiendas={tiendas} />}
        {pestana === 'ajustes' && perfil.rol === 'dueno' && <Ajustes tiendas={tiendas} onTiendas={cargarTiendas} />}
      </main>
      <nav>
        <button className={pestana === 'lista' ? 'activa' : ''} onClick={() => setPestana('lista')}>📋 Caducidades</button>
        <button className={pestana === 'anadir' ? 'activa' : ''} onClick={() => setPestana('anadir')}>➕ Añadir</button>
        {perfil.rol === 'dueno' && (
          <button className={pestana === 'ajustes' ? 'activa' : ''} onClick={() => setPestana('ajustes')}>⚙️ Ajustes</button>
        )}
      </nav>
    </div>
  )
}
