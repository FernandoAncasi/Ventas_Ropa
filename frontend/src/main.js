import { createApp } from 'vue'
import App from './App.vue'
import router from './router'
import { cerrarSesion } from './stores/auth'
import { avisoGlobal } from './stores/aviso'
import './assets/style.css'

let sesionVencida = false

// El backend respondió 401 a una petición con token: la sesión expiró
window.addEventListener('sesion-vencida', () => {
  sesionVencida = true
  cerrarSesion()
  const actual = router.currentRoute.value
  if (actual.name !== 'login') router.push({ name: 'login', query: { redirect: actual.fullPath } })
})

router.afterEach(() => {
  sesionVencida = false
  avisoGlobal.mensaje = ''
})

const app = createApp(App)

// Errores no atrapados en las vistas: se muestran como aviso en vez de dejar la página vacía
app.config.errorHandler = (err) => {
  if (sesionVencida) return
  console.error(err)
  avisoGlobal.mensaje = err?.message || 'Ocurrió un error inesperado.'
}

app.use(router).mount('#app')
