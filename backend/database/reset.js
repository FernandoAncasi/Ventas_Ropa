// Crea (o vuelve a crear) la base de datos con el esquema y los datos de ejemplo.
// Uso: npm run db:reset   — BORRA todas las tablas de DB_NAME y las vuelve a llenar.
import fs from 'node:fs'
import path from 'node:path'
import bcrypt from 'bcryptjs'
import mysql from 'mysql2/promise'
import { config } from '../src/config.js'
import { CARPETA_UPLOADS } from '../src/middleware/subida.js'

const { database, ...conexion } = config.db
if (!/^\w+$/.test(database)) throw new Error(`DB_NAME no válido: ${database}`)

function imagenSvg(fondo, prenda) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">
  <rect width="200" height="200" fill="${fondo}"/>
  <path d="M72 38 L48 50 L24 78 L44 98 L60 88 L60 168 L140 168 L140 88 L156 98 L176 78 L152 50 L128 38 Q100 58 72 38 Z"
    fill="${prenda}" stroke="rgba(0,0,0,.15)" stroke-width="2"/>
</svg>`
}

function fechaHace(dias, hora = 11) {
  const d = new Date()
  d.setDate(d.getDate() - dias)
  d.setHours(hora, 0, 0, 0)
  return d
}

const categorias = ['Chaquetas', 'Polos', 'Otros']

const ubicaciones = [
  ['Tienda Mercado Campero', 'Mercado Campero', 'tienda'],
  ['Tienda Super Feria', 'Super Feria (feria ambulante)', 'tienda'],
  ['Almacén principal', 'Depósito del negocio', 'almacen']
]

// [código, nombre, descripción, idCategoria, compra, venta, fondo, color, activo]
const prendas = [
  ['CHA-001', 'Chaqueta de cuero sintético', 'Chaqueta con cierre metálico y forro interior.', 1, 180, 320, '#f7f7f5', '#1a1a1a', 1],
  ['CHA-002', 'Chaqueta jean clásica', 'Chaqueta de mezclilla con botones y bolsillos al pecho.', 1, 120, 220, '#ebf4ff', '#2b6cb0', 1],
  ['CHA-003', 'Chaqueta polar', 'Chaqueta abrigada de tela polar, ideal para el frío.', 1, 90, 170, '#f0fff4', '#2f855a', 1],
  ['POL-001', 'Polo básico algodón', 'Polo de algodón peinado, corte recto y cuello redondo.', 2, 35, 60, '#eef2f7', '#2d3748', 1],
  ['POL-002', 'Polo oversize estampado', 'Polo holgado con estampado frontal.', 2, 45, 85, '#fdf2f2', '#c53030', 1],
  ['OTR-001', 'Jean slim azul', 'Pantalón jean de mezclilla elástica, corte slim.', 3, 90, 160, '#e6effa', '#2a4365', 1],
  ['CHA-004', 'Chaqueta rompevientos', 'Modelo de temporada pasada.', 1, 120, 200, '#fffaf0', '#c05621', 0]
]

// [idPrenda, talla, color]
const variantes = [
  [1, 'M', 'Negro'], [1, 'L', 'Negro'], [1, 'L', 'Marrón'],
  [2, 'S', 'Azul'], [2, 'M', 'Azul'], [2, 'L', 'Azul'],
  [3, 'M', 'Verde'], [3, 'L', 'Gris'],
  [4, 'S', 'Negro'], [4, 'M', 'Negro'], [4, 'M', 'Blanco'], [4, 'L', 'Blanco'],
  [5, 'M', 'Rojo'], [5, 'L', 'Rojo'],
  [6, 'M', 'Azul'], [6, 'L', 'Azul'],
  [7, 'M', 'Naranja']
]

// [idVariante, idUbicacion, cantidad] — 1 Mercado Campero, 2 Super Feria, 3 Almacén
const stock = [
  [1, 1, 2], [1, 3, 6], [2, 2, 3], [2, 3, 4], [3, 1, 1],
  [4, 1, 3], [5, 1, 4], [5, 2, 2], [5, 3, 8], [6, 2, 3],
  [7, 1, 2], [7, 3, 5], [8, 2, 2],
  [9, 1, 8], [9, 3, 20], [10, 1, 6], [10, 2, 5], [10, 3, 15], [11, 2, 6], [12, 1, 4], [12, 3, 10],
  [13, 1, 5], [13, 2, 4], [14, 2, 3], [14, 3, 6],
  [15, 1, 4], [15, 2, 3], [16, 3, 8],
  [17, 3, 2]
]

// [idVariante, origen, destino, cantidad, hace cuántos días]
const traspasos = [
  [10, 3, 1, 6, 20],
  [5, 3, 2, 2, 12],
  [13, 1, 2, 2, 5]
]

// [idUbicacion (solo tiendas), hace cuántos días, ítems [idVariante, cantidad], estado]
const ventas = [
  [1, 40, [[9, 2], [15, 1]], 'vigente'], [2, 35, [[13, 1]], 'vigente'], [1, 28, [[1, 1], [10, 1]], 'vigente'],
  [1, 21, [[12, 2]], 'vigente'], [2, 18, [[14, 1], [6, 1]], 'vigente'], [2, 12, [[11, 1], [5, 1]], 'vigente'],
  [1, 9, [[9, 3]], 'vigente'], [2, 6, [[2, 1]], 'anulada'], [1, 4, [[4, 1], [10, 1]], 'vigente'],
  [2, 2, [[15, 1], [10, 2]], 'vigente'], [1, 1, [[7, 1]], 'vigente']
]

async function main() {
  const conn = await mysql.createConnection({ ...conexion, multipleStatements: true })
  await conn.query(`CREATE DATABASE IF NOT EXISTS \`${database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`)
  await conn.query(`USE \`${database}\``)
  await conn.query(fs.readFileSync(path.join(import.meta.dirname, 'schema.sql'), 'utf8'))

  // RNF01: contraseña cifrada con bcrypt
  await conn.query('INSERT INTO usuario (nombre, usuario, contrasena, rol) VALUES (?, ?, ?, ?)', [
    'Dueño',
    'admin',
    await bcrypt.hash('admin123', 10),
    'dueno'
  ])
  await conn.query('INSERT INTO categoria (nombre) VALUES ?', [categorias.map((c) => [c])])
  await conn.query('INSERT INTO ubicacion (nombre, direccion, tipo) VALUES ?', [ubicaciones])

  const carpetaSeed = path.join(CARPETA_UPLOADS, 'seed')
  fs.mkdirSync(carpetaSeed, { recursive: true })
  const filasPrenda = prendas.map(([codigo, nombre, descripcion, idCategoria, compra, venta, fondo, color, activo]) => {
    const archivo = `${codigo.toLowerCase()}.svg`
    fs.writeFileSync(path.join(carpetaSeed, archivo), imagenSvg(fondo, color))
    return [codigo, nombre, descripcion, idCategoria, compra, venta, `/uploads/seed/${archivo}`, activo]
  })
  await conn.query(
    'INSERT INTO prenda (codigo, nombre, descripcion, idCategoria, precioCompra, precioVenta, imagen, activo) VALUES ?',
    [filasPrenda]
  )
  await conn.query('INSERT INTO variante (idPrenda, talla, color) VALUES ?', [variantes])
  await conn.query('INSERT INTO stock (idVariante, idUbicacion, cantidad) VALUES ?', [stock])
  await conn.query('INSERT INTO traspaso (idVariante, idOrigen, idDestino, cantidad, fecha) VALUES ?', [
    traspasos.map(([v, o, d, c, dias]) => [v, o, d, c, fechaHace(dias, 9)])
  ])

  const precioVenta = (idVariante) => prendas[variantes[idVariante - 1][0] - 1][5]
  for (const [idUbicacion, dias, items, estado] of ventas) {
    const total = items.reduce((n, [v, c]) => n + precioVenta(v) * c, 0)
    const [r] = await conn.query('INSERT INTO venta (idUbicacion, idUsuario, fecha, total, estado) VALUES (?, 1, ?, ?, ?)', [
      idUbicacion,
      fechaHace(dias),
      total,
      estado
    ])
    await conn.query('INSERT INTO detalle_venta (idVenta, idVariante, cantidad, precioUnitario, subtotal) VALUES ?', [
      items.map(([v, c]) => [r.insertId, v, c, precioVenta(v), precioVenta(v) * c])
    ])
  }

  await conn.end()
  console.log(`Base "${database}" lista con datos de ejemplo. Usuario: admin / contraseña: admin123`)
}

main().catch((e) => {
  console.error('No se pudo preparar la base de datos:', e.message)
  process.exit(1)
})
