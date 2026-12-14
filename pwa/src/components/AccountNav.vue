<!-- Barra superior de las pantallas Proyectos / Clientes / Precios de la app: volver al
     editor y cambiar de sección. En la Interfaz Pro toma el estilo de la cinta del editor
     (marca, pestañas subrayadas y "Volver al editor" a la derecha). -->
<template>
  <header class="an" :class="{ pro: isPro }">
    <router-link v-if="!isPro" to="/" class="an-back">← Editor</router-link>
    <router-link v-else to="/" class="an-brand" title="Volver al editor"><span class="an-mark" aria-hidden="true"></span>Kubiox</router-link>
    <nav class="an-tabs" aria-label="Secciones">
      <router-link to="/proyectos" class="an-tab" active-class="on">{{ isPro ? 'PROYECTOS' : '📁 Proyectos' }}</router-link>
      <router-link to="/clientes" class="an-tab" active-class="on">{{ isPro ? 'CLIENTES' : '👥 Clientes' }}</router-link>
      <router-link to="/precios" class="an-tab" active-class="on">{{ isPro ? 'MATERIALES Y PRECIOS' : '💲 Materiales y precios' }}</router-link>
    </nav>
    <router-link v-if="isPro" to="/" class="an-editor">
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
      Volver al editor
    </router-link>
  </header>
</template>

<script setup>
import { computed } from 'vue'
import { useSettingsStore } from '../stores/settings'
const settings = useSettingsStore()
const isPro = computed(() => settings.uiMode === 'pro')
</script>

<style scoped>
.an {
  position: sticky; top: 0; z-index: 10;
  display: flex; align-items: center; gap: 12px;
  padding: 10px 16px; padding-top: max(10px, env(safe-area-inset-top));
  background: var(--su-panel); border-bottom: 1px solid var(--su-border);
}
.an-back { color: var(--su-accent); font-weight: 700; text-decoration: none; padding: 8px 4px; white-space: nowrap; }
.an-tabs { display: flex; gap: 6px; margin-left: auto; }
.an-tab {
  padding: 8px 14px; border-radius: 999px; text-decoration: none;
  color: var(--su-text-dim); background: var(--su-panel-2); font-weight: 600; font-size: 0.9rem;
  border: 1px solid var(--su-border);
}
.an-tab.on { color: var(--su-accent); background: var(--su-accent-soft); border-color: var(--su-accent); }
/* Interfaz Pro */
.an.pro { gap: 18px; padding: 0 14px; min-height: 44px; background: var(--pro-tabs); }
.an-brand { display: flex; align-items: center; gap: 8px; color: var(--su-text); font-weight: 700; text-decoration: none; }
.an-mark { width: 22px; height: 22px; border-radius: 7px; background: linear-gradient(135deg, #2b7fc4, #7c3aed); }
.an.pro .an-tabs { margin-left: 0; gap: 2px; align-self: stretch; overflow-x: auto; }
.an.pro .an-tab { display: flex; align-items: center; padding: 0 14px; border: 0; border-bottom: 2px solid transparent; border-radius: 0; background: none;
  font-size: 12px; letter-spacing: .06em; white-space: nowrap; }
.an.pro .an-tab.on { color: var(--su-text); border-bottom-color: var(--su-accent); background: none; }
.an-editor { display: flex; align-items: center; gap: 6px; margin-left: auto; height: 30px; padding: 0 12px; border-radius: 6px; background: var(--su-accent);
  color: var(--pro-on-accent, #fff); font-size: 12.5px; font-weight: 700; text-decoration: none; white-space: nowrap; }
</style>
