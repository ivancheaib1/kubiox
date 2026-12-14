<template>
  <div class="overlay" @click.self="$emit('close')">
    <div class="modal">
      <h3>¿Deseás salir del proyecto?</h3>
      <p class="muted">Por favor guardá antes de cerrarlo.</p>
      <button class="danger" @click="$emit('confirm')">Sí, cerrar sesión sin guardar</button>
      <button class="primary" @click="$emit('confirm')">Ya lo guardé, cerrar sesión ahora</button>
      <button class="link" @click="$emit('close')">Cancelar</button>
    </div>
  </div>
</template>

<script setup>
defineEmits(['close', 'confirm'])
</script>

<style scoped>
.overlay {
  position: fixed; inset: 0; z-index: 50; display: flex; align-items: center; justify-content: center;
  background: rgba(0, 0, 0, .35);
}
.modal {
  width: min(360px, 92vw); background: var(--su-panel); border: 1px solid var(--su-border);
  border-radius: var(--su-radius); box-shadow: var(--su-shadow); color: var(--su-text);
  padding: 20px; display: flex; flex-direction: column; gap: 10px;
}
h3 { color: var(--su-text); margin: 0; }
.muted { color: var(--su-text-dim); font-size: 0.82rem; margin: 0 0 4px; }
button { min-height: var(--su-tap); border-radius: 8px; font-weight: 600; cursor: pointer; font-size: 0.85rem; }
.danger { background: var(--su-danger); border: 1px solid var(--su-danger); color: #fff; }
.danger:hover { opacity: 0.9; }
.primary { background: var(--su-accent); border: none; color: #fff; }
.primary:hover { opacity: 0.9; }
.link { background: none; border: none; color: var(--su-text-dim); font-weight: 400; font-size: 0.78rem; }
.link:hover { color: var(--su-text); }
</style>
