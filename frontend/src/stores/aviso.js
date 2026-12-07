import { reactive } from 'vue'

// Errores que ninguna vista atrapó (por ejemplo, el backend apagado al cargar una página).
export const avisoGlobal = reactive({ mensaje: '' })
