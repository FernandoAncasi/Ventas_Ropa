import { Router } from 'express'
import { consultar } from '../db.js'
import { conflicto, invalido, noEncontrado, texto } from '../errores.js'
import { filaStock, SQL_STOCK } from './stock.js'

const router = Router()
const TIPOS = ['tienda', 'almacen']

function leerDatos(body = {}) {
  const tipo = body.tipo
  if (!TIPOS.includes(tipo)) throw invalido('Elige si la ubicación es tienda o almacén.')
  return {
    nombre: texto(body.nombre, 'El nombre', { max: 60 }),
    direccion: texto(body.direccion, 'La dirección', { max: 120 }),
    tipo
  }
}

async function buscar(id) {
  const [u] = await consultar('SELECT * FROM ubicacion WHERE idUbicacion = ?', [id])
  if (!u) throw noEncontrado('La ubicación no existe.')
  return u
}

// «index» ListaUbicaciones; ?tipo=tienda para elegir dónde se vende
router.get('/', async (req, res) => {
  const tipo = TIPOS.includes(req.query.tipo) ? req.query.tipo : null
  const filas = await consultar(
    `SELECT u.*, COALESCE(SUM(s.cantidad), 0) AS unidades
     FROM ubicacion u LEFT JOIN stock s ON s.idUbicacion = u.idUbicacion
     WHERE ? IS NULL OR u.tipo = ?
     GROUP BY u.idUbicacion
     ORDER BY u.tipo, u.idUbicacion`,
    [tipo, tipo]
  )
  res.json(filas.map((u) => ({ ...u, unidades: Number(u.unidades) })))
})

router.get('/:id', async (req, res) => {
  res.json(await buscar(req.params.id))
})

// CU06 – Gestionar ubicaciones
router.post('/', async (req, res) => {
  const datos = leerDatos(req.body)
  const r = await consultar('INSERT INTO ubicacion SET ?', [datos])
  res.status(201).json({ idUbicacion: r.insertId, ...datos })
})

router.put('/:id', async (req, res) => {
  const u = await buscar(req.params.id)
  const datos = leerDatos(req.body)
  if (u.tipo === 'tienda' && datos.tipo === 'almacen') {
    const [venta] = await consultar('SELECT 1 FROM venta WHERE idUbicacion = ? LIMIT 1', [u.idUbicacion])
    if (venta) throw conflicto('Esta tienda ya tiene ventas registradas; no puede pasar a ser almacén.')
  }
  await consultar('UPDATE ubicacion SET ? WHERE idUbicacion = ?', [datos, u.idUbicacion])
  res.json({ ...u, ...datos })
})

// «navigation class» Ubicacion: sus existencias
router.get('/:id/stock', async (req, res) => {
  await buscar(req.params.id)
  const filas = await consultar(`${SQL_STOCK} WHERE s.idUbicacion = ? ORDER BY p.codigo, v.talla`, [req.params.id])
  res.json(filas.map(filaStock))
})

export default router
