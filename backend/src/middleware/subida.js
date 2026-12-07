import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import multer from 'multer'
import { invalido } from '../errores.js'

export const CARPETA_UPLOADS = path.resolve(import.meta.dirname, '../../uploads')
const CARPETA_PRENDAS = path.join(CARPETA_UPLOADS, 'prendas')
fs.mkdirSync(CARPETA_PRENDAS, { recursive: true })

const EXTENSIONES = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif' }

// «file upload» Imagen de la prenda: máximo 2 MB, solo imágenes.
export const subirImagen = multer({
  storage: multer.diskStorage({
    destination: CARPETA_PRENDAS,
    filename: (_req, archivo, cb) => cb(null, crypto.randomUUID() + EXTENSIONES[archivo.mimetype])
  }),
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (_req, archivo, cb) =>
    EXTENSIONES[archivo.mimetype] ? cb(null, true) : cb(invalido('La imagen debe ser JPG, PNG, WEBP o GIF.'))
}).single('imagen')

export const rutaPublica = (archivo) => `/uploads/prendas/${archivo.filename}`

// Borra una imagen subida que ya no se usa (no toca las imágenes de ejemplo).
export function borrarImagen(rutaPublicaImagen) {
  if (!rutaPublicaImagen?.startsWith('/uploads/prendas/')) return
  fs.rm(path.join(CARPETA_PRENDAS, path.basename(rutaPublicaImagen)), { force: true }, () => {})
}
