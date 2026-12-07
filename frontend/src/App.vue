<script setup>
import { avisoGlobal } from '@/stores/aviso'
</script>

<template>
  <div v-if="avisoGlobal.mensaje" class="aviso aviso-error aviso-global" role="alert">
    <span>{{ avisoGlobal.mensaje }}</span>
    <button class="btn btn-chico" @click="avisoGlobal.mensaje = ''">Cerrar</button>
  </div>
  <RouterView />
</template>

<style scoped>
.aviso-global {
  position: fixed; left: 50%; bottom: 16px; transform: translateX(-50%); z-index: 50;
  width: min(560px, calc(100% - 32px)); display: flex; align-items: center; justify-content: space-between; gap: 12px;
  box-shadow: var(--shadow);
}
</style>
