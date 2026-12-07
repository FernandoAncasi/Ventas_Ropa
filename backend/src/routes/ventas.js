import { Router } from 'express'
import { consultar, transaccion } from '../db.js'
import { conflicto, entero, fechaISO, invalido, noEncontrado } from '../errores.js'

const router = Router()

// CU15 – Historial de ventas filtrando por fecha, tienda y estado (RF21)
router.get('/', async (req, res) => {
  const idUbicacion = req.query.idUbicacion ? entero(req.query.idUbicacion, 'La tienda', { min: 1 }) : null
  const desde = fechaISO(req.query.desde, 'Desde')
  const hasta = fechaISO(req.query.hasta, 'Hasta')
  const estado = ['vigente', 'anulada'].includes(req.query.estado) ? req.query.estado : null

  const filas = await consultar(
    `SELECT v.*, u.nombre AS tienda, COALESCE(SUM(d.cantidad), 0) AS unidades
     FROM venta v
     JOIN ubicacion u ON u.idUbicacion = v.idUbicacion
     LEFT JOIN detalle_venta d ON d.idVenta = v.idVenta
     WHERE (? IS NULL OR v.idUbicacion = ?)
       AND (? IS NULL OR DATE(v.fecha) >= ?)
       AND (? IS NULL OR DATE(v.fecha) <= ?)
       AND (? IS NULL OR v.estado = ?)
     GROUP BY v.idVenta
     ORDER BY v.fecha DESC, v.idVenta DESC`,
    [idUbicacion, idUbicacion, desde, desde, hasta, hasta, estado, estado]
  )
  res.json(filas.map((v) => ({ ...v, unidades: Number(v.unidades) })))
})

// CU15 – Detalle de una venta (RF22); también es la base del comprobante (CU17)
router.get('/:id', async (req, res) => {
  const [venta] = await consultar(
    `SELECT v.*, u.nombre AS tienda, u.direccion, us.nombre AS usuario
     FROM venta v
     JOIN ubicacion u ON u.idUbicacion = v.idUbicacion
     JOIN usuario us ON us.idUsuario = v.idUsuario
     WHERE v.idVenta = ?`,
    [req.params.id]
  )
  if (!venta) throw noEncontrado('La venta no existe.')
  const detalles = await consultar(
    `SELECT d.*, p.codigo, p.nombre AS prenda, va.talla, va.color
     FROM detalle_venta d
     JOIN variante va ON va.idVariante = d.idVariante
     JOIN prenda p ON p.idPrenda = va.idPrenda
     WHERE d.idVenta = ?
     ORDER BY d.idDetalle`,
    [venta.idVenta]
  )
  res.json({ ...venta, detalles })
})

// CU14 – Registrar venta (RegistrarVenta: agregarItem, validarStock, calcularTotal, confirmarVenta)
router.post('/', async (req, res) => {
  const idUbicacion = entero(req.body?.idUbicacion, 'La tienda', { min: 1 })
  const items = Array.isArray(req.body?.items) ? req.body.items : []
  if (!items.length) throw invalido('Agrega al menos una prenda a la venta.')

  // Une las líneas repetidas de la misma variante
  const porVariante = new Map()
  for (const it of items) {
    const idVariante = entero(it.idVariante, 'La prenda', { min: 1 })
    const cantidad = entero(it.cantidad, 'La cantidad', { min: 1 })
    porVariante.set(idVariante, (porVariante.get(idVariante) ?? 0) + cantidad)
  }

  const venta = await transaccion(async (conn) => {
    const [[tienda]] = await conn.query('SELECT tipo FROM ubicacion WHERE idUbicacion = ?', [idUbicacion])
    if (tienda?.tipo !== 'tienda') throw invalido('Las ventas solo se registran en una tienda.')

    const lineas = []
    for (const [idVariante, cantidad] of porVariante) {
      // Bloquea el stock de la tienda mientras se valida y descuenta
      const [[fila]] = await conn.query(
        `SELECT p.nombre, p.precioVenta, p.activo, v.talla, v.color, s.cantidad AS disponible
         FROM variante v
         JOIN prenda p ON p.idPrenda = v.idPrenda
         LEFT JOIN stock s ON s.idVariante = v.idVariante AND s.idUbicacion = ?
         WHERE v.idVariante = ?
         FOR UPDATE`,
        [idUbicacion, idVariante]
      )
      if (!fila) throw invalido('Hay una prenda que ya no existe.')
      if (!fila.activo) throw invalido(`${fila.nombre} está dada de baja y no se puede vender.`)
      const disponible = fila.disponible ?? 0
      if (cantidad > disponible) {
        throw invalido(`Stock insuficiente de ${fila.nombre} ${fila.talla}/${fila.color}: hay ${disponible} unidad(es).`)
      }
      const subtotal = Math.round(fila.precioVenta * cantidad * 100) / 100
      lineas.push({ idVariante, cantidad, precioUnitario: fila.precioVenta, subtotal })
    }

    const total = Math.round(lineas.reduce((n, l) => n + l.subtotal, 0) * 100) / 100
    const [r] = await conn.query('INSERT INTO venta (idUbicacion, idUsuario, total) VALUES (?, ?, ?)', [
      idUbicacion,
      req.usuario.idUsuario,
      total
    ])
    for (const l of lineas) {
      await conn.query('INSERT INTO detalle_venta SET ?', [{ ...l, idVenta: r.insertId }])
      await conn.query('UPDATE stock SET cantidad = cantidad - ? WHERE idVariante = ? AND idUbicacion = ?', [
        l.cantidad,
        l.idVariante,
        idUbicacion
      ])
    }
    return { idVenta: r.insertId, idUbicacion, total, estado: 'vigente' }
  })
  res.status(201).json(venta)
})

// CU16 – Anular venta (AnularVenta.anularVenta + devolverStock)
router.post('/:id/anular', async (req, res) => {
  const resultado = await transaccion(async (conn) => {
    const [[venta]] = await conn.query('SELECT * FROM venta WHERE idVenta = ? FOR UPDATE', [req.params.id])
    if (!venta) throw noEncontrado('La venta no existe.')
    if (venta.estado === 'anulada') throw conflicto('La venta ya está anulada.')
    const [detalles] = await conn.query('SELECT idVariante, cantidad FROM detalle_venta WHERE idVenta = ?', [venta.idVenta])
    for (const d of detalles) {
      await conn.query(
        `INSERT INTO stock (idVariante, idUbicacion, cantidad) VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE cantidad = cantidad + VALUES(cantidad)`,
        [d.idVariante, venta.idUbicacion, d.cantidad]
      )
    }
    await conn.query("UPDATE venta SET estado = 'anulada' WHERE idVenta = ?", [venta.idVenta])
    return { ...venta, estado: 'anulada' }
  })
  res.json(resultado)
})

export default router
