// La tienda elegida se recuerda en cada móvil.
const CLAVE = 'tienda_id'

export function tiendaGuardada(): number | null {
  try {
    const v = Number(localStorage.getItem(CLAVE))
    return v > 0 ? v : null
  } catch {
    return null
  }
}

export function guardarTienda(id: number | null) {
  try {
    if (id) localStorage.setItem(CLAVE, String(id))
    else localStorage.removeItem(CLAVE)
  } catch {
    /* sin almacenamiento: se volverá a preguntar la tienda */
  }
}
