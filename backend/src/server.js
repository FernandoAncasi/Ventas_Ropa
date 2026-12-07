import { app } from './app.js'
import { config } from './config.js'
import { pool } from './db.js'

app.listen(config.puerto, async () => {
  console.log(`API escuchando en http://localhost:${config.puerto}`)
  try {
    await pool.query('SELECT 1')
    console.log(`Conectado a MySQL: ${config.db.user}@${config.db.host}:${config.db.port}/${config.db.database}`)
  } catch (e) {
    console.error(`⚠ No se pudo conectar a MySQL (${e.code ?? e.message}). Revisa los datos de backend/.env y ejecuta "npm run db:reset".`)
  }
})
