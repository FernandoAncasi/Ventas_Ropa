import { Router } from 'express'
import { transaccion } from '../db.js'
import { entero, invalido } from '../errores.js'

// Consulta base para listar existencias con los datos de prenda, variante y ubicación.
export const SQL_STOCK = `
  SELECT s.idStock, s.idVariante, s.idUbicacion, s.cantidad,
         u.nombre AS ubicacion, u.tipo,
         p.idPrenda, p.codigo, p.nombre AS prenda, p.activo, p.precioVenta,
         v.talla, v.color
  FROM stock s
  JOIN variante v ON v.idVariante = s.idVariante
  JOIN prenda p ON p.idPrenda = v.idPrenda
  JOIN ubicacion u ON u.idUbicacion = s.idUbicacion`

export const filaStock = (s) => ({ ...s, activo: Boolean(s.activo) })

const router = Router()

// CU07 – Asignar stock a ubicación (AsignarStock.asignarCantidad)
router.put('/', async (req, res) => {
  const idVariante = entero(req.body?.idVariante, 'La variante', { min: 1 })
  const idUbicacion = entero(req.body?.idUbicacion, 'La ubicación', { min: 1 })
  const cantidad = entero(req.body?.cantidad, 'La cantidad')

  await transaccion(async (conn) => {
    const [[v]] = await conn.query('SELECT 1 FROM variante WHERE idVariante = ?', [idVariante])
    const [[u]] = await conn.query('SELECT 1 FROM ubicacion WHERE idUbicacion = ?', [idUbicacion])
    if (!v || !u) throw invalido('Variante o ubicación no válida.')
    await conn.query(
      `INSERT INTO stock (idVariante, idUbicacion, cantidad) VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE cantidad = VALUES(cantidad)`,
      [idVariante, idUbicacion, cantidad]
    )
  })
  res.json({ idVariante, idUbicacion, cantidad })
})

export default router
