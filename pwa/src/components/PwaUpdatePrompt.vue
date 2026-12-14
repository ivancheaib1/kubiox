<template>
  <transition name="toast">
    <div v-if="needRefresh" class="pwa-toast" role="status">
      <span>Hay una versión nueva de Kubiox.</span>
      <button class="upd" :disabled="updating" @click="actualizar">{{ updating ? 'Actualizando…' : 'Actualizar' }}</button>
      <button class="dismiss" @click="needRefresh = false" aria-label="Descartar">✕</button>
    </div>
  </transition>
</template>

<script setup>
// Único registro del service worker (registerType 'prompt' en vite.config.js):
// detecta el SW nuevo con un chequeo periódico + al volver a la pestaña, pero
// NUNCA recarga sola — se avisa con el toast de arriba y el usuario decide
// cuándo actualizar (antes se recargaba sola, y con deploys frecuentes borraba
// lo que la persona estaba escribiendo justo en ese momento).
import { ref } from 'vue'
import { useRegisterSW } from 'virtual:pwa-register/vue'

const updating = ref(false)

// Actualizar: primero el camino normal (el SW nuevo toma el control y la app recarga sola). Si en
// pocos segundos no recargó — SW trabado, varias pestañas abiertas, etc. — se hace la actualización
// "a la fuerza": se desregistra el SW, se vacían las cachés y se recarga, así siempre se ve lo último.
function actualizar() {
  updating.value = true
  try { updateServiceWorker(true) } catch { /* sigue el plan B */ }
  setTimeout(actualizarAlaFuerza, 2500)
}
async function actualizarAlaFuerza() {
  try {
    const regs = (await navigator.serviceWorker?.getRegistrations?.()) || []
    await Promise.all(regs.map((r) => r.unregister()))
    if (window.caches) await Promise.all((await caches.keys()).map((k) => caches.delete(k)))
  } finally {
    location.reload()
  }
}

const { needRefresh, updateServiceWorker } = useRegisterSW({
  immediate: true,
  onRegisteredSW(_swUrl, registration) {
    if (!registration) return
    console.info('[pwa] service worker registrado; auto-update activo')
    const check = () => registration.update().catch(() => {})
    setTimeout(check, 8_000) // un chequeo temprano por si el deploy fue recién
    setInterval(check, 60_000)
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') check()
    })
  },
})
</script>

<style scoped>
.pwa-toast {
  position: fixed; left: 50%; bottom: 18px; transform: translateX(-50%);
  z-index: 200; display: flex; align-items: center; gap: 12px;
  background: #1e293b; color: #e2e8f0; border: 1px solid #334155;
  border-radius: 10px; padding: 10px 14px; font-size: 0.85rem;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.4);
}
.upd {
  background: #2563eb; color: #fff; border: none; border-radius: 7px;
  padding: 6px 12px; cursor: pointer; font-size: 0.8rem;
}
.upd:disabled { opacity: 0.7; cursor: default; }
.dismiss { background: none; border: none; color: #94a3b8; cursor: pointer; font-size: 0.9rem; }
.toast-enter-active, .toast-leave-active { transition: opacity 0.2s, transform 0.2s; }
.toast-enter-from, .toast-leave-to { opacity: 0; transform: translate3d(-50%, 12px, 0); }
</style>
