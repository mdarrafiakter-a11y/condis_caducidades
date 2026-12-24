import { IDIOMAS, cambiarIdioma, idiomaActual, t, type Idioma } from './i18n'

// Desplegable para elegir el idioma de la app.
export function SelectorIdioma({ compacto }: { compacto?: boolean }) {
  return (
    <select
      className="selector-idioma"
      aria-label={t('idioma')}
      value={idiomaActual()}
      onChange={(e) => cambiarIdioma(e.target.value as Idioma)}
    >
      {IDIOMAS.map((i) => (
        <option key={i.id} value={i.id}>🌐 {compacto ? i.corto : i.nombre}</option>
      ))}
    </select>
  )
}
