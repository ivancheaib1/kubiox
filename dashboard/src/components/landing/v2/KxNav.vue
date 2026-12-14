<!-- Barra superior: logo, secciones, Ingresar y "Crear cuenta". Se vuelve
     translúcida al hacer scroll; en el celular, menú desplegable. -->
<template>
  <header class="kx-nav" :class="{ solid: scrolled || open }">
    <div class="kx-wrap kx-nav-row">
      <a href="/" class="kx-logo" aria-label="Kubiox — inicio"><i></i>KUBIOX</a>

      <nav class="kx-nav-links" aria-label="Secciones">
        <a v-for="l in links" :key="l.href" :href="l.href">{{ l.label }}</a>
      </nav>

      <div class="kx-nav-cta">
        <template v-if="auth.isLoggedIn">
          <router-link :to="{ name: 'my-dashboard' }" class="kx-btn kx-btn-primary kx-btn-sm">Ir a mi panel</router-link>
        </template>
        <template v-else>
          <router-link :to="{ name: 'login' }" class="kx-nav-login">Ingresar</router-link>
          <router-link :to="{ name: 'register' }" class="kx-btn kx-btn-primary kx-btn-sm">Crear cuenta</router-link>
        </template>
        <button type="button" class="kx-burger" :aria-expanded="open" aria-controls="kx-menu" aria-label="Menú" @click="open = !open">
          <span></span><span></span>
        </button>
      </div>
    </div>
    <div id="kx-menu" class="kx-menu" :class="{ open }">
      <a v-for="l in links" :key="l.href" :href="l.href" @click="open = false">{{ l.label }}</a>
      <router-link v-if="!auth.isLoggedIn" :to="{ name: 'login' }" @click="open = false">Ingresar</router-link>
    </div>
  </header>
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { useAuthStore } from '../../../stores/auth'

const props = defineProps({ showPlans: { type: Boolean, default: true } })
const auth = useAuthStore()
const open = ref(false)
const scrolled = ref(false)
const links = computed(() => [
  { href: '#como-funciona', label: 'Cómo funciona' },
  { href: '#funciones', label: 'Funciones' },
  { href: '#maquinas', label: 'CNC' },
  { href: '#partners', label: 'Partners' },
  ...(props.showPlans ? [{ href: '#planes', label: 'Precios' }] : []),
  { href: '#faq', label: 'Preguntas' }
])
const onScroll = () => { scrolled.value = window.scrollY > 24 }
onMounted(() => { onScroll(); window.addEventListener('scroll', onScroll, { passive: true }) })
onBeforeUnmount(() => window.removeEventListener('scroll', onScroll))
</script>

<style scoped>
/* Fondo siempre presente (más legible sobre el hero); al hacer scroll se vuelve más opaco */
.kx-nav { position: fixed; inset: 0 0 auto 0; z-index: 50; transition: background-color 0.3s, border-color 0.3s; background: rgba(13, 11, 10, 0.6); backdrop-filter: blur(16px) saturate(1.4); -webkit-backdrop-filter: blur(16px) saturate(1.4); border-bottom: 1px solid rgba(255, 255, 255, 0.06); }
.kx-nav.solid { background: rgba(13, 11, 10, 0.94); backdrop-filter: blur(16px) saturate(1.4); -webkit-backdrop-filter: blur(16px) saturate(1.4); border-color: var(--kx-line); }
.kx-nav-row { display: flex; align-items: center; justify-content: space-between; gap: 16px; height: 72px; }
.kx-logo { display: inline-flex; align-items: center; gap: 9px; font-weight: 900; font-size: 1.3rem; letter-spacing: 0.02em; }
.kx-logo i { width: 14px; height: 14px; border-radius: 50%; background: var(--kx-logo); }
.kx-nav-links { display: none; gap: 2px; }
.kx-nav-links a { white-space: nowrap; padding: 8px 14px; border-radius: 999px; font-weight: 600; font-size: 0.95rem; color: rgba(246, 241, 236, 0.9); transition: color 0.2s, background-color 0.2s; }
.kx-nav-links a:hover { color: #fff; background: rgba(255, 255, 255, 0.1); }
.kx-nav-cta { display: flex; align-items: center; gap: 10px; }
.kx-nav-login { display: none; font-weight: 700; color: var(--kx-text); padding: 8px 14px; border-radius: 999px; border: 1px solid rgba(255, 255, 255, 0.22); }
.kx-nav-login:hover { background: rgba(255, 255, 255, 0.08); }
.kx-btn-sm { min-height: 42px; padding: 0 18px; font-size: 0.92rem; }
.kx-burger { width: 42px; height: 42px; border-radius: 50%; border: 1px solid var(--kx-line); background: rgba(255, 255, 255, 0.05); display: inline-flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; cursor: pointer; }
.kx-burger span { width: 18px; height: 2px; background: var(--kx-text); border-radius: 2px; transition: transform 0.3s; }
.kx-burger[aria-expanded='true'] span:first-child { transform: translateY(4px) rotate(45deg); }
.kx-burger[aria-expanded='true'] span:last-child { transform: translateY(-4px) rotate(-45deg); }
.kx-menu { display: grid; overflow: hidden; max-height: 0; transition: max-height 0.4s ease; padding: 0 16px; }
.kx-menu.open { max-height: 420px; padding-bottom: 14px; }
.kx-menu a { padding: 14px 6px; font-size: 1.05rem; font-weight: 600; color: var(--kx-text); border-top: 1px solid var(--kx-line); }
@media (min-width: 1080px) {
  .kx-nav-links { display: flex; }
  .kx-nav-login { display: inline-block; }
  .kx-burger, .kx-menu { display: none; }
}
@media (max-width: 380px) { .kx-btn-sm { padding: 0 14px; } .kx-logo { font-size: 1.15rem; } }
</style>
