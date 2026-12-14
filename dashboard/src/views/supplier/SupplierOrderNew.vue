<!-- Pedido cargado a mano por el proveedor (cliente de mostrador, por teléfono…): los
     datos del cliente y del proyecto; las piezas y herrajes se cargan en el detalle. -->
<template>
  <SupplierLayout>
    <router-link :to="{ name: 'supplier-orders' }" class="mb-3 inline-flex items-center gap-1 text-sm font-semibold" style="color: var(--k-dim)"><KIcon name="chevronLeft" :size="16" />Pedidos</router-link>
    <KPageHeader title="Nuevo pedido" subtitle="Cliente de mostrador o por teléfono. Las piezas se cargan en el paso siguiente." icon="cart" />
    <form class="k-card k-card-pad grid max-w-3xl gap-4" @submit.prevent="create">
      <h2 class="k-sec"><KIcon name="client" />Cliente</h2>
      <div class="grid gap-3 sm:grid-cols-2">
        <label class="k-field sm:col-span-2">Nombre *<input v-model="f.client_name" class="k-input" required maxlength="255" /></label>
        <label class="k-field">Teléfono / WhatsApp<input v-model="f.contact_phone" class="k-input" maxlength="50" inputmode="tel" /></label>
        <label class="k-field">Correo<input v-model="f.client_email" type="email" class="k-input" maxlength="255" /></label>
        <label class="k-field">RUC<input v-model="f.client_ruc" class="k-input" maxlength="50" /></label>
      </div>
      <h2 class="k-sec"><KIcon name="cube" />Proyecto y entrega</h2>
      <div class="grid gap-3 sm:grid-cols-2">
        <label class="k-field">Proyecto *<input v-model="f.project_name" class="k-input" required maxlength="255" placeholder="Ej: Cocina Ruiz" /></label>
        <label class="k-field">Entrega<select v-model="f.delivery" class="k-input"><option value="retiro">Retira en el local</option><option value="envio">Envío</option></select></label>
        <label v-if="f.delivery === 'envio'" class="k-field sm:col-span-2">Dirección<input v-model="f.delivery_address" class="k-input" maxlength="500" /></label>
        <label class="k-field sm:col-span-2">Nota<textarea v-model="f.note" rows="2" class="k-input" /></label>
      </div>
      <p v-if="error" class="k-msg error" style="margin: 0"><KIcon name="alert" />{{ error }}</p>
      <div class="flex gap-2">
        <router-link :to="{ name: 'supplier-orders' }" class="k-btn-ghost">Cancelar</router-link>
        <button class="k-btn-primary" :disabled="busy"><KIcon name="chevronRight" :size="16" />{{ busy ? 'Creando…' : 'Crear y cargar piezas' }}</button>
      </div>
    </form>
  </SupplierLayout>
</template>

<script setup>
import { ref, reactive } from 'vue'
import axios from 'axios'
import { useRouter } from 'vue-router'
import SupplierLayout from '../../layouts/SupplierLayout.vue'
import KPageHeader from '../../components/ui/KPageHeader.vue'
import KIcon from '../../components/ui/KIcon.vue'
import { useAuthStore } from '../../stores/auth'
import { rememberOrder } from '../../composables/useSupplierOrders'

const auth = useAuthStore()
const router = useRouter()
const f = reactive({ client_name: '', contact_phone: '', client_email: '', client_ruc: '', project_name: '', delivery: 'retiro', delivery_address: '', note: '' })
const busy = ref(false)
const error = ref('')
async function create() {
  busy.value = true
  error.value = ''
  try {
    const { data } = await axios.post('/api/v1/supplier/orders', { ...f, items: { pieces: [], materials: [] } }, { headers: auth.authHeader })
    rememberOrder(data)
    router.push({ name: 'supplier-order', params: { id: data.id } })
  } catch (e) {
    error.value = e.response?.data?.detail?.[0]?.msg || e.response?.data?.detail || 'No se pudo crear el pedido.'
  } finally {
    busy.value = false
  }
}
</script>
