import { createContext, useContext } from 'react'
import type { Perfil, Tienda } from './supabase'

export type Contexto = { tiendas: Tienda[]; tiendaId: number; perfil: Perfil }
export const AppContext = createContext<Contexto | null>(null)
export const useApp = () => useContext(AppContext)!
export const nombreTienda = (tiendas: Tienda[], id: number) => tiendas.find((t) => t.id === id)?.nombre ?? ''
