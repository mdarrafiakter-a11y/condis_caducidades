import { lazy, Suspense, useCallback, useState } from 'react'
import { supabase, type Lote, type Producto } from './supabase'
import { Foto } from './FilaLote'
import { subirFoto } from './foto'
import { formatoFecha, hoy } from './fechas'
import { t } from './i18n'

const Escaner = lazy(() => import('./Escaner').then((m) => ({ default: m.Escaner })))

type Fase = 'camara' | 'manual' | 'buscando' | 'confirmar' | 'nuevo' | 'datos'

// Busca nombre y foto en Open Food Facts cuando el producto aún no está en nuestra base de datos.
async function buscarExterno(ean: string): Promise<Producto | null> {
  try {
    const r = await fetch(
      `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(ean)}.json?fields=product_name,product_name_es,brands,image_front_small_url,image_front_url`,
    )
    if (!r.ok) return null
    const p = (await r.json()).product
    const nombre = p?.product_name_es || p?.product_name
    if (!nombre) return null
    return {
      ean,
      nombre,
      marca: (p.brands ?? '').split(',')[0].trim() || null,
      foto_url: p.image_front_url || p.image_front_small_url || null,
    }
  } catch {
    return null
  }
}

export function Escanear({ tiendaId, onListo, onSalir }: { tiendaId: number; onListo: () => void; onSalir: () => void }) {
  const [fase, setFase] = useState<Fase>('camara')
  const [ean, setEan] = useState('')
  const [producto, setProducto] = useState<Producto | null>(null)
  const [guardarProducto, setGuardarProducto] = useState(false) // true si hay que crear/actualizar el producto
  const [existentes, setExistentes] = useState<Lote[]>([])
  const [nombreNuevo, setNombreNuevo] = useState('')
  const [fotoNueva, setFotoNueva] = useState<File | null>(null)
  const [precioNuevo, setPrecioNuevo] = useState('')
  const [fecha, setFecha] = useState('')
  const [cantidad, setCantidad] = useState(1)
  const [guardando, setGuardando] = useState(false)
  const [mensaje, setMensaje] = useState('')
  const [error, setError] = useState('')

  const buscar = useCallback(
    async (codigo: string) => {
      const c = codigo.trim()
      if (!c) return
      setEan(c)
      setError('')
      setFase('buscando')
      const [{ data: p }, { data: ls }] = await Promise.all([
        supabase.from('productos').select('ean, nombre, marca, foto_url, precio_coste').eq('ean', c).maybeSingle(),
        supabase
          .from('lotes')
          .select('id, tienda_id, ean, fecha_caducidad, cantidad, descuento, estado, productos(nombre, marca, foto_url)')
          .eq('ean', c)
          .eq('tienda_id', tiendaId)
          .in('estado', ['activo', 'rebajado'])
          .order('fecha_caducidad'),
      ])
      setExistentes((ls ?? []) as unknown as Lote[])
      if (p) {
        setProducto(p as Producto)
        setGuardarProducto(false)
        return setFase('datos')
      }
      const ext = await buscarExterno(c)
      if (ext) {
        setProducto(ext)
        setGuardarProducto(true)
        return setFase('confirmar')
      }
      setProducto(null)
      setNombreNuevo('')
      setPrecioNuevo('')
      setFotoNueva(null)
      setFase('nuevo')
    },
    [tiendaId],
  )

  const onCodigo = useCallback(
    (c: string) => {
      setMensaje('')
      buscar(c)
    },
    [buscar],
  )
  const cerrarCamara = useCallback(() => setFase('manual'), [])

  function otroProducto() {
    setEan('')
    setProducto(null)
    setExistentes([])
    setFecha('')
    setCantidad(1)
    setFase('camara')
  }

  function corregirProducto() {
    setNombreNuevo(producto?.nombre ?? '')
    setPrecioNuevo(producto?.precio_coste != null ? String(producto.precio_coste) : '')
    setFotoNueva(null)
    setFase('nuevo')
  }

  function confirmarNuevo(e: React.FormEvent) {
    e.preventDefault()
    if (!nombreNuevo.trim()) return
    setProducto({
      ean,
      nombre: nombreNuevo.trim(),
      marca: producto?.marca ?? null,
      foto_url: fotoNueva ? URL.createObjectURL(fotoNueva) : (producto?.foto_url ?? null),
      precio_coste: precioNuevo.trim() ? Number(precioNuevo.replace(',', '.')) || null : null,
    })
    setGuardarProducto(true)
    setFase('datos')
  }

  async function guardar(e: React.FormEvent) {
    e.preventDefault()
    if (!producto || !fecha) return
    setGuardando(true)
    setError('')
    try {
      if (guardarProducto) {
        const foto_url = fotoNueva ? await subirFoto(fotoNueva, ean) : producto.foto_url
        const { error } = await supabase
          .from('productos')
          .upsert({ ean, nombre: producto.nombre, marca: producto.marca, foto_url, precio_coste: producto.precio_coste ?? null })
        if (error) throw error
      }
      // Si ya hay unidades con la misma fecha en esta tienda, se suman en lugar de crear otra línea.
      const igual = existentes.find((l) => l.fecha_caducidad === fecha)
      const { error } = igual
        ? await supabase.from('lotes').update({ cantidad: igual.cantidad + cantidad }).eq('id', igual.id)
        : await supabase.from('lotes').insert({ tienda_id: tiendaId, ean, fecha_caducidad: fecha, cantidad })
      if (error) throw error
      setMensaje(t('guardadoProducto', { nombre: producto.nombre, n: cantidad, fecha: formatoFecha(fecha) }))
      setFotoNueva(null)
      onListo()
      otroProducto()
    } catch (err) {
      setError(t('errorGuardar', { error: err instanceof Error ? err.message : String(err) }))
    } finally {
      setGuardando(false)
    }
  }

  if (fase === 'camara')
    return (
      <Suspense fallback={<p>{t('abriendoCamara')}</p>}>
        <Escaner onCodigo={onCodigo} onCerrar={cerrarCamara} onSalir={onSalir} mensaje={mensaje} />
      </Suspense>
    )

  return (
    <div className="tarjeta">
      {mensaje && <p className="ok">{mensaje}</p>}
      {error && <p className="error">{error}</p>}

      {fase === 'manual' && (
        <form onSubmit={(e) => { e.preventDefault(); buscar(ean) }}>
          <label>
            {t('codigoBarras')}
            <input inputMode="numeric" autoFocus value={ean} onChange={(e) => setEan(e.target.value)} />
          </label>
          <button className="grande">{t('buscarBtn')}</button>
          <button type="button" className="secundario ancho" onClick={() => setFase('camara')}>{t('usarCamara')}</button>
        </form>
      )}

      {fase === 'buscando' && <p>{t('buscando')}</p>}

      {fase === 'confirmar' && producto && (
        <div className="ficha">
          <Foto url={producto.foto_url} nombre={producto.nombre} grande />
          <h2>{producto.nombre}</h2>
          {producto.marca && <p className="ayuda">{producto.marca}</p>}
          <p>{t('esEste')}</p>
          <button className="grande" onClick={() => setFase('datos')}>{t('siEsEste')}</button>
          <button className="secundario ancho" onClick={corregirProducto}>{t('noEsEste')}</button>
        </div>
      )}

      {fase === 'nuevo' && (
        <form onSubmit={confirmarNuevo}>
          <h2>{t('productoNuevo')}</h2>
          <p className="ayuda">
            {t('nuevoAyuda')}
          </p>
          <label className="boton-foto">
            {fotoNueva ? (
              <img className="foto grande-foto" src={URL.createObjectURL(fotoNueva)} alt="Foto nueva" />
            ) : (
              <span>{t('hacerFoto')}</span>
            )}
            <input
              type="file"
              accept="image/*"
              capture="environment"
              hidden
              onChange={(e) => setFotoNueva(e.target.files?.[0] ?? null)}
            />
          </label>
          <label>
            {t('nombreProducto')}
            <input value={nombreNuevo} onChange={(e) => setNombreNuevo(e.target.value)} placeholder={t('nombreEjemplo')} required />
          </label>
          <label>
            {t('precioCoste')}
            <input inputMode="decimal" placeholder={t('precioEjemplo')} value={precioNuevo} onChange={(e) => setPrecioNuevo(e.target.value)} />
          </label>
          <p className="ayuda">{t('precioAyuda')}</p>
          <p className="ayuda">{t('codigo', { ean })}</p>
          <button className="grande">{t('continuar')}</button>
          <button type="button" className="secundario ancho" onClick={otroProducto}>{t('cancelar')}</button>
        </form>
      )}

      {fase === 'datos' && producto && (
        <form onSubmit={guardar}>
          <div className="ficha">
            <Foto url={producto.foto_url} nombre={producto.nombre} grande />
            <h2>{producto.nombre}</h2>
            <button type="button" className="enlace" onClick={corregirProducto}>{t('corregir')}</button>
          </div>
          {existentes.length > 0 && (
            <div className="aviso">
              {t('yaHay')}
              {existentes.map((l) => (
                <div key={l.id}>{t('yaHayLinea', { n: l.cantidad, fecha: formatoFecha(l.fecha_caducidad) })}</div>
              ))}
            </div>
          )}
          <label>
            {t('fechaCaducidad')}
            <input type="date" value={fecha} min={hoy()} onChange={(e) => setFecha(e.target.value)} required />
          </label>
          <label>
            {t('unidades')}
            <div className="contador">
              <button type="button" onClick={() => setCantidad(Math.max(1, cantidad - 1))}>−</button>
              <input type="number" min={1} value={cantidad} onChange={(e) => setCantidad(Math.max(1, Number(e.target.value) || 1))} />
              <button type="button" onClick={() => setCantidad(cantidad + 1)}>+</button>
            </div>
          </label>
          <button className="grande" disabled={guardando}>{guardando ? t('guardando') : t('guardar')}</button>
          <button type="button" className="secundario ancho" onClick={otroProducto}>{t('cancelar')}</button>
        </form>
      )}
    </div>
  )
}
