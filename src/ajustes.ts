import { createContext, useContext } from 'react'
import { AJUSTES_POR_DEFECTO, type Ajustes } from './supabase'

export const AjustesContext = createContext<Ajustes>(AJUSTES_POR_DEFECTO)
export const useAjustes = () => useContext(AjustesContext)

// Descuento recomendado según los días que faltan. null = no hace falta rebajar (o ya hay que retirarlo).
export function descuentoSugerido(dias: number, a: Ajustes): number | null {
  if (dias < 0) return null
  if (dias <= 1) return a.descuento_ultimo_dia
  if (dias <= a.dias_aviso) return a.descuento_pronto
  return null
}
