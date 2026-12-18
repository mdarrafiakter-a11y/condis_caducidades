import { createClient } from '@supabase/supabase-js'

export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY,
)

export type Tienda = { id: number; nombre: string }
export type Perfil = {
  id: string
  email: string | null
  nombre: string | null
  rol: 'dueno' | 'tienda'
  tienda_id: number | null
}
export type Estado = 'activo' | 'rebajado' | 'retirado' | 'vendido'
export type Lote = {
  id: string
  tienda_id: number
  ean: string
  fecha_caducidad: string
  cantidad: number
  estado: Estado
  productos: { nombre: string; marca: string | null } | null
}
export type Destinatario = {
  id: number
  nombre: string
  telefono: string
  tienda_id: number | null
  activo: boolean
}
