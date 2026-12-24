import { useCallback, useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { AJUSTES_POR_DEFECTO, MODO_DEMO, supabase, type Ajustes as TAjustes, type Perfil, type Tienda } from './supabase'
import { AjustesContext } from './ajustes'
import { AppContext } from './contexto'
import { guardarTienda, tiendaGuardada } from './tienda'
import { activarNotificaciones, actualizarTiendaNotificaciones, notificacionesActivas, notificacionesDisponibles } from './notificaciones'
import { Inicio } from './Inicio'
import { Escanear } from './Escanear'
import { Productos } from './Productos'
import { Perdidas } from './Perdidas'
import { Ajustes } from './Ajustes'
import { idiomaActual, t } from './i18n'
import { SelectorIdioma } from './SelectorIdioma'

type Pestana = 'inicio' | 'escanear' | 'productos' | 'perdidas' | 'ajustes'

function Login() {
  const [email, setEmail] = useState(() => localStorage.getItem('ultimo_email') || '')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [entrando, setEntrando] = useState(false)

  async function entrar(e: React.FormEvent) {
    e.preventDefault()
    setEntrando(true)
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    setEntrando(false)
    if (error) setError(t('loginMal'))
    else localStorage.setItem('ultimo_email', email.trim())
  }

  return (
    <form className="tarjeta login" onSubmit={entrar}>
      <div className="logo">📅</div>
      <h1>{t('app')}</h1>
      <input type="email" name="email" autoComplete="username" placeholder={t('usuario')} value={email} onChange={(e) => setEmail(e.target.value)} required />
      <input type="password" name="password" autoComplete="current-password" placeholder={t('contrasena')} value={password} onChange={(e) => setPassword(e.target.value)} required />
      {error && <p className="error">{error}</p>}
      <button className="grande" disabled={entrando}>{t('entrar')}</button>
      <SelectorIdioma />
    </form>
  )
}

function ElegirTienda({ tiendas, onElegir }: { tiendas: Tienda[]; onElegir: (id: number) => void }) {
  return (
    <div className="elegir-tienda">
      <h1>{t('queTienda')}</h1>
      {tiendas.map((t) => (
        <button key={t.id} className="boton-tienda" onClick={() => onElegir(t.id)}>🏪 {t.nombre}</button>
      ))}
      <SelectorIdioma />
      <button className="secundario" onClick={() => supabase.auth.signOut()}>{t('salir')}</button>
    </div>
  )
}

export default function App() {
  const [sesion, setSesion] = useState<Session | null | undefined>(undefined)
  const [perfil, setPerfil] = useState<Perfil | null>(null)
  const [tiendas, setTiendas] = useState<Tienda[]>([])
  const [ajustes, setAjustes] = useState<TAjustes>(AJUSTES_POR_DEFECTO)
  const [tiendaId, setTiendaId] = useState<number | null>(tiendaGuardada())
  const [eligiendo, setEligiendo] = useState(false)
  const [pestana, setPestana] = useState<Pestana>('inicio')
  const [avisos, setAvisos] = useState(notificacionesActivas())
  const [version, setVersion] = useState(0) // fuerza recargar Inicio y Productos tras escanear

  const [idioma, setIdioma] = useState(idiomaActual())
  useEffect(() => {
    const cambiar = () => setIdioma(idiomaActual())
    window.addEventListener('idioma', cambiar)
    return () => window.removeEventListener('idioma', cambiar)
  }, [])

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSesion(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSesion(s))
    return () => data.subscription.unsubscribe()
  }, [])

  const cargarDatos = useCallback(async () => {
    const [t, a] = await Promise.all([
      supabase.from('tiendas').select('id, nombre').order('id'),
      supabase.from('ajustes').select('dias_aviso, descuento_pronto, descuento_ultimo_dia, dias_traspaso, unidades_traspaso').maybeSingle(),
    ])
    setTiendas(t.data ?? [])
    if (a.data) setAjustes(a.data as TAjustes)
  }, [])

  useEffect(() => {
    if (!sesion) return setPerfil(null)
    supabase.from('perfiles').select('*').eq('id', sesion.user.id).single()
      .then(({ data }) => setPerfil(data as Perfil))
    cargarDatos()
  }, [sesion, cargarDatos])

  function elegirTienda(id: number) {
    guardarTienda(id)
    setTiendaId(id)
    setEligiendo(false)
    setPestana('inicio')
    actualizarTiendaNotificaciones(id)
  }

  async function activarAvisos() {
    if (!tiendaId) return
    const error = await activarNotificaciones(tiendaId)
    if (error) alert(error)
    else setAvisos(true)
  }

  if (sesion === undefined) return null
  if (!sesion) return <Login />
  if (!perfil) return <p className="centro">{t('cargando')}</p>
  if (perfil.rol === 'pendiente')
    return (
      <div className="tarjeta centro">
        <p>{t('pendienteAprobar')}</p>
        <button className="secundario" onClick={() => supabase.auth.signOut()}>{t('salir')}</button>
      </div>
    )
  if (tiendas.length === 0) return <p className="centro">{t('cargando')}</p>
  const tienda = tiendas.find((t) => t.id === tiendaId)
  if (!tienda || eligiendo) return <ElegirTienda tiendas={tiendas} onElegir={elegirTienda} />

  const esDueno = perfil.rol === 'dueno'
  const ir = (p: Pestana) => () => setPestana(p)

  return (
    <AppContext.Provider value={{ tiendas, tiendaId: tienda.id, perfil }}>
      <AjustesContext.Provider value={ajustes}>
        <div className="app" key={idioma}>
          {MODO_DEMO && (
            <div className="banda-demo">
              {t('demo')}
            </div>
          )}
          <header>
            <button className="tienda-actual" onClick={() => setEligiendo(true)}>
              🏪 <b>{tienda.nombre}</b> <span>▾</span>
            </button>
            <div className="fila-botones">
              <SelectorIdioma compacto />
              {notificacionesDisponibles() && !avisos && (
                <button className="secundario" onClick={activarAvisos} title={t('activarAvisos')}>🔔</button>
              )}
              <button className="secundario" onClick={() => (MODO_DEMO || confirm(t('seguroSalir'))) && supabase.auth.signOut()}>{MODO_DEMO ? t('reiniciar') : t('salir')}</button>
            </div>
          </header>
          <main>
            {pestana === 'inicio' && <Inicio key={`${tienda.id}-${version}`} tiendaId={tienda.id} />}
            {pestana === 'escanear' && <Escanear tiendaId={tienda.id} onListo={() => setVersion((v) => v + 1)} onSalir={() => setPestana('inicio')} />}
            {pestana === 'productos' && <Productos key={`${tienda.id}-${version}`} tiendaId={tienda.id} />}
            {pestana === 'perdidas' && esDueno && <Perdidas />}
            {pestana === 'ajustes' && esDueno && <Ajustes onCambio={cargarDatos} />}
          </main>
          <nav>
            <button className={pestana === 'inicio' ? 'activa' : ''} onClick={ir('inicio')}><span>📅</span>{t('inicio')}</button>
            <button className={'escanear ' + (pestana === 'escanear' ? 'activa' : '')} onClick={ir('escanear')}>
              <span>📷</span>{t('escanear')}
            </button>
            <button className={pestana === 'productos' ? 'activa' : ''} onClick={ir('productos')}><span>📦</span>{t('productos')}</button>
            {esDueno && (
              <button className={pestana === 'perdidas' ? 'activa' : ''} onClick={ir('perdidas')}><span>💶</span>{t('perdidas')}</button>
            )}
            {esDueno && (
              <button className={pestana === 'ajustes' ? 'activa' : ''} onClick={ir('ajustes')}><span>⚙️</span>{t('ajustes')}</button>
            )}
          </nav>
        </div>
      </AjustesContext.Provider>
    </AppContext.Provider>
  )
}
