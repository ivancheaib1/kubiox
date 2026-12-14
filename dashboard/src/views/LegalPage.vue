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

    <main class="mx-auto max-w-3xl px-6 py-14 sm:py-20">
      <h1 class="text-4xl font-extrabold leading-[0.95] tracking-tight sm:text-6xl">{{ page.title }}</h1>
      <p class="mt-4 text-sm text-ink/50">Última actualización: {{ updated }}</p>

      <section v-for="s in page.sections" :key="s.h" class="mt-10">
        <h2 class="text-xl font-bold tracking-tight sm:text-2xl">{{ s.h }}</h2>
        <template v-for="(b, i) in s.body" :key="i">
          <ul v-if="Array.isArray(b)" class="mt-3 list-disc space-y-2 pl-5 text-ink/70">
            <li v-for="li in b" :key="li">{{ li }}</li>
          </ul>
          <p v-else class="mt-3 leading-relaxed text-ink/70">{{ b }}</p>
        </template>
      </section>

      <p class="mt-14 border-t border-ink/15 pt-6 text-sm text-ink/50">
        Ver también:
        <template v-for="(o, i) in others" :key="o.slug">
          <router-link :to="`/${o.slug}`" class="font-medium text-ink/70 underline-offset-2 hover:text-ink hover:underline">{{ o.title }}</router-link><span v-if="i < others.length - 1"> · </span>
        </template>
      </p>
    </main>

    <KxFooter />
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import KxFooter from '../components/landing/v2/KxFooter.vue'
import { LEGAL_BY_SLUG, LEGAL_PAGES, LEGAL_UPDATED } from '../content/legal.js'

const route = useRoute()
const page = computed(() => LEGAL_BY_SLUG[route.meta.legal])
const others = computed(() => LEGAL_PAGES.filter((p) => p.slug !== route.meta.legal))
const updated = LEGAL_UPDATED
</script>
