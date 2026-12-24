import { t } from './i18n'
export function hoy(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date())
}

export function sumarDias(fecha: string, dias: number): string {
  const d = new Date(fecha + 'T00:00:00Z')
  d.setUTCDate(d.getUTCDate() + dias)
  return d.toISOString().slice(0, 10)
}

export function diasHasta(fecha: string): number {
  return Math.round((Date.parse(fecha) - Date.parse(hoy())) / 86_400_000)
}

export function formatoFecha(fecha: string): string {
  const [a, m, d] = fecha.split('-')
  return `${d}/${m}/${a}`
}

export function textoDias(dias: number): string {
  if (dias < -1) return t('caducoHace', { n: -dias })
  if (dias === -1) return t('caducoAyer')
  if (dias === 0) return t('caducaHoy')
  if (dias === 1) return t('caducaManana')
  return t('caducaEn', { n: dias })
}

// Color según lo cerca que está la fecha: rojo (caducado u hoy), naranja (3 días), verde.
export function colorDias(dias: number): 'rojo' | 'naranja' | 'verde' {
  if (dias <= 0) return 'rojo'
  if (dias <= 3) return 'naranja'
  return 'verde'
}

export const nombreMes = (mes: number) => t('meses').split(',')[mes]
export const diasSemana = () => t('diasSemana').split(',')
