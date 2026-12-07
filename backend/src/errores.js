// Error con código HTTP y mensaje para mostrar al usuario.
export class HttpError extends Error {
  constructor(estado, mensaje) {
    super(mensaje)
    this.estado = estado
  }
}

export const noEncontrado = (mensaje) => new HttpError(404, mensaje)
export const invalido = (mensaje) => new HttpError(400, mensaje)
export const conflicto = (mensaje) => new HttpError(409, mensaje)

// Validaciones comunes de la entrada
export function entero(valor, campo, { min = 0 } = {}) {
  const n = Number(valor)
  if (valor === '' || valor === null || valor === undefined || !Number.isInteger(n) || n < min) {
    throw invalido(`${campo} debe ser un número entero mayor o igual a ${min}.`)
  }
  return n
}

export function decimal(valor, campo) {
  const n = Number(valor)
  if (valor === '' || valor === null || valor === undefined || !Number.isFinite(n) || n < 0) {
    throw invalido(`${campo} debe ser un número mayor o igual a 0.`)
  }
  return Math.round(n * 100) / 100
}

export function texto(valor, campo, { max = 255, requerido = true } = {}) {
  const t = String(valor ?? '').trim()
  if (requerido && !t) throw invalido(`${campo} es obligatorio.`)
  if (t.length > max) throw invalido(`${campo} no puede superar ${max} caracteres.`)
  return t
}

export function fechaISO(valor, campo) {
  if (!valor) return null
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) throw invalido(`${campo} debe tener el formato AAAA-MM-DD.`)
  return valor
}

export function manejarErrores(err, req, res, _next) {
  if (err instanceof HttpError) return res.status(err.estado).json({ mensaje: err.message })
  if (err.code === 'LIMIT_FILE_SIZE') return res.status(400).json({ mensaje: 'La imagen no debe superar los 2 MB.' })
  if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ mensaje: 'Ya existe un registro con esos datos.' })
  if (err.code === 'ECONNREFUSED' || err.code === 'ER_ACCESS_DENIED_ERROR' || err.code === 'ER_BAD_DB_ERROR') {
    console.error('No se pudo conectar a MySQL:', err.message)
    return res.status(503).json({ mensaje: 'La base de datos no está disponible.' })
  }
  if (err.type === 'entity.parse.failed') return res.status(400).json({ mensaje: 'JSON inválido.' })
  console.error(err)
  res.status(500).json({ mensaje: 'Error interno del servidor.' })
}
