// Guarda la sesión del dueño (token JWT y datos del usuario) en sessionStorage.
const CLAVE = 'ropa-sesion'

export function leerSesion() {
  try {
    return JSON.parse(sessionStorage.getItem(CLAVE)) || null
  } catch {
    return null
  }
}

export function guardarSesion(datos) {
  try {
    sessionStorage.setItem(CLAVE, JSON.stringify(datos))
  } catch {
    // sin almacenamiento la sesión dura hasta recargar la página
  }
}

export function borrarSesion() {
  try {
    sessionStorage.removeItem(CLAVE)
  } catch {
    // nada que borrar
  }
}
