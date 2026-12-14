<!-- Lista de carpinteros para "No tengo carpintero" (CarpenterPrompt): los que cargó
     Kubiox en Admin → Planes, cada uno con su botón de WhatsApp y el mensaje ya
     armado; abajo, el WhatsApp general de Kubiox. Si no hay ninguno cargado,
     ofrece escribir por correo para que nadie quede sin opción. -->
<template>
  <div class="cl">
    <a v-for="(c, i) in list" :key="i" class="cl-row" :href="wa(c.whatsapp)" target="_blank" rel="noopener">
      <span class="cl-who"><b>{{ c.name || 'Carpintero' }}</b><small v-if="c.city">{{ c.city }}</small></span>
      <span class="cl-wa">WhatsApp</span>
    </a>
    <a v-if="general" class="cl-row cl-general" :href="wa(general)" target="_blank" rel="noopener">
      <span class="cl-who"><b>Que Kubiox me recomiende uno</b><small>Te conectamos con un carpintero que trabaja con Kubiox</small></span>
      <span class="cl-wa">WhatsApp</span>
    </a>
    <p v-if="!list.length && !general" class="cl-none">
      Todavía no hay carpinteros cargados.
      <a v-if="email" :href="`mailto:${email}?subject=${encodeURIComponent('Busco carpintero')}&body=${encodeURIComponent(text)}`">Escribinos a {{ email }}</a>
      <template v-if="email"> y te recomendamos uno.</template>
    </p>
  </div>
</template>

<script setup>
const props = defineProps({ list: { type: Array, default: () => [] }, general: { type: String, default: '' }, email: { type: String, default: '' }, text: { type: String, default: '' } })
const wa = (n) => `https://wa.me/${String(n).replace(/\D/g, '')}?text=${encodeURIComponent(props.text)}`
</script>

<style scoped>
.cl { display: flex; flex-direction: column; gap: 6px; max-height: 40vh; overflow-y: auto; }
.cl-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 9px 12px; border: 1px solid var(--su-border-strong);
  border-radius: 8px; background: var(--su-panel-2); color: var(--su-text); text-decoration: none; }
.cl-row:hover { border-color: #25d366; }
.cl-who { display: flex; flex-direction: column; gap: 1px; min-width: 0; font-size: 13.5px; }
.cl-who small { color: var(--su-text-dim); font-size: 12px; }
.cl-wa { flex: none; padding: 5px 10px; border-radius: 6px; background: #25d366; color: #fff; font-size: 12.5px; font-weight: 700; }
.cl-general { border-style: dashed; }
.cl-none { margin: 0; font-size: 13px; color: var(--su-text-dim); }
.cl-none a { color: var(--su-accent); }
</style>
