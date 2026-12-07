import { Router } from 'express'
import { transaccion } from '../db.js'
import { entero, invalido } from '../errores.js'

const router = Router()

// CU09 – Registrar traspaso (RegistrarTraspaso.validarStock + registrarTraspaso)
// Almacén → tienda, entre tiendas o tienda → almacén.
router.post('/', async (req, res) => {
  const idVariante = entero(req.body?.idVariante, 'La variante', { min: 1 })
  const idOrigen = entero(req.body?.idOrigen, 'La ubicación de origen', { min: 1 })
  const idDestino = entero(req.body?.idDestino, 'La ubicación de destino', { min: 1 })
  const cantidad = entero(req.body?.cantidad, 'La cantidad', { min: 1 })
  if (idOrigen === idDestino) throw invalido('La ubicación de origen y la de destino deben ser distintas.')

  const traspaso = await transaccion(async (conn) => {
    const [ubic] = await conn.query('SELECT idUbicacion FROM ubicacion WHERE idUbicacion IN (?, ?)', [idOrigen, idDestino])
    const [[variante]] = await conn.query('SELECT 1 FROM variante WHERE idVariante = ?', [idVariante])
    if (ubic.length !== 2 || !variante) throw invalido('Variante o ubicación no válida.')

    // Bloquea la fila del origen para que dos traspasos simultáneos no dejen stock negativo
    const [[origen]] = await conn.query(
      'SELECT cantidad FROM stock WHERE idVariante = ? AND idUbicacion = ? FOR UPDATE',
      [idVariante, idOrigen]
    )
    const disponible = origen?.cantidad ?? 0
    if (cantidad > disponible) throw invalido(`Stock insuficiente en el origen: hay ${disponible} unidad(es).`)

    await conn.query('UPDATE stock SET cantidad = cantidad - ? WHERE idVariante = ? AND idUbicacion = ?', [cantidad, idVariante, idOrigen])
    await conn.query(
      `INSERT INTO stock (idVariante, idUbicacion, cantidad) VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE cantidad = cantidad + VALUES(cantidad)`,
      [idVariante, idDestino, cantidad]
    )
    const [r] = await conn.query(
      'INSERT INTO traspaso (idVariante, idOrigen, idDestino, cantidad) VALUES (?, ?, ?, ?)',
      [idVariante, idOrigen, idDestino, cantidad]
    )
    return { idTraspaso: r.insertId, idVariante, idOrigen, idDestino, cantidad }
  })
  res.status(201).json(traspaso)
})

export default router
