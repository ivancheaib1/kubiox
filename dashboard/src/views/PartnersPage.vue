<!-- /partners: las empresas con las que Kubiox trabaja directamente (placas,
     cortes, herrajes, accesorios). Pre-generada (scripts/prerender.mjs) con el
     texto; los logos se cargan en el navegador desde /api/v1/partners. -->
<template>
  <div class="landing min-h-screen bg-paper text-ink antialiased">
    <nav class="sticky top-0 z-20 border-b border-ink/10 bg-paper/90 backdrop-blur">
      <div class="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
        <router-link :to="{ name: 'landing' }" class="flex items-center gap-2 text-lg font-bold tracking-tight">
          <span class="relative h-5 w-5 overflow-hidden rounded-full bg-accent-500">
            <span class="absolute inset-x-0 bottom-0 h-1/2 bg-accent-600"></span>
          </span>
          Kubiox
        </router-link>
        <router-link :to="{ name: 'landing' }" class="text-sm font-medium text-ink/70 hover:text-ink">← Volver al inicio</router-link>
      </div>
    </nav>

    <main class="mx-auto max-w-6xl px-6 py-14 sm:py-20">
      <p class="text-xs font-bold uppercase tracking-widest text-ink/40">Partners</p>
      <h1 class="mt-2 text-4xl font-extrabold leading-[0.95] tracking-tight sm:text-6xl">Trabajamos directamente<br />con ellos</h1>
      <p class="mt-6 max-w-2xl text-lg text-ink/60">
        Vendedores de placas, servicios de corte, herrajes y accesorios con los que Kubiox trabaja codo a codo.
        La idea: que diseñes en Kubiox y le mandes tus cortes a tu proveedor en el formato que él necesita, sin pasar nada a mano.
      </p>

      <p v-if="loaded && !partners.length" class="mt-12 text-ink/50">Muy pronto vas a ver acá a nuestros partners.</p>

      <template v-for="g in groups" :key="g.label">
        <h2 class="mt-14 text-xl font-extrabold tracking-tight">{{ g.label }}</h2>
        <div class="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <article v-for="p in g.items" :key="p.id" class="flex flex-col border border-ink/10 bg-white">
            <div class="flex h-36 items-center justify-center border-b border-ink/10 p-6">
              <img v-if="p.logo_url" :src="p.logo_url" :alt="p.name" class="max-h-full max-w-full object-contain" loading="lazy" />
              <span v-else class="text-2xl font-extrabold">{{ p.name }}</span>
            </div>
            <div class="flex flex-1 flex-col gap-2 p-5">
              <h3 class="text-lg font-bold">{{ p.name }}</h3>
              <p v-if="(p.category_labels || []).length > 1" class="flex flex-wrap gap-1">
                <span v-for="l in p.category_labels" :key="l" class="rounded-full bg-ink/5 px-2 py-0.5 text-xs font-semibold text-ink/60">{{ l }}</span>
              </p>
              <p v-if="p.description" class="flex-1 text-sm text-ink/60">{{ p.description }}</p>
              <a v-if="p.url" :href="p.url" target="_blank" rel="noopener" class="k-link mt-2 self-start text-sm">Visitar sitio →</a>
            </div>
          </article>
        </div>
      </template>

      <section class="mt-20 border-t border-ink/15 pt-10">
        <h2 class="text-2xl font-extrabold tracking-tight">¿Vendés placas, cortás a medida o tenés herrajes?</h2>
        <p class="mt-3 max-w-2xl text-ink/60">Sumate como partner: los carpinteros que diseñan con Kubiox pueden comprarte y mandarte sus cortes directo.</p>
        <a href="mailto:ventas@kubiox.com?subject=Quiero%20ser%20partner%20de%20Kubiox" class="k-btn-primary mt-6">Quiero ser partner</a>
      </section>
    </main>

    <KxFooter />
  </div>
</template>

<script setup>
import { computed, onMounted } from 'vue'
import KxFooter from '../components/landing/v2/KxFooter.vue'
import { usePartners } from '../composables/usePartners.js'

const { partners, loaded, load } = usePartners()
const groups = computed(() => {
  const by = new Map()
  for (const p of partners.value) {
    if (!by.has(p.category_label)) by.set(p.category_label, [])
    by.get(p.category_label).push(p)
  }
  return [...by.entries()].map(([label, items]) => ({ label, items }))
})
onMounted(load)
</script>
