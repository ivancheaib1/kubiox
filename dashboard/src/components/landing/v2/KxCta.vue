<!-- Cierre: llamada grande a registrarse, sobre una foto de cocina desenfocada. -->
<template>
  <section class="kx-cta-sec" aria-labelledby="kx-cta-title">
    <div class="kx-wrap">
      <div class="kx-cta kx-photo" data-tilt="3" data-scroll data-start="1" data-span="0.8">
        <img class="bg" :src="IMG.cocina" alt="" loading="lazy" />
        <div class="kx-cta-body">
          <h2 id="kx-cta-title" class="kx-h2">tu próximo mueble,<br /><span class="kx-grad kx-it">listo para cortar</span></h2>
          <p class="kx-lead">Creá tu cuenta y diseñá tu primer mueble hoy.</p>
          <div class="kx-cta-actions">
            <router-link :to="{ name: 'register' }" class="kx-btn kx-btn-primary">Crear cuenta</router-link>
            <a href="#video" class="kx-btn kx-btn-ghost">Ver el video</a>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup>
import { IMG } from '../../../content/landing.js'
</script>

<style scoped>
.kx-cta-sec { padding: 0 0 clamp(70px, 10vw, 130px); }
.kx-cta { min-height: clamp(380px, 46vw, 520px); display: grid; place-items: center; text-align: center; scale: calc(0.92 + var(--p, 1) * 0.08); }
.kx-cta::after { background: radial-gradient(ellipse at center, rgba(13, 11, 10, 0.35), rgba(13, 11, 10, 0.85)), radial-gradient(600px circle at var(--gx, 50%) var(--gy, 50%), rgba(241, 91, 40, 0.35), transparent 50%); }
.kx-cta-body { display: grid; gap: 20px; justify-items: center; padding: clamp(28px, 5vw, 60px) clamp(18px, 4vw, 40px); max-width: 860px; }
.kx-cta-actions { display: flex; flex-wrap: wrap; gap: 12px; justify-content: center; }
</style>
