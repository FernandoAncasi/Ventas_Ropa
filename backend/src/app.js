import express from 'express'
import cors from 'cors'
import { config } from './config.js'
import { consultar } from './db.js'
import { manejarErrores, noEncontrado } from './errores.js'
import { requiereSesion } from './middleware/auth.js'
import { CARPETA_UPLOADS } from './middleware/subida.js'
import rutasAuth from './routes/auth.js'
import rutasCatalogo from './routes/catalogo.js'
import rutasPrendas, { rutasVariantes } from './routes/prendas.js'
import rutasUbicaciones from './routes/ubicaciones.js'
import rutasStock from './routes/stock.js'
import rutasTraspasos from './routes/traspasos.js'
import rutasVentas from './routes/ventas.js'
import rutasReportes from './routes/reportes.js'

export const app = express()

app.use(cors({ origin: config.frontendUrl }))
app.use(express.json({ limit: '1mb' }))
app.use('/uploads', express.static(CARPETA_UPLOADS, { maxAge: '7d' }))

app.get('/api/salud', async (_req, res) => {
  await consultar('SELECT 1')
  res.json({ ok: true })
})

// Rutas públicas: catálogo del cliente e inicio de sesión
app.use('/api/auth', rutasAuth)
app.use('/api/catalogo', rutasCatalogo)

// Rutas del dueño: requieren sesión (RF03)
app.get('/api/categorias', requiereSesion, async (_req, res) => {
  res.json(await consultar('SELECT * FROM categoria ORDER BY nombre'))
})
app.use('/api/prendas', requiereSesion, rutasPrendas)
app.use('/api/variantes', requiereSesion, rutasVariantes)
app.use('/api/ubicaciones', requiereSesion, rutasUbicaciones)
app.use('/api/stock', requiereSesion, rutasStock)
app.use('/api/traspasos', requiereSesion, rutasTraspasos)
app.use('/api/ventas', requiereSesion, rutasVentas)
app.use('/api/reportes', requiereSesion, rutasReportes)

app.use('/api', () => {
  throw noEncontrado('Ruta no encontrada.')
})

app.use(manejarErrores)
