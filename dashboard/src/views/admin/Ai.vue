<!-- Admin → IA: toda la configuración de "Diseñá con IA" (Claude, API de
     Anthropic): encendido, clave (nunca se muestra completa), modelo, límite
     diario por usuario, prueba de conexión, uso de hoy y qué planes la incluyen. -->
<template>
  <AdminLayout>
    <KPageHeader title="Diseñá con IA" subtitle="El usuario describe el ambiente y Claude arma el diseño con la biblioteca" icon="sparkles">
      <button class="k-btn-ghost" :disabled="!cfg || testing || (!cfg.has_key && !cfg.env_key)" @click="test"><KIcon name="refresh" :size="16" />{{ testing ? 'Probando…' : 'Probar conexión' }}</button>
    </KPageHeader>
    <p v-if="msg" class="k-msg" :class="msgError ? 'error' : 'ok'"><KIcon :name="msgError ? 'alert' : 'check'" />{{ msg }}</p>
    <div v-if="!cfg" class="k-card k-empty"><KIcon name="sparkles" :size="32" />Cargando…</div>

    <template v-else>
      <div class="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard icon="sparkles" label="Estado" :value="cfg.enabled ? 'Activada' : 'Apagada'" :tone="cfg.enabled ? 'ok' : 'danger'" :hint="keyProblem ? 'Falta la clave' : ''" />
        <StatCard icon="chart" label="Diseños hoy" :value="cfg.used_today ?? '—'" tone="info" :hint="`Límite ${cfg.daily_limit} por usuario`" />
        <StatCard icon="plan" label="Planes con IA" :value="`${cfg.plans.filter((p) => p.ai_enabled).length} de ${cfg.plans.length}`" tone="warn" />
      </div>
      <p v-if="keyProblem" class="k-msg error"><KIcon name="alert" />Está activada pero sin clave: cargá la clave de la API para que funcione.</p>

      <div class="grid gap-4 xl:grid-cols-2">
        <section class="k-card k-card-pad grid content-start gap-4">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <h2 class="k-sec"><KIcon name="settings" />Funcionamiento</h2>
            <label class="k-switch"><input type="checkbox" :checked="cfg.enabled" @change="save({ enabled: $event.target.checked }, $event.target.checked ? 'IA activada.' : 'IA apagada.')" /><span></span>{{ cfg.enabled ? 'Activada' : 'Apagada' }}</label>
          </div>
          <p class="text-sm" style="color: var(--k-dim)">Sin IA, el armador de ambientes igual funciona con el formulario.</p>
          <div class="grid gap-3 sm:grid-cols-2">
            <label class="k-field">Modelo
              <select class="k-input" :value="cfg.model" @change="save({ model: $event.target.value })"><option v-for="m in cfg.models" :key="m.id" :value="m.id">{{ m.label }}</option></select>
            </label>
            <label class="k-field">Diseños por usuario por día
              <input class="k-input" type="number" min="1" max="1000" :value="cfg.daily_limit" @change="save({ daily_limit: +$event.target.value || 30 })" />
            </label>
          </div>
        </section>

        <section class="k-card k-card-pad grid content-start gap-4">
          <h2 class="k-sec"><KIcon name="key" />Clave de la API de Anthropic</h2>
          <p class="text-sm" style="color: var(--k-dim)">Se crea en <b>console.anthropic.com → API Keys</b>. Se guarda en el servidor y no se vuelve a mostrar completa.</p>
          <div class="flex items-center gap-3 rounded-xl px-3 py-2.5" style="background: #faf8f6">
            <KIcon name="lock" :size="18" style="color: var(--k-accent)" />
            <span class="min-w-0 flex-1 truncate text-sm">Clave actual: <b>{{ cfg.has_key ? cfg.key_hint : (cfg.env_key ? 'la del archivo .env del servidor' : 'ninguna') }}</b></span>
            <button v-if="cfg.has_key" class="k-icon-btn danger" title="Borrar la clave" aria-label="Borrar la clave" @click="clearKey"><KIcon name="trash" /></button>
          </div>
          <div class="flex gap-2">
            <input v-model="newKey" type="password" autocomplete="off" class="k-input" placeholder="sk-ant-…" @keydown.enter="newKey.trim() && saveKey()" />
            <button class="k-btn-primary" :disabled="!newKey.trim()" @click="saveKey"><KIcon name="check" :size="16" />Guardar</button>
          </div>
        </section>

        <section class="k-card k-card-pad grid content-start gap-3 xl:col-span-2">
          <h2 class="k-sec"><KIcon name="plan" />Planes que la incluyen</h2>
          <p class="text-sm" style="color: var(--k-dim)">En los otros planes el botón aparece con candado y la opción de subir de plan.</p>
          <div class="flex flex-wrap gap-2">
            <label v-for="p in cfg.plans" :key="p.id" class="k-chip" :class="{ on: p.ai_enabled }">
              <input type="checkbox" :checked="p.ai_enabled" @change="togglePlan(p, $event.target.checked)" />
              <KIcon :name="p.ai_enabled ? 'check' : 'lock'" :size="14" />{{ p.name }}<small>{{ p.code }}</small>
            </label>
          </div>
        </section>
      </div>
    </template>
  </AdminLayout>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import axios from 'axios'
import AdminLayout from '../../layouts/AdminLayout.vue'
import StatCard from '../../components/StatCard.vue'
import KPageHeader from '../../components/ui/KPageHeader.vue'
import KIcon from '../../components/ui/KIcon.vue'
import { confirmDialog } from '../../components/ui/confirm.js'
import { useAuthStore } from '../../stores/auth'

const auth = useAuthStore()
const H = () => ({ headers: auth.authHeader })
const cfg = ref(null)
const newKey = ref('')
const msg = ref('')
const msgError = ref(false)
const testing = ref(false)
const keyProblem = computed(() => cfg.value?.enabled && !cfg.value.has_key && !cfg.value.env_key)

function say(text, err = false) {
  msg.value = text
  msgError.value = err
}
async function load() {
  cfg.value = (await axios.get('/api/v1/admin/ai-settings', H())).data
}
async function save(patch, okText = 'Guardado.') {
  try {
    cfg.value = (await axios.put('/api/v1/admin/ai-settings', patch, H())).data
    say(okText)
  } catch (e) {
    say(e.response?.data?.detail || 'No se pudo guardar.', true)
  }
}
async function saveKey() {
  await save({ api_key: newKey.value.trim() }, 'Clave guardada.')
  if (!msgError.value) newKey.value = ''
}
async function clearKey() {
  if (await confirmDialog('La IA deja de funcionar hasta cargar otra clave.', { title: '¿Borrar la clave?', danger: true, okLabel: 'Borrar' })) save({ api_key: '' }, 'Clave borrada.')
}
async function test() {
  testing.value = true
  try {
    const { data } = await axios.post('/api/v1/admin/ai-settings/test', null, H())
    say(data.detail, !data.ok)
  } catch {
    say('No se pudo probar.', true)
  } finally {
    testing.value = false
  }
}
async function togglePlan(p, on) {
  try {
    await axios.put(`/api/v1/admin/plans/${p.id}`, { ai_enabled: on }, H())
    p.ai_enabled = on
    say(`${p.name}: ${on ? 'incluye' : 'no incluye'} IA.`)
  } catch {
    say('No se pudo cambiar el plan.', true)
  }
}
onMounted(() => load().catch(() => say('No se pudo cargar la configuración.', true)))
</script>

