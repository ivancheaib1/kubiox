<template>
  <div ref="root" class="kx">
    <KxNav :show-plans="showPlans" />
    <main>
      <KxHero />
      <KxVideo />
      <KxPartners />
      <KxPain />
      <KxFeatures />
      <KxMachines />
      <KxExperts />
      <KxPlans v-if="showPlans" />
      <KxFaq />
      <KxCta />
    </main>
    <KxFooter :show-plans="showPlans" />
  </div>
</template>

<script setup>
// Landing (kubiox.com), v2: oscura, con el mueble 3D arriba, video, partners
// oficiales, del diseño a la máquina, expertos, precios, preguntas y footer.
// Las animaciones de scroll/hover las maneja useScrollFx (sin librerías).
import { ref, onMounted } from 'vue'
import axios from 'axios'
import { useScrollFx } from '../composables/useScrollFx.js'
import '../components/landing/v2/kx.css'
import KxNav from '../components/landing/v2/KxNav.vue'
import KxHero from '../components/landing/v2/KxHero.vue'
import KxVideo from '../components/landing/v2/KxVideo.vue'
import KxPartners from '../components/landing/v2/KxPartners.vue'
import KxPain from '../components/landing/v2/KxPain.vue'
import KxFeatures from '../components/landing/v2/KxFeatures.vue'
import KxMachines from '../components/landing/v2/KxMachines.vue'
import KxExperts from '../components/landing/v2/KxExperts.vue'
import KxPlans from '../components/landing/v2/KxPlans.vue'
import KxFaq from '../components/landing/v2/KxFaq.vue'
import KxCta from '../components/landing/v2/KxCta.vue'
import KxFooter from '../components/landing/v2/KxFooter.vue'

const root = ref(null)
useScrollFx(root)

// Precios (sección y link del menú/footer) solo si hay al menos un plan con
// "Mostrar en landing" — el control es por plan desde el panel.
const showPlans = ref(true)
onMounted(async () => {
  try {
    const { data } = await axios.get('/api/v1/subscriptions/plans')
    showPlans.value = data.some((p) => p.show_on_landing)
  } catch { /* se muestra igual */ }
})
</script>
