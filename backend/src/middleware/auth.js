import jwt from 'jsonwebtoken'
import { config } from '../config.js'
import { HttpError } from '../errores.js'

// Protege las rutas del dueño (RF03): exige un token válido en Authorization: Bearer <token>.
export function requiereSesion(req, _res, next) {
  const [tipo, token] = (req.headers.authorization ?? '').split(' ')
  if (tipo !== 'Bearer' || !token) throw new HttpError(401, 'Debes iniciar sesión.')
  try {
    req.usuario = jwt.verify(token, config.jwt.secreto)
  } catch {
    throw new HttpError(401, 'La sesión expiró. Vuelve a iniciar sesión.')
  }
  next()
}

export function firmarToken(usuario) {
  return jwt.sign({ idUsuario: usuario.idUsuario, nombre: usuario.nombre, rol: usuario.rol }, config.jwt.secreto, {
    expiresIn: config.jwt.expira
  })
}
