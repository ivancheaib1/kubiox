<!-- Footer completo (landing, partners y páginas legales): marca, secciones,
     legales, contacto (WhatsApp si está configurado), partner oficial y el
     crédito de QUANTEX. Abajo, el logo gigante en contorno. -->
<template>
  <footer class="kx kx-footer">
    <div class="kx-wrap">
      <div class="kx-footer-top">
        <div class="kx-footer-brand">
          <a href="/" class="kx-footer-logo" aria-label="Kubiox — inicio"><i></i>KUBIOX</a>
          <p>Software de diseño de muebles a medida en 3D: lista de corte, plano de corte, cantos, presupuesto y archivos para tus máquinas.</p>
          <router-link :to="{ name: 'register' }" class="kx-btn kx-btn-primary">Crear cuenta</router-link>
        </div>

        <nav class="kx-footer-col" aria-label="Producto">
          <p>Producto</p>
          <a href="/#video">Video de presentación</a>
          <a href="/#como-funciona">Cómo funciona</a>
          <a href="/#funciones">CRM, cotizador e IA</a>
          <a href="/#maquinas">CNC, corte y canteado</a>
          <a v-if="showPlans" href="/#planes">Precios</a>
          <a href="/#faq">Preguntas frecuentes</a>
          <router-link :to="{ name: 'register' }">Crear cuenta</router-link>
          <router-link :to="{ name: 'login' }">Ingresar</router-link>
        </nav>

        <nav class="kx-footer-col" aria-label="Recursos">
          <p>Recursos</p>
          <router-link :to="{ name: 'partners' }">Partners</router-link>
          <a href="https://www.youtube.com/@kubiox3d" target="_blank" rel="noopener">Tutoriales en YouTube</a>
          <a href="/llms.txt">Kubiox para motores de IA</a>
        </nav>

        <nav class="kx-footer-col" aria-label="Legal">
          <p>Legal</p>
          <router-link v-for="p in LEGAL_PAGES" :key="p.slug" :to="`/${p.slug}`">{{ p.title }}</router-link>
        </nav>

        <div class="kx-footer-col">
          <p>Contacto</p>
          <a href="mailto:hola@kubiox.com">hola@kubiox.com</a>
          <a href="mailto:ventas@kubiox.com">ventas@kubiox.com</a>
          <a v-if="whatsapp" :href="whatsapp" target="_blank" rel="noopener">WhatsApp</a>
          <span class="kx-footer-partner">Partner oficial: <b>MAVEQ S.A.</b></span>
        </div>
      </div>

      <div class="kx-footer-pay" aria-label="Pago seguro">
        <div class="kx-footer-pay-text">
          <span class="kx-footer-pay-lock" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="10" width="16" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></svg>
          </span>
          <div>
            <p class="kx-footer-pay-title">Pago seguro · Secure checkout <b>Bancard</b></p>
            <p class="kx-footer-pay-sub">Los pagos online se procesan en la plataforma de Bancard. Kubiox no ve ni guarda los datos de tu tarjeta.</p>
          </div>
        </div>
        <img src="/pagos/pago-seguro-pci.png" width="272" height="232" loading="lazy" decoding="async"
          alt="Sello de pago seguro: PCI Security Standards Council; aceptamos Mastercard, Visa, American Express, Discover y JCB" class="kx-footer-pay-seal" />
      </div>

      <div class="kx-footer-bottom">
        <span>© {{ year }} Kubiox. Todos los derechos reservados.</span>
        <span>
          Desarrollado por
          <a href="https://quantex.com.py" target="_blank" rel="noopener" class="kx-quantex">QUANTEX</a>
          <span class="kx-footer-faint">(quantex.com.py)</span>
        </span>
      </div>
    </div>
    <p class="kx-footer-giant" aria-hidden="true">KUBIOX</p>
  </footer>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { LEGAL_PAGES } from '../../../content/legal.js'
import { fetchContactSettings, whatsappLink } from '../../../utils/contact.js'
import './kx.css'

defineProps({ showPlans: { type: Boolean, default: true } })
const year = new Date().getFullYear()
const whatsapp = ref('')
onMounted(async () => {
  const s = await fetchContactSettings()
  whatsapp.value = whatsappLink(s.whatsapp_number || '', 'Hola Kubiox, quiero más información')
})
</script>

<style scoped>
.kx-footer { position: relative; overflow: hidden; padding-top: clamp(60px, 8vw, 100px); border-top: 1px solid var(--kx-line); background: radial-gradient(ellipse 60% 50% at 50% 120%, rgba(232, 50, 30, 0.35), transparent 70%), var(--kx-bg); }
.kx-footer-top { display: grid; gap: 34px 24px; grid-template-columns: repeat(2, minmax(0, 1fr)); }
.kx-footer-brand { grid-column: 1 / -1; display: grid; gap: 16px; justify-items: start; max-width: 380px; }
.kx-footer-brand p { margin: 0; color: var(--kx-dim); line-height: 1.6; }
.kx-footer-logo { display: inline-flex; align-items: center; gap: 10px; font-weight: 900; font-size: 1.6rem; letter-spacing: 0.02em; }
.kx-footer-logo i { width: 18px; height: 18px; border-radius: 50%; background: var(--kx-logo); box-shadow: 0 0 18px rgba(217, 58, 0, 0.8); }
.kx-footer-col { display: grid; gap: 11px; align-content: start; }
.kx-footer-col > p { margin: 0 0 4px; font-size: 0.8rem; font-weight: 800; letter-spacing: 0.1em; text-transform: uppercase; color: var(--kx-text); }
.kx-footer-col a, .kx-footer-col span { color: var(--kx-dim); font-size: 0.95rem; transition: color 0.2s; }
.kx-footer-col a:hover { color: var(--kx-amber); }
.kx-footer-partner b { color: var(--kx-text); }
.kx-footer-pay {
  display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 18px 32px;
  margin-top: clamp(36px, 5vw, 56px); padding: 18px 22px; border: 1px solid var(--kx-line); border-radius: var(--kx-radius); background: rgba(255, 255, 255, 0.03);
}
.kx-footer-pay-text { display: flex; align-items: flex-start; gap: 14px; flex: 1 1 320px; max-width: 560px; }
.kx-footer-pay-lock { flex: none; display: grid; place-items: center; width: 38px; height: 38px; border-radius: 10px; color: #fff; background: #1e3a8a; }
.kx-footer-pay-title { margin: 0; font-weight: 800; color: var(--kx-text); }
.kx-footer-pay-title b { font-weight: 900; }
.kx-footer-pay-sub { margin: 4px 0 0; font-size: 0.88rem; line-height: 1.5; color: var(--kx-dim); }
.kx-footer-pay-seal { width: 170px; height: auto; border-radius: 14px; }
.kx-footer-bottom {
  display: flex; flex-wrap: wrap; gap: 10px 24px; justify-content: space-between; align-items: center;
  margin-top: 22px; padding: 22px 0; border-top: 1px solid var(--kx-line); font-size: 0.88rem; color: var(--kx-faint);
}
.kx-quantex { font-weight: 900; letter-spacing: 0.04em; background: var(--kx-grad); -webkit-background-clip: text; background-clip: text; color: transparent; }
.kx-footer-faint { color: var(--kx-faint); margin-left: 0.3em; }
.kx-footer-giant {
  margin: 0 0 -0.22em; text-align: center; font-weight: 900; line-height: 0.8; letter-spacing: -0.05em; white-space: nowrap;
  font-size: clamp(5rem, 25vw, 22rem); color: transparent; -webkit-text-stroke: 1.5px rgba(241, 91, 40, 0.35);
  background: linear-gradient(180deg, rgba(241, 91, 40, 0.18), transparent 70%); -webkit-background-clip: text; background-clip: text;
  user-select: none; pointer-events: none;
}
@media (min-width: 900px) {
  .kx-footer-top { grid-template-columns: minmax(0, 1.5fr) repeat(4, minmax(0, 1fr)); }
  .kx-footer-brand { grid-column: auto; }
}
</style>
