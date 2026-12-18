import { useCallback, useState } from 'react'
import { supabase, type Perfil, type Tienda } from './supabase'
import { lazy, Suspense } from 'react'
const Escaner = lazy(() => import('./Escaner').then((m) => ({ default: m.Escaner })))
import { hoy, formatoFecha } from './fechas'

// Busca el nombre en Open Food Facts cuando el producto aún no está en nuestra base de datos.
async function buscarNombreExterno(ean: string): Promise<{ nombre: string; marca: string } | null> {
  try {
    const r = await fetch(
      `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(ean)}.json?fields=product_name,product_name_es,brands`,
    )
    if (!r.ok) return null
    const j = await r.json()
    const p = j.product
    const nombre = p?.product_name_es || p?.product_name
    return nombre ? { nombre, marca: (p.brands ?? '').split(',')[0].trim() } : null
  } catch {
    return null
  }
}

export function Anadir({ perfil, tiendas }: { perfil: Perfil; tiendas: Tienda[] }) {
  const [tiendaId, setTiendaId] = useState<number | null>(perfil.tienda_id ?? tiendas[0]?.id ?? null)
  const [escaneando, setEscaneando] = useState(false)
  const [ean, setEan] = useState('')
  const [nombre, setNombre] = useState('')
  const [marca, setMarca] = useState('')
  const [existe, setExiste] = useState(false)
  const [buscando, setBuscando] = useState(false)
  const [fecha, setFecha] = useState('')
  const [cantidad, setCantidad] = useState(1)
  const [guardando, setGuardando] = useState(false)
  const [mensaje, setMensaje] = useState('')

  const buscar = useCallback(async (codigo: string) => {
    const c = codigo.trim()
    if (!c) return
    setEan(c)
    setBuscando(true)
    setMensaje('')
    const { data } = await supabase.from('productos').select('nombre, marca').eq('ean', c).maybeSingle()
    if (data) {
      setNombre(data.nombre)
      setMarca(data.marca ?? '')
      setExiste(true)
    } else {
      const ext = await buscarNombreExterno(c)
      setNombre(ext?.nombre ?? '')
      setMarca(ext?.marca ?? '')
      setExiste(false)
    }
    setBuscando(false)
  }, [])

  const onCodigo = useCallback(
    (c: string) => {
      setEscaneando(false)
      buscar(c)
    },
    [buscar],
  )
  const cerrar = useCallback(() => setEscaneando(false), [])

  function reiniciar() {
    setEan('')
    setNombre('')
    setMarca('')
    setExiste(false)
    setFecha('')
    setCantidad(1)
  }

  async function guardar(e: React.FormEvent) {
    e.preventDefault()
    if (!tiendaId || !ean || !nombre.trim() || !fecha) return
    setGuardando(true)
    if (!existe) {
      const { error } = await supabase
        .from('productos')
        .upsert({ ean, nombre: nombre.trim(), marca: marca.trim() || null })
      if (error) {
        setGuardando(false)
        return setMensaje('Error al guardar el producto: ' + error.message)
      }
    }
    const { error } = await supabase
      .from('lotes')
      .insert({ tienda_id: tiendaId, ean, fecha_caducidad: fecha, cantidad })
    setGuardando(false)
    if (error) return setMensaje('Error al guardar: ' + error.message)
    setMensaje(`✓ Guardado: ${nombre} · caduca el ${formatoFecha(fecha)}`)
    reiniciar()
  }

  if (escaneando)
    return (
      <Suspense fallback={<p>Abriendo cámara…</p>}>
        <Escaner onCodigo={onCodigo} onCerrar={cerrar} />
      </Suspense>
    )

  return (
    <form className="tarjeta" onSubmit={guardar}>
      {perfil.rol === 'dueno' && (
        <label>
          Tienda
          <select value={tiendaId ?? ''} onChange={(e) => setTiendaId(Number(e.target.value))}>
            {tiendas.map((t) => (
              <option key={t.id} value={t.id}>{t.nombre}</option>
            ))}
          </select>
        </label>
      )}

      {mensaje && <p className={mensaje.startsWith('✓') ? 'ok' : 'error'}>{mensaje}</p>}

      {!ean ? (
        <>
          <button type="button" className="grande" onClick={() => setEscaneando(true)}>
            📷 Escanear producto
          </button>
          <p className="ayuda">o escribe el código de barras:</p>
          <div className="fila">
            <input
              inputMode="numeric"
              placeholder="Código de barras"
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  buscar((e.target as HTMLInputElement).value)
                }
              }}
            />
          </div>
        </>
      ) : buscando ? (
        <p>Buscando producto…</p>
      ) : (
        <>
          <p className="ayuda">Código: {ean}</p>
          <label>
            Producto
            <input
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              placeholder="Nombre del producto"
              required
              readOnly={existe}
            />
          </label>
          {!existe && (
            <label>
              Marca (opcional)
              <input value={marca} onChange={(e) => setMarca(e.target.value)} />
            </label>
          )}
          <label>
            Fecha de caducidad
            <input type="date" value={fecha} min={hoy()} onChange={(e) => setFecha(e.target.value)} required />
          </label>
          <label>
            Unidades
            <div className="contador">
              <button type="button" onClick={() => setCantidad(Math.max(1, cantidad - 1))}>−</button>
              <input
                type="number"
                min={1}
                value={cantidad}
                onChange={(e) => setCantidad(Math.max(1, Number(e.target.value) || 1))}
              />
              <button type="button" onClick={() => setCantidad(cantidad + 1)}>+</button>
            </div>
          </label>
          <button className="grande" disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar'}</button>
          <button type="button" className="secundario" onClick={reiniciar}>Cancelar</button>
        </>
      )}
    </form>
  )
}
