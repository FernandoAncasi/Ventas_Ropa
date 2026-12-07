import { Router } from 'express'
import { consultar } from '../db.js'
import { entero, noEncontrado } from '../errores.js'

// Catálogo público (CU12, CU13): sin sesión. Nunca expone el precio de compra ni datos internos,
// y el almacén no se muestra al cliente porque allí no se vende.
const router = Router()

const CAMPOS_PUBLICOS = 'p.idPrenda, p.nombre, p.descripcion, p.precioVenta, p.imagen, c.nombre AS categoria'

async function conVariantes(prendas) {
  if (!prendas.length) return []
  const variantes = await consultar(
    'SELECT idPrenda, talla, color FROM variante WHERE idPrenda IN (?) ORDER BY idVariante',
    [prendas.map((p) => p.idPrenda)]
  )
  return prendas.map((p) => {
    const propias = variantes.filter((v) => v.idPrenda === p.idPrenda)
    return {
      ...p,
      tallas: [...new Set(propias.map((v) => v.talla))],
      colores: [...new Set(propias.map((v) => v.color))]
    }
  })
}

// Filtro por categoría, talla y color
router.get('/', async (req, res) => {
  const idCategoria = req.query.idCategoria ? entero(req.query.idCategoria, 'La categoría', { min: 1 }) : null
  const talla = req.query.talla || null
  const color = req.query.color || null
  const prendas = await consultar(
    `SELECT ${CAMPOS_PUBLICOS}
     FROM prenda p JOIN categoria c ON c.idCategoria = p.idCategoria
     WHERE p.activo = 1
       AND (? IS NULL OR p.idCategoria = ?)
       AND (? IS NULL OR EXISTS (SELECT 1 FROM variante v WHERE v.idPrenda = p.idPrenda AND v.talla = ?))
       AND (? IS NULL OR EXISTS (SELECT 1 FROM variante v WHERE v.idPrenda = p.idPrenda AND v.color = ?))
     ORDER BY c.nombre, p.nombre`,
    [idCategoria, idCategoria, talla, talla, color, color]
  )
  res.json(await conVariantes(prendas))
})

// Opciones para los filtros, solo de prendas activas
router.get('/filtros', async (_req, res) => {
  const [categorias, tallas, colores] = await Promise.all([
    consultar('SELECT * FROM categoria ORDER BY nombre'),
    consultar('SELECT DISTINCT v.talla FROM variante v JOIN prenda p ON p.idPrenda = v.idPrenda WHERE p.activo = 1'),
    consultar('SELECT DISTINCT v.color FROM variante v JOIN prenda p ON p.idPrenda = v.idPrenda WHERE p.activo = 1 ORDER BY v.color')
  ])
  res.json({ categorias, tallas: tallas.map((t) => t.talla), colores: colores.map((c) => c.color) })
})

// Detalle de la prenda y tiendas donde hay stock
router.get('/:id', async (req, res) => {
  const [p] = await consultar(
    `SELECT ${CAMPOS_PUBLICOS} FROM prenda p JOIN categoria c ON c.idCategoria = p.idCategoria
     WHERE p.idPrenda = ? AND p.activo = 1`,
    [req.params.id]
  )
  if (!p) throw noEncontrado('La prenda no está disponible.')
  const filas = await consultar(
    `SELECT u.idUbicacion, u.nombre, u.direccion, v.talla, v.color
     FROM stock s
     JOIN variante v ON v.idVariante = s.idVariante
     JOIN ubicacion u ON u.idUbicacion = s.idUbicacion
     WHERE v.idPrenda = ? AND u.tipo = 'tienda' AND s.cantidad > 0
     ORDER BY u.idUbicacion, v.idVariante`,
    [p.idPrenda]
  )
  const disponibilidad = []
  for (const f of filas) {
    let tienda = disponibilidad.find((t) => t.idUbicacion === f.idUbicacion)
    if (!tienda) disponibilidad.push((tienda = { idUbicacion: f.idUbicacion, nombre: f.nombre, direccion: f.direccion, variantes: [] }))
    tienda.variantes.push({ talla: f.talla, color: f.color })
  }
  const [conTallas] = await conVariantes([p])
  res.json({ ...conTallas, disponibilidad })
})

export default router
