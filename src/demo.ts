// Modo demostración: imita a Supabase con datos de ejemplo guardados en el navegador.
// Se activa con VITE_DEMO=1 al compilar. Sirve para probar la app sin crear cuentas.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { hoy, sumarDias } from './fechas'

type Fila = Record<string, any>
type Tablas = Record<string, Fila[]>

const CLAVE = 'demo_caducidades_v3'
const USUARIO = { id: 'demo-dueno', email: 'papa@demo' }

function datosIniciales(): Tablas {
  const h = hoy()
  const d = (n: number) => sumarDias(h, n)
  const productos = [
    ['8410000000011', 'Leche entera 1 L', 0.85], ['8410000000028', 'Yogur natural x4', 1.2],
    ['8410000000035', 'Jamón cocido 150 g', 1.6], ['8410000000042', 'Pan de molde', 1.1],
    ['8410000000059', 'Queso fresco 250 g', 1.45], ['8410000000066', 'Pechuga de pollo 500 g', 3.2],
    ['8410000000073', 'Zumo de naranja 1 L', 1.05], ['8410000000080', 'Natillas x4', 1.3],
    ['8410000000097', 'Ensalada en bolsa', 0.95], ['8410000000103', 'Huevos docena', 1.9],
    ['8410000000110', 'Mantequilla 250 g', null], ['8410000000127', 'Salchichas x10', null],
  ].map(([ean, nombre, precio]) => ({ ean, nombre, marca: null, foto_url: null, precio_coste: precio }))
  let n = 0
  const lote = (tienda_id: number, ean: string, dias: number, cantidad: number, estado = 'activo', extra: Fila = {}) => ({
    id: `lote-${++n}`, tienda_id, ean, fecha_caducidad: d(dias), cantidad, estado, descuento: null,
    retirado_en: null, creado_por_email: n % 3 ? 'laura@demo' : 'papa@demo', ...extra,
  })
  const P = productos.map((p) => String(p.ean))
  const ahora = new Date().toISOString()
  const lotes = [
    lote(1, P[1], -1, 3), lote(1, P[0], 0, 6), lote(1, P[2], 1, 4), lote(1, P[4], 2, 2, 'rebajado', { descuento: 30 }),
    lote(1, P[5], 3, 5), lote(1, P[3], 5, 8), lote(1, P[6], 9, 12), lote(1, P[9], 14, 10), lote(1, P[7], 20, 6),
    lote(1, P[0], 7, 12),
    lote(2, P[0], 1, 10), lote(2, P[8], 0, 3), lote(2, P[6], 4, 6), lote(2, P[10], 12, 4),
    lote(3, P[2], -2, 2), lote(3, P[5], 2, 3), lote(3, P[11], 6, 5),
    lote(4, P[6], 1, 8), lote(4, P[3], 3, 4),
    lote(1, P[1], -5, 4, 'retirado', { retirado_en: ahora }), lote(1, P[5], -3, 2, 'retirado', { retirado_en: ahora }),
    lote(2, P[0], -2, 6, 'retirado', { retirado_en: ahora }), lote(3, P[11], -4, 3, 'retirado', { retirado_en: ahora }),
    lote(4, P[8], -1, 5, 'retirado', { retirado_en: ahora }),
  ]
  return {
    tiendas: [
      { id: 1, nombre: 'Condis La Granada' }, { id: 2, nombre: 'Condis El Pla' },
      { id: 3, nombre: 'Condis Vilafranca' }, { id: 4, nombre: 'Condis Gasolinera' },
    ],
    perfiles: [
      { id: USUARIO.id, email: USUARIO.email, nombre: null, rol: 'dueno' },
      { id: 'demo-2', email: 'laura@demo', nombre: null, rol: 'empleado' },
      { id: 'demo-3', email: 'nuevo@demo', nombre: null, rol: 'pendiente' },
    ],
    productos,
    lotes,
    ajustes: [{ id: 1, dias_aviso: 3, descuento_pronto: 30, descuento_ultimo_dia: 50, dias_traspaso: 6, unidades_traspaso: 5 }],
    destinatarios: [{ id: 1, nombre: 'Papá', telefono: '34600000000', tienda_id: null, activo: true }],
    revisiones: [],
    traspasos: [{
      id: 1, ean: P[7], fecha_caducidad: d(2), cantidad: 3, tienda_origen: 2, tienda_destino: 1,
      lote_origen: null, estado: 'enviado', enviado_por: 'laura@demo', enviado_en: ahora, recibido_en: null,
    }],
    suscripciones_push: [],
  }
}

let db: Tablas = (() => {
  try {
    const s = localStorage.getItem(CLAVE)
    if (s) return JSON.parse(s)
  } catch { /* datos corruptos: se empieza de nuevo */ }
  return datosIniciales()
})()
const guardar = () => {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(db))
  } catch { /* sin almacenamiento: los cambios duran hasta recargar */ }
}
export function reiniciarDemo() {
  try {
    localStorage.removeItem(CLAVE)
    localStorage.removeItem('tienda_id')
  } catch { /* nada que borrar */ }
  db = datosIniciales()
  location.reload()
}

const fotos = new Map<string, string>()
const sigId = (t: string) => Math.max(0, ...db[t].map((f) => Number(f.id) || 0)) + 1

function conRelaciones(t: string, f: Fila, cols: string): Fila {
  if (cols.includes('productos(') && 'ean' in f && t !== 'productos')
    return { ...f, productos: db.productos.find((p) => p.ean === f.ean) ?? null }
  return f
}

class Consulta implements PromiseLike<any> {
  private filtros: ((f: Fila) => boolean)[] = []
  private orden?: { campo: string; asc: boolean }
  private modo: 'select' | 'update' | 'insert' | 'upsert' | 'delete' = 'select'
  private datos: any
  private unico: 'no' | 'single' | 'maybe' = 'no'
  private cols = '*'
  private tabla: string
  constructor(tabla: string) {
    this.tabla = tabla
  }

  select(cols = '*') { this.cols = cols; return this }
  eq(c: string, v: any) { this.filtros.push((f) => f[c] === v); return this }
  in(c: string, v: any[]) { this.filtros.push((f) => v.includes(f[c])); return this }
  gte(c: string, v: any) { this.filtros.push((f) => f[c] != null && f[c] >= v); return this }
  lt(c: string, v: any) { this.filtros.push((f) => f[c] != null && f[c] < v); return this }
  lte(c: string, v: any) { this.filtros.push((f) => f[c] != null && f[c] <= v); return this }
  order(campo: string, o?: { ascending?: boolean }) { this.orden = { campo, asc: o?.ascending !== false }; return this }
  single() { this.unico = 'single'; return this }
  maybeSingle() { this.unico = 'maybe'; return this }
  update(d: Fila) { this.modo = 'update'; this.datos = d; return this }
  insert(d: Fila | Fila[]) { this.modo = 'insert'; this.datos = d; return this }
  upsert(d: Fila, _o?: any) { this.modo = 'upsert'; this.datos = d; return this }
  delete() { this.modo = 'delete'; return this }

  private ejecutar(): { data: any; error: any } {
    const t = this.tabla
    const coincide = (f: Fila) => this.filtros.every((fn) => fn(f))
    if (this.modo === 'insert') {
      for (const d of ([] as Fila[]).concat(this.datos)) {
        const fila: Fila = { ...d }
        if (t === 'lotes') Object.assign(fila, { id: `lote-${Date.now()}-${Math.random()}`, estado: 'activo', descuento: null, retirado_en: null, cantidad: d.cantidad ?? 1, creado_por_email: USUARIO.email })
        else if (!('id' in fila) && t !== 'productos') fila.id = sigId(t)
        if (t === 'revisiones') {
          if (db.revisiones.some((r) => r.tienda_id === d.tienda_id && r.fecha === d.fecha))
            return { data: null, error: { message: 'duplicate' } }
          Object.assign(fila, { hecha_en: new Date().toISOString() })
        }
        db[t].push(fila)
      }
      guardar()
      return { data: null, error: null }
    }
    if (this.modo === 'upsert') {
      const clave = t === 'productos' ? 'ean' : 'endpoint'
      const i = db[t].findIndex((f) => f[clave] === this.datos[clave])
      if (i >= 0) db[t][i] = { ...db[t][i], ...this.datos }
      else db[t].push({ id: sigId(t), ...this.datos })
      guardar()
      return { data: null, error: null }
    }
    if (this.modo === 'update') {
      db[t] = db[t].map((f) => {
        if (!coincide(f)) return f
        const n = { ...f, ...this.datos }
        if (t === 'lotes' && n.estado === 'retirado' && f.estado !== 'retirado') n.retirado_en = new Date().toISOString()
        return n
      })
      guardar()
      return { data: null, error: null }
    }
    if (this.modo === 'delete') {
      db[t] = db[t].filter((f) => !coincide(f))
      guardar()
      return { data: null, error: null }
    }
    let filas = db[t].filter(coincide).map((f) => conRelaciones(t, f, this.cols))
    if (this.orden) {
      const { campo, asc } = this.orden
      filas = [...filas].sort((a, b) => (a[campo] > b[campo] ? 1 : a[campo] < b[campo] ? -1 : 0) * (asc ? 1 : -1))
    }
    if (this.unico !== 'no') {
      if (!filas[0] && this.unico === 'single') return { data: null, error: { message: 'No encontrado' } }
      return { data: filas[0] ?? null, error: null }
    }
    return { data: filas, error: null }
  }

  then<A, B>(ok?: ((v: any) => A | PromiseLike<A>) | null, mal?: ((e: any) => B | PromiseLike<B>) | null) {
    return Promise.resolve().then(() => this.ejecutar()).then(ok, mal)
  }
}

function rpc(nombre: string, a: Fila) {
  const r = (() => {
    if (nombre === 'enviar_traspaso') {
      const l = db.lotes.find((x) => x.id === a.p_lote)
      if (!l) return { data: null, error: { message: 'Producto no encontrado' } }
      if (a.p_cantidad >= l.cantidad) l.estado = 'traspasado'
      else l.cantidad -= a.p_cantidad
      db.traspasos.push({
        id: sigId('traspasos'), ean: l.ean, fecha_caducidad: l.fecha_caducidad, cantidad: a.p_cantidad,
        tienda_origen: l.tienda_id, tienda_destino: a.p_destino, lote_origen: l.id, estado: 'enviado',
        enviado_por: USUARIO.email, enviado_en: new Date().toISOString(), recibido_en: null,
      })
    } else if (nombre === 'recibir_traspaso') {
      const t = db.traspasos.find((x) => x.id === a.p_traspaso && x.estado === 'enviado')
      if (!t) return { data: null, error: { message: 'Este traspaso ya se recibió' } }
      const e = db.lotes.find((l) => l.tienda_id === t.tienda_destino && l.ean === t.ean && l.fecha_caducidad === t.fecha_caducidad && l.estado === 'activo')
      if (e) e.cantidad += t.cantidad
      else db.lotes.push({ id: `lote-${Date.now()}`, tienda_id: t.tienda_destino, ean: t.ean, fecha_caducidad: t.fecha_caducidad, cantidad: t.cantidad, estado: 'activo', descuento: null, retirado_en: null })
      t.estado = 'recibido'
    }
    guardar()
    return { data: null, error: null }
  })()
  return Promise.resolve(r)
}

const sesion = { user: USUARIO, access_token: 'demo' }

export function crearClienteDemo(): any {
  return {
    from: (t: string) => new Consulta(t),
    rpc,
    auth: {
      getSession: async () => ({ data: { session: sesion } }),
      getUser: async () => ({ data: { user: USUARIO } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
      signInWithPassword: async () => ({ error: null }),
      signOut: async () => {
        reiniciarDemo()
        return { error: null }
      },
    },
    storage: {
      from: () => ({
        upload: async (ruta: string, blob: Blob) => {
          const url = await new Promise<string>((ok) => {
            const r = new FileReader()
            r.onload = () => ok(String(r.result))
            r.readAsDataURL(blob)
          })
          fotos.set(ruta, url)
          return { error: null }
        },
        getPublicUrl: (ruta: string) => ({ data: { publicUrl: fotos.get(ruta) ?? '' } }),
      }),
    },
  }
}
