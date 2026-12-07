import { Router } from 'express'
import { consultar, transaccion } from '../db.js'
import { conflicto, decimal, entero, invalido, noEncontrado, texto } from '../errores.js'
import { borrarImagen, rutaPublica, subirImagen } from '../middleware/subida.js'
import { filaStock, SQL_STOCK } from './stock.js'

const router = Router()

const SQL_PRENDA = `
  SELECT p.*, c.nombre AS categoria,
    (SELECT COUNT(*) FROM variante v WHERE v.idPrenda = p.idPrenda) AS variantes,
    (SELECT COALESCE(SUM(s.cantidad), 0) FROM stock s JOIN variante v ON v.idVariante = s.idVariante
      WHERE v.idPrenda = p.idPrenda) AS unidades
  FROM prenda p JOIN categoria c ON c.idCategoria = p.idCategoria`

const aPrenda = (p) => ({ ...p, activo: Boolean(p.activo), unidades: Number(p.unidades) })

async function buscarPrenda(id) {
  const [p] = await consultar('SELECT * FROM prenda WHERE idPrenda = ?', [id])
  if (!p) throw noEncontrado('La prenda no existe.')
  return p
}

function leerDatos(body) {
  return {
    codigo: texto(body.codigo, 'El código', { max: 20 }).toUpperCase(),
    nombre: texto(body.nombre, 'El nombre', { max: 80 }),
    descripcion: texto(body.descripcion, 'La descripción', { max: 500, requerido: false }),
    idCategoria: entero(body.idCategoria, 'La categoría', { min: 1 }),
    precioCompra: decimal(body.precioCompra, 'El precio de compra'),
    precioVenta: decimal(body.precioVenta, 'El precio de venta')
  }
}

async function validarCodigoUnico(codigo, idPrenda = 0) {
  const [otra] = await consultar('SELECT idPrenda FROM prenda WHERE codigo = ? AND idPrenda <> ?', [codigo, idPrenda])
  if (otra) throw conflicto(`Ya existe una prenda con el código ${codigo}.`)
}

async function validarCategoria(idCategoria) {
  const [c] = await consultar('SELECT idCategoria FROM categoria WHERE idCategoria = ?', [idCategoria])
  if (!c) throw invalido('La categoría no existe.')
}

// CU05 – Buscar prendas por código, nombre, categoría, talla o color (RF08)
router.get('/', async (req, res) => {
  const q = String(req.query.q ?? '').trim()
  const like = `%${q}%`
  const filas = await consultar(
    `${SQL_PRENDA}
     WHERE ? = '' OR p.codigo LIKE ? OR p.nombre LIKE ? OR c.nombre LIKE ?
       OR EXISTS (SELECT 1 FROM variante v WHERE v.idPrenda = p.idPrenda AND (v.talla LIKE ? OR v.color LIKE ?))
     ORDER BY p.codigo`,
    [q, like, like, like, like, like]
  )
  res.json(filas.map(aPrenda))
})

router.get('/:id', async (req, res) => {
  const [p] = await consultar(`${SQL_PRENDA} WHERE p.idPrenda = ?`, [req.params.id])
  if (!p) throw noEncontrado('La prenda no existe.')
  const variantes = await consultar('SELECT * FROM variante WHERE idPrenda = ? ORDER BY idVariante', [p.idPrenda])
  res.json({ ...aPrenda(p), variantes })
})

// CU03 – Registrar prenda (GestionarPrenda.registrar + validarCodigoUnico)
router.post('/', subirImagen, async (req, res) => {
  try {
    const datos = leerDatos(req.body ?? {})
    await validarCategoria(datos.idCategoria)
    await validarCodigoUnico(datos.codigo)
    const imagen = req.file ? rutaPublica(req.file) : null
    const r = await consultar('INSERT INTO prenda SET ?', [{ ...datos, imagen, activo: 1 }])
    res.status(201).json({ ...datos, imagen, activo: true, idPrenda: r.insertId })
  } catch (e) {
    if (req.file) borrarImagen(rutaPublica(req.file))
    throw e
  }
})

// CU03 – Modificar prenda
router.put('/:id', subirImagen, async (req, res) => {
  try {
    const anterior = await buscarPrenda(req.params.id)
    const datos = leerDatos(req.body ?? {})
    await validarCategoria(datos.idCategoria)
    await validarCodigoUnico(datos.codigo, anterior.idPrenda)
    const imagen = req.file ? rutaPublica(req.file) : anterior.imagen
    await consultar('UPDATE prenda SET ? WHERE idPrenda = ?', [{ ...datos, imagen }, anterior.idPrenda])
    if (req.file) borrarImagen(anterior.imagen)
    res.json({ ...anterior, ...datos, imagen, activo: Boolean(anterior.activo) })
  } catch (e) {
    if (req.file) borrarImagen(rutaPublica(req.file))
    throw e
  }
})

// CU03 – Dar de baja / reactivar (RF07)
router.patch('/:id/estado', async (req, res) => {
  const p = await buscarPrenda(req.params.id)
  const activo = Boolean(req.body?.activo)
  await consultar('UPDATE prenda SET activo = ? WHERE idPrenda = ?', [activo, p.idPrenda])
  res.json({ ...p, activo })
})

// CU04 – Registrar variante
router.post('/:id/variantes', async (req, res) => {
  const p = await buscarPrenda(req.params.id)
  const talla = texto(req.body?.talla, 'La talla', { max: 10 })
  const color = texto(req.body?.color, 'El color', { max: 30 })
  const [existe] = await consultar('SELECT 1 FROM variante WHERE idPrenda = ? AND talla = ? AND color = ?', [p.idPrenda, talla, color])
  if (existe) throw conflicto(`La variante ${talla} / ${color} ya está registrada.`)
  const r = await consultar('INSERT INTO variante (idPrenda, talla, color) VALUES (?, ?, ?)', [p.idPrenda, talla, color])
  res.status(201).json({ idVariante: r.insertId, idPrenda: p.idPrenda, talla, color })
})

// CU08 – Existencias de la prenda por ubicación
router.get('/:id/stock', async (req, res) => {
  await buscarPrenda(req.params.id)
  const filas = await consultar(`${SQL_STOCK} WHERE v.idPrenda = ?`, [req.params.id])
  res.json(filas.map(filaStock))
})

// Historial de traspasos de la prenda
router.get('/:id/traspasos', async (req, res) => {
  await buscarPrenda(req.params.id)
  const filas = await consultar(
    `SELECT t.*, v.talla, v.color, o.nombre AS origen, d.nombre AS destino
     FROM traspaso t
     JOIN variante v ON v.idVariante = t.idVariante
     JOIN ubicacion o ON o.idUbicacion = t.idOrigen
     JOIN ubicacion d ON d.idUbicacion = t.idDestino
     WHERE v.idPrenda = ?
     ORDER BY t.fecha DESC, t.idTraspaso DESC`,
    [req.params.id]
  )
  res.json(filas)
})

export default router

// Rutas sueltas de variantes: /api/variantes/:id
export const rutasVariantes = Router()

rutasVariantes.delete('/:id', async (req, res) => {
  await transaccion(async (conn) => {
    const [[v]] = await conn.query('SELECT idVariante FROM variante WHERE idVariante = ? FOR UPDATE', [req.params.id])
    if (!v) throw noEncontrado('La variante no existe.')
    const [[uso]] = await conn.query(
      `SELECT (SELECT COALESCE(SUM(cantidad), 0) FROM stock WHERE idVariante = ?) AS unidades,
              (SELECT COUNT(*) FROM detalle_venta WHERE idVariante = ?) +
              (SELECT COUNT(*) FROM traspaso WHERE idVariante = ?) AS movimientos`,
      [v.idVariante, v.idVariante, v.idVariante]
    )
    if (Number(uso.unidades) > 0 || uso.movimientos > 0) {
      throw conflicto('No se puede quitar una variante con stock, ventas o traspasos registrados.')
    }
    await conn.query('DELETE FROM variante WHERE idVariante = ?', [v.idVariante])
  })
  res.status(204).end()
})
