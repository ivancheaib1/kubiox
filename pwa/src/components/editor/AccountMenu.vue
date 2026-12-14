<!-- Menú de la cuenta (avatar arriba a la derecha): tarjeta con el usuario,
     interfaz (Pro / Clásica), tema, configuración, instalar la app, estado de la
     conexión y cerrar sesión. En la clásica suma los accesos a proyectos, clientes
     y precios (en la Pro están en la pestaña ARCHIVO). -->
<template>
  <div class="am" @keydown.esc="open = false">
    <!-- Botón de la cuenta: avatar grande con anillo de color, el nombre y el
         estado de conexión (punto verde = en línea, rojo = sin conexión). -->
    <button class="am-trigger" :class="{ on: open }" :title="user?.email || 'Cuenta'" :aria-expanded="open" aria-haspopup="menu" @click="open = !open">
      <span class="am-avatar ring" aria-hidden="true">{{ initials }}<i class="am-live" :class="{ off: !online || !apiOk }"></i></span>
      <span class="am-tname">{{ firstName }}</span>
      <svg class="am-chev" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
    </button>
    <div v-if="open" class="am-backdrop" @click="open = false"></div>
    <div v-if="open" class="am-card" role="menu">
      <div class="am-head">
        <span class="am-avatar big" aria-hidden="true">{{ initials }}</span>
        <span class="am-who">
          <b>{{ user?.full_name || 'Sin sesión' }}</b>
          <small>{{ user?.email || 'Ingresá para guardar en la nube' }}</small>
        </span>
      </div>

      <div class="am-sec">
        <span class="am-label">Tema</span>
        <div class="am-seg">
          <button v-for="t in THEMES" :key="t.id" :class="{ on: settings.theme === t.id }" :aria-label="t.label" @click="settings.setTheme(t.id)">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path :d="t.icon" /></svg>
            {{ t.label }}
          </button>
        </div>
      </div>

      <nav class="am-items">
        <template v-if="links && user">
          <router-link class="am-item" to="/proyectos" @click="open = false">Mis proyectos</router-link>
          <router-link class="am-item" to="/clientes" @click="open = false">Clientes</router-link>
          <router-link class="am-item" to="/precios" @click="open = false">Materiales y precios</router-link>
        </template>
        <button class="am-item" @click="emitClose('settings')">Configuración y atajos</button>
        <button v-if="installState === 'install' || installState === 'ios-hint'" class="am-item" @click="emitClose('install')">Instalar la app</button>
      </nav>

      <div class="am-foot">
        <span class="am-status" :class="{ ok: apiOk && online }"><span class="am-dot" aria-hidden="true"></span>{{ !online ? 'Sin conexión' : apiOk ? 'Conectado' : 'Sin servidor' }}</span>
        <span class="am-ver">v{{ version }}</span>
      </div>
      <button v-if="user" class="am-logout" @click="emitClose('logout')">Cerrar sesión</button>
    </div>
  </div>
</template>

<script setup>
import { ref, computed } from 'vue'
import { useSettingsStore } from '../../stores/settings'

const props = defineProps({
  user: { type: Object, default: null },
  apiOk: Boolean,
  online: Boolean,
  version: { type: String, default: '' },
  installState: { type: String, default: '' },
  links: Boolean
})
const emit = defineEmits(['settings', 'install', 'logout'])
const settings = useSettingsStore()
const open = ref(false)
const THEMES = [
  { id: 'light', label: 'Claro', icon: 'M12 12m-4 0a4 4 0 108 0 4 4 0 10-8 0 M12 2v2 M12 20v2 M4.9 4.9l1.4 1.4 M17.7 17.7l1.4 1.4 M2 12h2 M20 12h2 M4.9 19.1l1.4-1.4 M17.7 6.3l1.4-1.4' },
  { id: 'dark', label: 'Oscuro', icon: 'M21 13A9 9 0 1111 3a7 7 0 0010 10z' },
  { id: 'auto', label: 'Auto', icon: 'M12 3a9 9 0 100 18z M12 3a9 9 0 010 18' }
]
const initials = computed(() => {
  const n = (props.user?.full_name || props.user?.email || '?').trim()
  const parts = n.split(/\s+/).filter(Boolean)
  return ((parts[0]?.[0] || '') + (parts[1]?.[0] || '')).toUpperCase() || '?'
})
const firstName = computed(() => {
  if (!props.user) return 'Cuenta'
  const n = (props.user.full_name || '').trim().split(/\s+/)[0]
  return n || (props.user.email || '').split('@')[0] || 'Cuenta'
})
function emitClose(ev) {
  open.value = false
  emit(ev)
}
</script>

<style scoped>
.am { position: relative; }
.am-avatar { display: flex; align-items: center; justify-content: center; width: 32px; height: 32px; border-radius: 50%; border: 2px solid transparent;
  background: linear-gradient(135deg, #4c6ef5, #9b4dca); color: #fff; font-size: 12px; font-weight: 700; cursor: pointer; flex: none; }
.am-avatar:hover, .am-avatar.on { border-color: var(--su-accent); }
.am-avatar.big { width: 42px; height: 42px; font-size: 15px; cursor: default; }
.am-trigger { display: flex; align-items: center; gap: 8px; height: 34px; padding: 0 10px 0 2px; border-radius: 999px; cursor: pointer;
  background: var(--su-panel); border: 1px solid var(--su-border-strong); color: var(--su-text); font: inherit; transition: border-color .15s, box-shadow .15s; }
.am-trigger:hover, .am-trigger.on { border-color: #7c5cff; box-shadow: 0 0 0 3px rgba(124, 92, 255, .22); }
.am-avatar.ring { position: relative; width: 30px; height: 30px; font-size: 12.5px; border: 0; cursor: inherit;
  box-shadow: 0 0 0 2px var(--su-panel), 0 0 0 4px #7c5cff; }
.am-live { position: absolute; right: -2px; bottom: -2px; width: 10px; height: 10px; border-radius: 50%; background: #22c55e; border: 2px solid var(--su-panel); }
.am-live.off { background: var(--su-danger); }
.am-tname { font-size: 13px; font-weight: 600; max-width: 110px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.am-chev { color: var(--su-text-dim); flex: none; }
@media (max-width: 700px) { .am-tname { display: none; } }
.am-backdrop { position: fixed; inset: 0; z-index: 79; }
.am-card { position: absolute; right: 0; top: calc(100% + 8px); z-index: 80; width: 290px; display: flex; flex-direction: column; gap: 10px; padding: 14px;
  background: var(--su-panel); border: 1px solid var(--su-border-strong); border-radius: 12px; box-shadow: var(--su-shadow-float); color: var(--su-text); }
.am-head { display: flex; align-items: center; gap: 12px; padding-bottom: 10px; border-bottom: 1px solid var(--su-border); }
.am-who { display: flex; flex-direction: column; min-width: 0; }
.am-who b { font-size: 14px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.am-who small { font-size: 12px; color: var(--su-text-dim); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.am-sec { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.am-label { font-size: 11px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: var(--su-text-faint); }
.am-seg { display: flex; padding: 2px; background: var(--su-panel-2); border: 1px solid var(--su-border); border-radius: 8px; }
.am-seg button { display: flex; align-items: center; gap: 4px; padding: 5px 9px; background: none; border: 0; border-radius: 6px; color: var(--su-text-dim); font-size: 12px; cursor: pointer; }
.am-seg button.on { background: var(--su-panel); color: var(--su-text); box-shadow: var(--su-shadow); font-weight: 600; }
.am-items { display: flex; flex-direction: column; padding-top: 6px; border-top: 1px solid var(--su-border); }
.am-item { display: block; padding: 8px 8px; border: 0; border-radius: 6px; background: none; color: var(--su-text); font-size: 13px; text-align: left; text-decoration: none; cursor: pointer; }
.am-item:hover { background: var(--su-panel-2); }
.am-foot { display: flex; justify-content: space-between; align-items: center; font-size: 11.5px; color: var(--su-text-dim); }
.am-status { display: flex; align-items: center; gap: 6px; }
.am-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--su-danger); }
.am-status.ok .am-dot { background: var(--su-ok); }
.am-logout { padding: 8px; border: 1px solid var(--su-border); border-radius: 8px; background: none; color: var(--su-danger); font-size: 13px; font-weight: 600; cursor: pointer; }
.am-logout:hover { background: var(--su-danger); color: #fff; border-color: var(--su-danger); }
</style>
