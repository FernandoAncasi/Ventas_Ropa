// Configuración leída de las variables de entorno (.env, ver .env.example).
export const config = {
  puerto: Number(process.env.PORT ?? 3000),
  db: {
    host: process.env.DB_HOST ?? 'localhost',
    port: Number(process.env.DB_PORT ?? 3306),
    user: process.env.DB_USER ?? 'root',
    password: process.env.DB_PASSWORD ?? '',
    database: process.env.DB_NAME ?? 'venta_ropa'
  },
  jwt: {
    secreto: process.env.JWT_SECRET ?? '',
    expira: process.env.JWT_EXPIRA ?? '8h'
  },
  frontendUrl: process.env.FRONTEND_URL ?? 'http://localhost:5173'
}

if (!config.jwt.secreto || config.jwt.secreto === 'cambia-esta-clave') {
  console.warn('⚠ JWT_SECRET no está configurado en .env; usa una cadena larga y aleatoria.')
  config.jwt.secreto ||= 'solo-para-desarrollo'
}
