import { reactive } from 'vue'
import { auth } from '@/services/api'
import { borrarSesion, guardarSesion, leerSesion } from '@/services/sesion'

export const sesion = reactive({
  usuario: leerSesion()?.usuario ?? null
})

// CU01 – Iniciar sesión: el backend devuelve un token JWT y los datos del usuario
export async function iniciarSesion(usuario, contrasena) {
  const { token, usuario: datos } = await auth.iniciarSesion(usuario, contrasena)
  guardarSesion({ token, usuario: datos })
  sesion.usuario = datos
}

// CU02 – Cerrar sesión
export function cerrarSesion() {
  borrarSesion()
  sesion.usuario = null
}
