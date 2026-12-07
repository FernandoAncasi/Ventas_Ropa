import { Router } from 'express'
import { consultar } from '../db.js'
import { entero, fechaISO, invalido } from '../errores.js'

// CU10 – Generar reportes (GenerarReporte.generar). Devuelve columnas, filas y totales listos
// para mostrar en pantalla y exportar a PDF (CU11, en el frontend).
// Las ventas anuladas no cuentan en ventas, ganancias ni más vendidas.
const router = Router()

const suma = (filas, i) => Math.round(filas.reduce((n, f) => n + Number(f[i]), 0) * 100) / 100

// Condición común para los reportes de ventas
function filtroVentas({ idUbicacion, desde, hasta }) {
  return {
    sql: `v.estado = 'vigente'
      AND (? IS NULL OR v.idUbicacion = ?)
      AND (? IS NULL OR DATE(v.fecha) >= ?)
      AND (? IS NULL OR DATE(v.fecha) <= ?)`,
    params: [idUbicacion, idUbicacion, desde, desde, hasta, hasta]
  }
}

async function porPrenda(filtros) {
  const f = filtroVentas(filtros)
  return consultar(
    `SELECT p.codigo, p.nombre AS prenda, SUM(d.cantidad) AS unidades, SUM(d.subtotal) AS ingreso,
            SUM(d.cantidad * p.precioCompra) AS costo
     FROM detalle_venta d
     JOIN venta v ON v.idVenta = d.idVenta
     JOIN variante va ON va.idVariante = d.idVariante
     JOIN prenda p ON p.idPrenda = va.idPrenda
     WHERE ${f.sql}
     GROUP BY p.idPrenda`,
    f.params
  )
}

const generadores = {
  // RF15: general y por ubicación (incluye el almacén)
  async inventario({ idUbicacion }) {
    const datos = await consultar(
      `SELECT p.codigo, p.nombre AS prenda, v.talla, v.color, u.nombre AS ubicacion, s.cantidad,
              s.cantidad * p.precioCompra AS valor
       FROM stock s
       JOIN variante v ON v.idVariante = s.idVariante
       JOIN prenda p ON p.idPrenda = v.idPrenda
       JOIN ubicacion u ON u.idUbicacion = s.idUbicacion
       WHERE ? IS NULL OR s.idUbicacion = ?
       ORDER BY p.codigo, u.nombre, v.talla`,
      [idUbicacion, idUbicacion]
    )
    const filas = datos.map((d) => [d.codigo, d.prenda, d.talla, d.color, d.ubicacion, d.cantidad, Number(d.valor)])
    return {
      titulo: 'Reporte de inventario',
      columnas: ['Código', 'Prenda', 'Talla', 'Color', 'Ubicación', 'Unidades', 'Valor (costo)'],
      monedas: [6],
      filas,
      totales: { Unidades: suma(filas, 5), 'Valor total': suma(filas, 6) }
    }
  },

  // RF16: por rango de fechas y por tienda
  async ventas(filtros) {
    const f = filtroVentas(filtros)
    const datos = await consultar(
      `SELECT DATE(v.fecha) AS fecha, v.idVenta, u.nombre AS tienda, SUM(d.cantidad) AS unidades, v.total
       FROM venta v
       JOIN ubicacion u ON u.idUbicacion = v.idUbicacion
       JOIN detalle_venta d ON d.idVenta = v.idVenta
       WHERE ${f.sql}
       GROUP BY v.idVenta
       ORDER BY v.fecha DESC, v.idVenta DESC`,
      f.params
    )
    const filas = datos.map((d) => [d.fecha, `#${d.idVenta}`, d.tienda, Number(d.unidades), d.total])
    return {
      titulo: 'Reporte de ventas',
      columnas: ['Fecha', 'Venta', 'Tienda', 'Unidades', 'Total'],
      fechas: [0],
      monedas: [4],
      filas,
      totales: { Ventas: filas.length, 'Total vendido': suma(filas, 4) }
    }
  },

  // RF17: precio de venta menos precio de compra
  async ganancias(filtros) {
    const filas = (await porPrenda(filtros))
      .map((d) => [d.codigo, d.prenda, Number(d.unidades), Number(d.ingreso), Number(d.costo), Number(d.ingreso) - Number(d.costo)])
      .sort((a, b) => b[5] - a[5])
    return {
      titulo: 'Reporte de ganancias',
      columnas: ['Código', 'Prenda', 'Unidades', 'Ingreso', 'Costo', 'Ganancia'],
      monedas: [3, 4, 5],
      filas,
      totales: { Ingreso: suma(filas, 3), Costo: suma(filas, 4), Ganancia: suma(filas, 5) }
    }
  },

  // RF18
  async masVendidas(filtros) {
    const filas = (await porPrenda(filtros))
      .sort((a, b) => b.unidades - a.unidades || b.ingreso - a.ingreso)
      .slice(0, 10)
      .map((d, i) => [i + 1, d.codigo, d.prenda, Number(d.unidades), Number(d.ingreso)])
    return {
      titulo: 'Prendas más vendidas',
      columnas: ['#', 'Código', 'Prenda', 'Unidades vendidas', 'Ingreso'],
      monedas: [4],
      filas,
      totales: { 'Unidades vendidas': suma(filas, 3) }
    }
  }
}

router.get('/:tipo', async (req, res) => {
  const generador = generadores[req.params.tipo]
  if (!generador) throw invalido('Tipo de reporte no válido.')
  const idUbicacion = req.query.idUbicacion ? entero(req.query.idUbicacion, 'La ubicación', { min: 1 }) : null
  const desde = fechaISO(req.query.desde, 'Desde')
  const hasta = fechaISO(req.query.hasta, 'Hasta')
  if (desde && hasta && desde > hasta) throw invalido('La fecha de inicio no puede ser posterior a la fecha fin.')
  res.json(await generador({ idUbicacion, desde, hasta }))
})

export default router
