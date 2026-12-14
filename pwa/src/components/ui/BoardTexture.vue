<!-- Textura de una placa (catalog.defaults.board_textures): foto de la placa, cómo corre
     la veta en la foto y cuánto mide la foto en la placa real. La usan el 3D, la foto
     renderizada y el plano de corte (una placa veteada no se rota al cortar).
     Se guarda en la cuenta: vale para todos los proyectos y dispositivos. -->
<template>
  <div class="bt" :class="{ compact }">
    <span class="bt-thumb" :style="thumbStyle" :title="tex ? 'Textura cargada' : 'Sin textura: color liso'"></span>
    <div class="bt-body">
      <span v-if="!compact" class="bt-name">{{ material?.name || code }}</span>
      <div class="bt-row">
        <label class="bt-btn">
          {{ tex ? 'Cambiar foto' : 'Cargar textura' }}
          <input type="file" accept="image/jpeg,image/png,image/webp" hidden @change="onFile" />
        </label>
        <template v-if="tex">
          <select :value="tex.grain || 'vertical'" aria-label="Veta en la foto" @change="patch({ grain: $event.target.value })">
            <option value="vertical">Veta ↕ en la foto</option>
            <option value="horizontal">Veta ↔ en la foto</option>
            <option value="none">Sin veta (se puede rotar)</option>
          </select>
          <label class="bt-size" title="Cuánto mide el ancho de la foto en la placa real">
            <input type="number" min="100" max="3000" step="50" :value="tex.size_mm || 800" @change="patch({ size_mm: Math.max(100, Math.min(3000, +$event.target.value || 800)) })" />
            mm
          </label>
          <button class="bt-btn danger" type="button" @click="remove">Quitar</button>
        </template>
      </div>
      <small v-if="msg" class="bt-msg">{{ msg }}</small>
    </div>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useCatalogStore } from '../../stores/catalog'

const props = defineProps({ code: { type: String, required: true }, compact: Boolean })
const catalog = useCatalogStore()
const msg = ref('')
const material = computed(() => catalog.materials.find((m) => m.code === props.code))
const tex = computed(() => catalog.boardTextures[props.code] || null)
const thumbStyle = computed(() => (tex.value
  ? { backgroundImage: `url(${tex.value.image})` }
  : { background: material.value?.color_hex || '#ddd' }))

// Foto → JPEG de hasta 1024 px (liviano para guardarlo en la cuenta).
function compress(file, max = 1024) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    const url = URL.createObjectURL(file)
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height))
      const c = document.createElement('canvas')
      c.width = Math.round(img.width * k)
      c.height = Math.round(img.height * k)
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
      URL.revokeObjectURL(url)
      resolve(c.toDataURL('image/jpeg', 0.84))
    }
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('imagen')) }
    img.src = url
  })
}
async function onFile(e) {
  const f = e.target.files?.[0]
  e.target.value = ''
  if (!f) return
  msg.value = 'Cargando…'
  try {
    const image = await compress(f)
    const ok = await catalog.setBoardTexture(props.code, { grain: 'vertical', size_mm: 800, ...(tex.value || {}), image })
    msg.value = ok ? 'Textura guardada en tu cuenta.' : 'Guardada en este equipo (se sube al volver la conexión).'
  } catch {
    msg.value = 'No se pudo leer la imagen.'
  }
}
async function patch(p) {
  if (!tex.value) return
  await catalog.setBoardTexture(props.code, { ...tex.value, ...p })
}
async function remove() {
  await catalog.setBoardTexture(props.code, null)
  msg.value = ''
}
</script>

<style scoped>
.bt { display: flex; gap: 10px; align-items: flex-start; padding: 8px 0; }
.bt-thumb { flex: none; width: 44px; height: 44px; border-radius: 6px; border: 1px solid var(--su-border-strong); background-size: cover; background-position: center; }
.compact .bt-thumb { width: 34px; height: 34px; }
.bt-body { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 5px; }
.bt-name { font-size: 0.88rem; font-weight: 600; color: var(--su-text); }
.bt-row { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.bt-row select { height: 30px; padding: 0 6px; border: 1px solid var(--su-border-strong); border-radius: 6px; background: var(--su-bg, var(--su-panel)); color: var(--su-text); font-size: 12px; }
.bt-size { display: flex; align-items: center; gap: 4px; font-size: 12px; color: var(--su-text-dim); }
.bt-size input { width: 70px; height: 30px; padding: 0 6px; border: 1px solid var(--su-border-strong); border-radius: 6px; background: var(--su-bg, var(--su-panel)); color: var(--su-text); font-size: 12px; }
.bt-btn { display: inline-flex; align-items: center; height: 30px; padding: 0 10px; border: 1px solid var(--su-border-strong); border-radius: 6px; background: var(--su-panel-2); color: var(--su-text); font-size: 12px; cursor: pointer; }
.bt-btn.danger { color: var(--su-danger); }
.bt-msg { font-size: 11.5px; color: var(--su-text-dim); }
</style>
