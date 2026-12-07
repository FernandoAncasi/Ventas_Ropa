import mysql from 'mysql2/promise'
import { config } from './config.js'

export const pool = mysql.createPool({
  ...config.db,
  waitForConnections: true,
  connectionLimit: 10,
  decimalNumbers: true, // DECIMAL llega como número, no como texto
  dateStrings: true // DATE/DATETIME llegan como 'YYYY-MM-DD HH:MM:SS'
})

export async function consultar(sql, params = []) {
  const [filas] = await pool.query(sql, params)
  return filas
}

// Ejecuta fn dentro de una transacción; si lanza, se revierte todo.
export async function transaccion(fn) {
  const conn = await pool.getConnection()
  try {
    await conn.beginTransaction()
    const resultado = await fn(conn)
    await conn.commit()
    return resultado
  } catch (e) {
    await conn.rollback()
    throw e
  } finally {
    conn.release()
  }
}
