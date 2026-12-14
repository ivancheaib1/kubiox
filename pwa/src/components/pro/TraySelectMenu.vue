<!-- Menú de opciones para los <select> de la bandeja. El desplegable nativo del
     navegador se abre a la derecha del control y, con textos largos (“Arriba:
     abatible (se levanta desde abajo)”), se salía de la pantalla. Este lo
     reemplaza con el mouse: se acomoda adentro de la ventana (arriba o abajo,
     corrido a la izquierda si hace falta, con los textos largos en dos líneas)
     y al elegir dispara el mismo 'change' que el nativo, así los paneles no
     cambian. Con teclado o con el dedo sigue el nativo. -->
<template>
  <div v-if="menu" class="tsm-back" @pointerdown.self="menu = null" @wheel.passive="menu = null">
    <div ref="box" class="tsm" role="listbox" :style="menu.style">
      <template v-for="(o, i) in menu.options" :key="i">
        <div v-if="o.group" class="tsm-group">{{ o.group }}</div>
        <button v-else class="tsm-opt" role="option" :class="{ on: o.selected }" :aria-selected="o.selected" :disabled="o.disabled" @click="pick(o)">{{ o.label }}</button>
      </template>
    </div>
  </div>
</template>

<script setup>
import { ref, nextTick } from 'vue'

const menu = ref(null)
const box = ref(null)
let target = null

// Llamar desde un mousedown (captura) sobre la bandeja.
function onMouseDown(e) {
  const sel = e.target.closest?.('select')
  if (!sel || sel.multiple || sel.disabled || e.button !== 0) return
  e.preventDefault()
  sel.focus()
  target = sel
  const options = []
  for (const child of sel.children) {
    if (child.tagName === 'OPTGROUP') {
      options.push({ group: child.label })
      for (const o of child.children) options.push(optOf(o, sel))
    } else if (child.tagName === 'OPTION') options.push(optOf(child, sel))
  }
  const r = sel.getBoundingClientRect()
  const W = Math.min(Math.max(r.width, 220), window.innerWidth - 16)
  const left = Math.max(8, Math.min(r.left, window.innerWidth - W - 8))
  const below = window.innerHeight - r.bottom - 8, above = r.top - 8
  const down = below >= Math.min(260, options.length * 30) || below >= above
  const maxH = Math.max(120, (down ? below : above) - 4)
  menu.value = { options, style: { left: `${left}px`, width: `${W}px`, maxHeight: `${maxH}px`, ...(down ? { top: `${r.bottom + 2}px` } : { bottom: `${window.innerHeight - r.top + 2}px` }) } }
  nextTick(() => box.value?.querySelector('.tsm-opt.on')?.scrollIntoView({ block: 'nearest' }))
}
function optOf(o, sel) { return { label: o.textContent.trim(), value: o.value, disabled: o.disabled, selected: o.value === sel.value } }
function pick(o) {
  const sel = target
  menu.value = null
  if (!sel || o.value === sel.value) return
  sel.value = o.value
  sel.dispatchEvent(new Event('input', { bubbles: true }))
  sel.dispatchEvent(new Event('change', { bubbles: true }))
}
defineExpose({ onMouseDown })
</script>

<style scoped>
.tsm-back { position: fixed; inset: 0; z-index: 120; }
.tsm { position: fixed; box-sizing: border-box; overflow-y: auto; padding: 3px 0; background: var(--su-panel); color: var(--su-text);
  border: 1px solid var(--su-border-strong); border-radius: 4px; box-shadow: var(--su-shadow-float); }
.tsm-group { padding: 6px 10px 2px; font-size: 11px; font-weight: 700; color: var(--su-text-faint); }
.tsm-opt { display: block; width: 100%; text-align: left; padding: 5px 10px; background: none; border: 0; color: inherit; font-size: 13px; line-height: 1.3; cursor: pointer; white-space: normal; }
.tsm-opt:hover:not(:disabled) { background: var(--su-accent); color: #fff; }
.tsm-opt.on { font-weight: 600; }
.tsm-opt:disabled { opacity: .45; cursor: default; }
</style>
