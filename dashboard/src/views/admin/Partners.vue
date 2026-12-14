<!-- Admin → Partners: empresas que se muestran en la landing (carrusel), en el
     footer y en /partners. Logo (PNG/JPG/WEBP/SVG, 2 MB), link a su web,
     categoría, descripción, orden, visible/oculto y, si es proveedor aliado,
     sus usuarios y el correo de avisos de pedidos. -->
<template>
  <AdminLayout>
    <KPageHeader title="Partners" subtitle="Aparecen en la landing, el footer y /partners" icon="building">
      <a href="/partners" target="_blank" rel="noopener" class="k-btn-ghost"><KIcon name="external" :size="16" />Ver página pública</a>
      <button class="k-btn-primary" @click="openNew"><KIcon name="plus" :size="16" />Nuevo partner</button>
    </KPageHeader>
    <p v-if="msg" class="k-msg" :class="msgError ? 'error' : 'ok'"><KIcon :name="msgError ? 'alert' : 'check'" />{{ msg }}</p>

    <div class="k-toolbar">
      <label class="k-search"><KIcon name="search" :size="17" /><input v-model="q" class="k-input" placeholder="Buscar partner" /></label>
      <select v-model="fCat" class="k-input w-auto"><option value="">Todos los rubros</option><option v-for="(label, k) in categories" :key="k" :value="k">{{ label }}</option></select>
      <span class="ml-auto text-sm" style="color: var(--k-faint)">{{ filtered.length }} de {{ partners.length }}</span>
    </div>

    <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
      <article v-for="p in filtered" :key="p.id" class="k-card k-partner" :class="{ off: !p.active }">
        <label class="k-partner-logo" title="Cambiar logo">
          <img v-if="p.logo_url" :src="p.logo_url" :alt="p.name" />
          <span v-else class="flex flex-col items-center gap-1 text-xs" style="color: var(--k-faint)"><KIcon name="upload" :size="20" />Subir logo</span>
          <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" class="sr-only" @change="uploadLogo(p, $event.target.files?.[0])" />
        </label>
        <div class="p-4 pb-2">
          <div class="flex items-start justify-between gap-2">
            <h2 class="min-w-0 truncate text-lg font-extrabold">{{ p.name }}</h2>
          </div>
          <div class="mt-1.5 flex flex-wrap gap-1">
            <span v-for="c in catsOf(p)" :key="c" class="k-badge accent"><KIcon :name="CAT_ICON[c] || 'tag'" :size="12" />{{ categories[c] || c }}</span>
          </div>
          <a v-if="p.url" :href="p.url" target="_blank" rel="noopener" class="k-sub truncate hover:underline">{{ p.url.replace(/^https?:\/\//, '') }}</a>
          <p v-if="p.description" class="mt-2 line-clamp-2 text-sm" style="color: var(--k-dim)">{{ p.description }}</p>
          <div class="mt-2 flex flex-wrap gap-1.5">
            <span class="k-badge" :class="p.active ? 'ok' : ''"><KIcon :name="p.active ? 'eye' : 'lock'" :size="12" />{{ p.active ? 'Visible' : 'Oculto' }}</span>
            <span v-if="p.orders_enabled" class="k-badge info"><KIcon name="dashboard" :size="12" />Con panel de pedidos</span>
            <span v-if="p.official_country" class="k-badge warn"><KIcon name="star" :size="12" />Oficial · {{ p.official_country_name || p.official_country }}</span>
          </div>
        </div>
        <footer class="k-partner-foot">
          <button class="k-icon-btn" title="Mover antes" aria-label="Mover antes" :disabled="indexOf(p) === 0 || !!q || !!fCat" @click="move(p, -1)"><KIcon name="chevronLeft" /></button>
          <button class="k-icon-btn" title="Mover después" aria-label="Mover después" :disabled="indexOf(p) === partners.length - 1 || !!q || !!fCat" @click="move(p, 1)"><KIcon name="chevronRight" /></button>
          <span class="flex-1"></span>
          <button class="k-icon-btn" :title="p.active ? 'Ocultar de la web' : 'Mostrar en la web'" aria-label="Visibilidad" @click="update(p, { active: !p.active })"><KIcon :name="p.active ? 'eye' : 'lock'" /></button>
          <router-link class="k-icon-btn" :to="{ name: 'admin-partner-prices', params: { id: p.id } }" title="Lista de precios" aria-label="Lista de precios"><KIcon name="price" /></router-link>
          <button class="k-icon-btn" title="Acceso al panel y pedidos" aria-label="Acceso al panel" @click="openEdit(p, 'access')"><KIcon name="key" /></button>
          <button class="k-icon-btn" title="Editar" aria-label="Editar" @click="openEdit(p)"><KIcon name="edit" /></button>
          <button class="k-icon-btn danger" title="Eliminar" aria-label="Eliminar" @click="remove(p)"><KIcon name="trash" /></button>
        </footer>
      </article>
    </div>
    <div v-if="!filtered.length" class="k-card k-empty"><KIcon name="building" :size="32" />{{ partners.length ? 'Ningún partner coincide.' : 'Todavía no hay partners.' }}</div>

    <KDrawer v-model:open="drawer" :title="editing ? editing.name : 'Nuevo partner'" :subtitle="editing ? 'Los cambios se guardan al salir de cada campo' : 'Usá logos con fondo transparente si podés'" icon="building" width="560px">
      <template v-if="editing">
        <div class="grid gap-3 sm:grid-cols-2">
          <label class="k-field">Nombre<input class="k-input" :value="editing.name" maxlength="150" @change="update(editing, { name: $event.target.value })" /></label>
          <label class="k-field">Página web<input class="k-input" :value="editing.url" placeholder="https://" @change="update(editing, { url: $event.target.value })" /></label>
          <label class="k-field">Logo<input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" class="k-input" @change="uploadLogo(editing, $event.target.files?.[0])" /></label>
        </div>
        <div>
          <p class="k-label">Rubros (todo lo que vende o hace; el primero es el principal en la web)</p>
          <div class="flex flex-wrap gap-2">
            <label v-for="(label, k) in categories" :key="k" class="k-chip" :class="{ on: catsOf(editing).includes(k) }">
              <input type="checkbox" :checked="catsOf(editing).includes(k)" @change="toggleCat(editing, k, $event.target.checked)" /><KIcon :name="CAT_ICON[k] || 'tag'" :size="14" />{{ label }}
            </label>
          </div>
        </div>
        <label class="k-field">Descripción<textarea class="k-input" rows="3" maxlength="1000" :value="editing.description" @change="update(editing, { description: $event.target.value })"></textarea></label>
        <label class="k-switch"><input type="checkbox" :checked="editing.active" @change="update(editing, { active: $event.target.checked })" /><span></span>Visible en la web</label>
        <section class="k-access">
          <h3 class="k-sec mb-1"><KIcon name="star" />Partner oficial</h3>
          <p class="k-sub mb-3">En el país elegido, las cuentas no cargan precios: placas, tapacantos, canteado y herrajes salen de la lista de precios de este partner, lo que no tiene precio no se ofrece y los pedidos van solo a él.</p>
          <div class="flex flex-wrap items-end gap-2">
            <label class="k-field min-w-[200px] flex-1">País<select class="k-input" :value="editing.official_country || ''" @change="update(editing, { official_country: $event.target.value || null })"><option value="">No es partner oficial</option><option v-for="(name, code) in countries" :key="code" :value="code">{{ name }}</option></select></label>
            <router-link :to="{ name: 'admin-partner-prices', params: { id: editing.id } }" class="k-btn-ghost"><KIcon name="price" :size="16" />Lista de precios</router-link>
          </div>
        </section>
        <section id="partner-access" class="k-access">
          <h3 class="k-sec mb-1"><KIcon name="key" />Acceso al panel de pedidos</h3>
          <p class="k-sub mb-3">Creá un usuario para el partner: entra en kubiox.com con su correo y ve los pedidos de los talleres, reportes, CRM y exportación a sus máquinas.</p>
          <PartnerSupplierBox :partner="editing" />
        </section>
      </template>
      <template v-else>
        <label class="k-field">Nombre<input v-model="form.name" class="k-input" maxlength="150" /></label>
        <label class="k-field">Página web<input v-model="form.url" class="k-input" placeholder="https://" /></label>
        <div>
          <p class="k-label">Rubros (podés elegir varios)</p>
          <div class="flex flex-wrap gap-2">
            <label v-for="(label, k) in categories" :key="k" class="k-chip" :class="{ on: form.categories.includes(k) }">
              <input v-model="form.categories" type="checkbox" :value="k" /><KIcon :name="CAT_ICON[k] || 'tag'" :size="14" />{{ label }}
            </label>
          </div>
        </div>
        <label class="k-field">Logo<input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" class="k-input" @change="form.file = $event.target.files?.[0] || null" /></label>
        <label class="k-field">Descripción (opcional)<textarea v-model="form.description" class="k-input" rows="3" maxlength="1000" placeholder="Ej: Distribuidor de placas de melamina con corte y canteado." /></label>
      </template>
      <template #footer>
        <button class="k-btn-ghost" @click="drawer = false">{{ editing ? 'Listo' : 'Cancelar' }}</button>
        <button v-if="!editing" class="k-btn-primary" :disabled="busy || !form.name.trim() || !form.categories.length" @click="create"><KIcon name="check" :size="16" />{{ busy ? 'Agregando…' : 'Agregar partner' }}</button>
      </template>
    </KDrawer>
  </AdminLayout>
</template>

<script setup>
import { ref, reactive, computed, onMounted, watch } from 'vue'
import axios from 'axios'
import { useRoute, useRouter } from 'vue-router'
import AdminLayout from '../../layouts/AdminLayout.vue'
import PartnerSupplierBox from '../../components/PartnerSupplierBox.vue'
import KPageHeader from '../../components/ui/KPageHeader.vue'
import KIcon from '../../components/ui/KIcon.vue'
import KDrawer from '../../components/ui/KDrawer.vue'
import { confirmDialog } from '../../components/ui/confirm.js'
import { useAuthStore } from '../../stores/auth'

const auth = useAuthStore()
const H = () => ({ headers: auth.authHeader })
const route = useRoute()
const router = useRouter()
const partners = ref([])
const categories = ref({})
const countries = ref({})
const msg = ref('')
const msgError = ref(false)
const busy = ref(false)
const drawer = ref(false)
const editing = ref(null)
const q = ref('')
const fCat = ref('')
const form = reactive({ name: '', url: '', categories: ['placas'], description: '', file: null })
const CAT_ICON = { placas: 'layers', corte: 'machine', tapacantos: 'tag', herrajes: 'settings', accesorios: 'grip', flete: 'truck', maquinaria: 'machine', herramientas: 'edit', servicios: 'team', otros: 'dot' }
const catsOf = (p) => (p.categories?.length ? p.categories : [p.category])
function toggleCat(p, k, on) {
  const next = on ? [...new Set([...catsOf(p), k])] : catsOf(p).filter((c) => c !== k)
  if (!next.length) { say('El partner necesita al menos un rubro.', true); return }
  update(p, { categories: next })
}

function say(t, err = false) { msg.value = t; msgError.value = err }
const errText = (e, fallback) => { const d = e.response?.data?.detail; return (Array.isArray(d) ? d[0]?.msg : d) || fallback }
const indexOf = (p) => partners.value.findIndex((x) => x.id === p.id)
const filtered = computed(() => {
  const t = q.value.trim().toLowerCase()
  return partners.value.filter((p) => (!fCat.value || catsOf(p).includes(fCat.value)) && (!t || `${p.name} ${p.url} ${p.description}`.toLowerCase().includes(t)))
})

async function load() {
  const { data } = await axios.get('/api/v1/admin/partners', H())
  partners.value = data.partners
  categories.value = data.categories
  countries.value = data.countries || {}
}
function openNew() {
  editing.value = null
  Object.assign(form, { name: '', url: '', categories: ['placas'], description: '', file: null })
  drawer.value = true
}
function openEdit(p, focus) {
  editing.value = p
  drawer.value = true
  if (focus === 'access') setTimeout(() => document.getElementById('partner-access')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 250)
}
async function create() {
  busy.value = true
  try {
    const { data } = await axios.post('/api/v1/admin/partners', {
      name: form.name.trim(), url: form.url, categories: form.categories, description: form.description, sort_order: partners.value.length
    }, H())
    partners.value.push(data)
    if (form.file) await uploadLogo(data, form.file, true)
    // Sigue en el mismo panel, ya en modo edición, para crearle el acceso.
    editing.value = partners.value.find((x) => x.id === data.id) || data
    say(`Partner «${data.name}» agregado. Ahora podés crearle el acceso al panel.`)
    setTimeout(() => document.getElementById('partner-access')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 250)
  } catch (e) {
    say(errText(e, 'No se pudo agregar.'), true)
  } finally {
    busy.value = false
  }
}
async function update(p, patch) {
  try {
    Object.assign(p, (await axios.put(`/api/v1/admin/partners/${p.id}`, patch, H())).data)
    say('Guardado.')
    // Un solo oficial por país: el anterior pierde la marca en el servidor.
    if ('official_country' in patch) {
      const { data } = await axios.get('/api/v1/admin/partners', H())
      for (const x of data.partners) Object.assign(partners.value.find((y) => y.id === x.id) || {}, { official_country: x.official_country, official_country_name: x.official_country_name })
    }
  } catch (e) {
    say(errText(e, 'No se pudo guardar.'), true)
  }
}
async function uploadLogo(p, file, silent = false) {
  if (!file) return
  const fd = new FormData()
  fd.append('file', file)
  try {
    const { data } = await axios.post(`/api/v1/admin/partners/${p.id}/logo`, fd, H())
    const local = partners.value.find((x) => x.id === p.id)
    if (local) Object.assign(local, data)
    if (!silent) say('Logo actualizado.')
  } catch (e) {
    say(errText(e, 'No se pudo subir el logo.'), true)
  }
}
async function move(p, dir) {
  const list = [...partners.value]
  const i = indexOf(p)
  const [item] = list.splice(i, 1)
  list.splice(i + dir, 0, item)
  partners.value = list
  await Promise.all(list.map((x, k) => (x.sort_order !== k ? axios.put(`/api/v1/admin/partners/${x.id}`, { sort_order: k }, H()).then(() => { x.sort_order = k }) : null)))
  say('Orden guardado.')
}
async function remove(p) {
  if (!(await confirmDialog(`${p.name} deja de aparecer en la web${p.orders_enabled ? ' y sus usuarios pierden el acceso' : ''}.`, { title: '¿Eliminar el partner?', danger: true }))) return
  try {
    await axios.delete(`/api/v1/admin/partners/${p.id}`, H())
    partners.value = partners.value.filter((x) => x.id !== p.id)
    say(`Partner «${p.name}» eliminado.`)
  } catch (e) {
    say(errText(e, 'No se pudo eliminar.'), true)
  }
}

watch(() => route.query.nuevo, (v) => {
  if (v) { openNew(); router.replace({ query: { ...route.query, nuevo: undefined } }) }
})
onMounted(async () => {
  try {
    await load()
    if (route.query.nuevo) { openNew(); router.replace({ query: { ...route.query, nuevo: undefined } }) }
  } catch {
    say('No se pudieron cargar los partners.', true)
  }
})
</script>

<style scoped>
.k-partner { display: flex; flex-direction: column; overflow: hidden; transition: transform 0.2s, box-shadow 0.2s; }
.k-partner:hover { transform: translateY(-2px); box-shadow: 0 1px 2px rgba(26, 26, 26, 0.04), 0 18px 36px -18px rgba(26, 26, 26, 0.28); }
.k-partner.off { opacity: 0.62; }
.k-partner-logo { position: relative; display: grid; place-items: center; height: 120px; padding: 18px; cursor: pointer; background: linear-gradient(135deg, #faf8f6, #f1eeea); border-bottom: 1px solid var(--k-line); }
.k-partner-logo img { max-height: 100%; max-width: 80%; object-fit: contain; }
.k-partner-logo:hover { background: var(--k-accent-soft); }
.k-access { margin-top: 4px; padding: 16px; border-radius: 14px; background: var(--k-accent-soft); border: 1px solid color-mix(in srgb, var(--k-accent) 22%, transparent); scroll-margin-top: 12px; }
.k-partner-foot { display: flex; align-items: center; gap: 2px; margin-top: auto; padding: 8px 12px; border-top: 1px solid var(--k-line); }
</style>
