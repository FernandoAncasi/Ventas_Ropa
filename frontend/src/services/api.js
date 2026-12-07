// Capa de acceso a la API REST del backend (Node.js + Express + MySQL).
// Cada función devuelve una Promise y lanza Error con el mensaje que envía el servidor,
// así las vistas solo muestran e.message.

import { leerSesion } from './sesion'

// En desarrollo Vite reenvía /api y /uploads al backend (ver vite.config.js).
const BASE = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '')

export const TIPOS_UBICACION = { tienda: 'Tienda', almacen: 'Almacén' }

function query(params = {}) {
  const limpio = Object.entries(params).filter(([, v]) => v !== '' && v !== null && v !== undefined)
  return limpio.length ? '?' + new URLSearchParams(limpio).toString() : ''
}

async function pedir(metodo, ruta, cuerpo) {
  const headers = {}
  const token = leerSesion()?.token
  if (token) headers.Authorization = `Bearer ${token}`

  let body
  if (cuerpo instanceof FormData) body = cuerpo
  else if (cuerpo !== undefined) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(cuerpo)
  }

  const sinConexion = 'No se pudo conectar con el servidor. Revisa que el backend esté encendido.'
  let respuesta
  try {
    respuesta = await fetch(`${BASE}/api${ruta}`, { method: metodo, headers, body })
  } catch {
    throw new Error(sinConexion)
  }

  const datos = respuesta.status === 204 ? null : await respuesta.json().catch(() => null)
  if (respuesta.status === 401 && token) window.dispatchEvent(new Event('sesion-vencida'))
  if (!respuesta.ok) {
    // Sin el JSON de error de la API, quien respondió fue el proxy: el backend no está disponible
    throw new Error(datos?.mensaje ?? (respuesta.status >= 500 ? sinConexion : `Error del servidor (${respuesta.status}).`))
  }
  return datos
}

const get = (ruta, params) => pedir('GET', ruta + query(params))
const post = (ruta, cuerpo) => pedir('POST', ruta, cuerpo)
const put = (ruta, cuerpo) => pedir('PUT', ruta, cuerpo)
const patch = (ruta, cuerpo) => pedir('PATCH', ruta, cuerpo)
const del = (ruta) => pedir('DELETE', ruta)

// Las imágenes llegan como rutas del servidor (/uploads/...)
const conImagen = (p) => (p?.imagen && p.imagen.startsWith('/') ? { ...p, imagen: BASE + p.imagen } : p)

/* ---------- Autenticación (CU01, CU02) ---------- */

export const auth = {
  iniciarSesion: (usuario, contrasena) => post('/auth/login', { usuario, contrasena })
}

/* ---------- Categorías ---------- */

export const categorias = {
  listar: () => get('/categorias')
}

/* ---------- Prendas (CU03, CU05) ---------- */

// GestionarPrenda: se envía como multipart para incluir el archivo de imagen
function formularioPrenda(datos, archivo) {
  const form = new FormData()
  for (const campo of ['codigo', 'nombre', 'descripcion', 'idCategoria', 'precioCompra', 'precioVenta']) {
    form.append(campo, datos[campo] ?? '')
  }
  if (archivo) form.append('imagen', archivo)
  return form
}

export const prendas = {
  listar: async (filtros = {}) => (await get('/prendas', { q: filtros.q })).map(conImagen),
  obtener: async (id) => conImagen(await get(`/prendas/${id}`)),
  crear: (datos, archivo) => post('/prendas', formularioPrenda(datos, archivo)),
  actualizar: (id, datos, archivo) => put(`/prendas/${id}`, formularioPrenda(datos, archivo)),
  cambiarEstado: (id, activo) => patch(`/prendas/${id}/estado`, { activo })
}

/* ---------- Variantes (CU04) ---------- */

export const variantes = {
  crear: ({ idPrenda, talla, color }) => post(`/prendas/${idPrenda}/variantes`, { talla, color }),
  eliminar: (idVariante) => del(`/variantes/${idVariante}`)
}

/* ---------- Ubicaciones (CU06) ---------- */

export const ubicaciones = {
  listar: ({ tipo } = {}) => get('/ubicaciones', { tipo }),
  obtener: (id) => get(`/ubicaciones/${id}`),
  crear: ({ nombre, direccion, tipo }) => post('/ubicaciones', { nombre, direccion, tipo }),
  actualizar: (id, { nombre, direccion, tipo }) => put(`/ubicaciones/${id}`, { nombre, direccion, tipo })
}

/* ---------- Stock (CU07, CU08) ---------- */

export const stock = {
  porPrenda: (idPrenda) => get(`/prendas/${idPrenda}/stock`),
  porUbicacion: (idUbicacion) => get(`/ubicaciones/${idUbicacion}/stock`),
  asignar: ({ idVariante, idUbicacion, cantidad }) => put('/stock', { idVariante, idUbicacion, cantidad })
}

/* ---------- Traspasos (CU09) ---------- */

export const traspasos = {
  listarPorPrenda: (idPrenda) => get(`/prendas/${idPrenda}/traspasos`),
  registrar: ({ idVariante, idOrigen, idDestino, cantidad }) => post('/traspasos', { idVariante, idOrigen, idDestino, cantidad })
}

/* ---------- Ventas (CU14, CU15, CU16, CU17) ---------- */

export const ventas = {
  listar: (filtros = {}) => get('/ventas', filtros),
  obtener: (id) => get(`/ventas/${id}`),
  registrar: ({ idUbicacion, items }) => post('/ventas', { idUbicacion, items }),
  anular: (id) => post(`/ventas/${id}/anular`)
}

/* ---------- Catálogo público (CU12, CU13) ---------- */

export const catalogo = {
  listar: async (filtros = {}) => (await get('/catalogo', filtros)).map(conImagen),
  detalle: async (id) => conImagen(await get(`/catalogo/${id}`)),
  filtros: () => get('/catalogo/filtros')
}

/* ---------- Reportes (CU10) ---------- */

export const reportes = {
  generar: ({ tipo, idUbicacion, desde, hasta }) => get(`/reportes/${tipo}`, { idUbicacion, desde, hasta })
}
