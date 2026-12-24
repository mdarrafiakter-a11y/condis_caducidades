import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { crearClienteDemo } from './demo'

export const MODO_DEMO = import.meta.env.VITE_DEMO === '1'

export const supabase: SupabaseClient = MODO_DEMO
  ? crearClienteDemo()
  : createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY)

export type Tienda = { id: number; nombre: string }
export type Rol = 'dueno' | 'empleado' | 'pendiente'
export type Perfil = { id: string; email: string | null; nombre: string | null; rol: Rol }
export type Producto = {
  ean: string
  nombre: string
  marca: string | null
  foto_url: string | null
  precio_coste?: number | null
}
export type Estado = 'activo' | 'rebajado' | 'retirado' | 'vendido' | 'traspasado'
export type Lote = {
  id: string
  tienda_id: number
  ean: string
  fecha_caducidad: string
  cantidad: number
  descuento: number | null
  creado_por_email?: string | null
  estado: Estado
  productos: Pick<Producto, 'nombre' | 'marca' | 'foto_url'> | null
}
export type Destinatario = {
  id: number
  nombre: string
  telefono: string
  tienda_id: number | null
  activo: boolean
}
export type Ajustes = {
  dias_aviso: number
  descuento_pronto: number
  descuento_ultimo_dia: number
  dias_traspaso: number
  unidades_traspaso: number
}
export const AJUSTES_POR_DEFECTO: Ajustes = {
  dias_aviso: 3,
  descuento_pronto: 30,
  descuento_ultimo_dia: 50,
  dias_traspaso: 6,
  unidades_traspaso: 5,
}
export type Revision = {
  id: number
  tienda_id: number
  fecha: string
  usuario_email: string | null
  productos_revisados: number
  hecha_en: string
}
export type Traspaso = {
  id: number
  ean: string
  fecha_caducidad: string
  cantidad: number
  tienda_origen: number
  tienda_destino: number
  estado: 'enviado' | 'recibido'
  enviado_por: string | null
  enviado_en: string
  productos: Pick<Producto, 'nombre' | 'foto_url'> | null
}
