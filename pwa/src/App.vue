<template>
  <router-view />
  <PwaUpdatePrompt />
</template>

<script setup>
import PwaUpdatePrompt from './components/PwaUpdatePrompt.vue'
</script>

<style>
* { margin: 0; padding: 0; box-sizing: border-box; }
html, body, #app { height: 100%; font-family: 'Archivo', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; }
/* Botones y campos no heredan la fuente por defecto: sin esto se veían con la del sistema. */
button, input, select, textarea { font-family: inherit; }
body { background: #0f172a; color: #e2e8f0; overscroll-behavior: none; }
</style>
