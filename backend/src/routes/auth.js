import { Router } from 'express'
import bcrypt from 'bcryptjs'
import { consultar } from '../db.js'
import { HttpError, texto } from '../errores.js'
import { firmarToken } from '../middleware/auth.js'

const router = Router()

// CU01 – Iniciar sesión (IniciarSesion.validarCredenciales)
router.post('/login', async (req, res) => {
  const usuario = texto(req.body?.usuario, 'El usuario', { max: 40 })
  const contrasena = String(req.body?.contrasena ?? '')

  const [u] = await consultar('SELECT * FROM usuario WHERE usuario = ?', [usuario])
  // RNF01: la contraseña se compara contra su hash bcrypt
  if (!u || !(await bcrypt.compare(contrasena, u.contrasena))) {
    throw new HttpError(401, 'Usuario o contraseña incorrectos.')
  }
  const datos = { idUsuario: u.idUsuario, nombre: u.nombre, usuario: u.usuario, rol: u.rol }
  res.json({ token: firmarToken(datos), usuario: datos })
})

// CU02 – Cerrar sesión: el token vive en el cliente, que lo descarta.

export default router
