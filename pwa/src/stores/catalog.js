import { defineStore } from 'pinia'
import axios from 'axios'
import { db } from '../db/local'
import { MODULE_TEMPLATES } from '../engine/templates.js'
import { useAuthStore } from './auth'
import { cantoTone, cantoRowName } from '../engine/maveqPrices.js'

// Tapacantos predefinidos; el usuario puede agregar los suyos (color + espesor + precio)
const DEFAULT_CANTOS = [
  { id: 'pvc-blanco-045', name: 'PVC Blanco 0.45mm', thickness: 0.45, color: '#f5f5f0', profile: 'flat' },
  { id: 'abs-blanco-2', name: 'ABS Blanco 2mm', thickness: 2, color: '#ffffff', profile: 'flat' },
  { id: 'pvc-negro-045', name: 'PVC Negro 0.45mm', thickness: 0.45, color: '#1a1a1a', profile: 'flat' },
  { id: 'pvc-roble-045', name: 'PVC Roble 0.45mm', thickness: 0.45, color: '#c8a165', profile: 'flat' },
  { id: 'abs-alu-1', name: 'ABS Aluminio 1mm', thickness: 1, color: '#c0c8cc', profile: 'flat' },
  { id: 'verde-lima-1', name: 'PVC Verde Lima 1mm', thickness: 1, color: '#84cc16', profile: 'flat' },
  // Tapacantos de MAVEQ S.A. (22mm), con precio precargado (engine/maveqPrices.js)
  { id: 'pvc-blanco-1', name: 'PVC Blanco 1mm', thickness: 1, color: '#f5f5f0', profile: 'flat' },
  { id: 'pvc-roble-catedral-1', name: 'PVC Roble Catedral 1mm', thickness: 1, color: '#b98e5e', profile: 'flat' },
  { id: 'pvc-negro-1', name: 'PVC Negro 1mm', thickness: 1, color: '#1a1a1a', profile: 'flat' },
  { id: 'abs-italian-noce-2', name: 'ABS Italian Noce 2mm', thickness: 2, color: '#8b5e3c', profile: 'flat' }
]

// Catálogo propio de la cuenta (tableros, tapacantos, ferretería y módulos creados
// por el usuario). Se guarda en el servidor (/api/v1/catalog/mine) para que no se
// pierda al cambiar de navegador/dispositivo o al borrar los datos del sitio; el
// IndexedDB queda como copia local para trabajar sin conexión.
//   custom_catalog_owner: cuenta cuyo catálogo está en la copia local (null = datos
//     de antes de guardar en el servidor: se suben la primera vez).
//   custom_catalog_dirty: hubo cambios que no llegaron al servidor (sin conexión):
//     se vuelven a subir en la próxima carga.
// Configuración por defecto de la cuenta ("Materiales y precios", fuera de los
// proyectos). Los precios valen para el presupuesto de TODOS los proyectos
// (salvo el que se cambie a mano dentro de un proyecto); el resto se copia al
// crear un proyecto nuevo (moneda, margen, placa, tapacanto y fondos).
export const DEFAULT_ACCOUNT = {
  currency: 'Gs',
  margin: { mode: 'factor', factor: 2.5, percent: 100 },
  edging_per_m: 0,
  material_id: 'MV-1002', // MDP Blanco Tx 18mm (MAVEQ)
  banding_all: null, // { canto_id, thickness, color, name, profile } | null
  back_material_id: null,
  back_thickness: null,
  drawer_bottom_material_id: null,
  drawer_bottom_thickness: null,
  prices: { boards: {}, canto: {}, hardware: {} },
  // Textura de cada placa: { código: { image (JPEG data URL), grain: 'vertical' |
  // 'horizontal' | 'none' (cómo corre la veta en la imagen), size_mm (cuánto mide la
  // imagen en la placa real) } }. Se ve en el 3D y en la foto; si tiene veta, el
  // plano de corte la respeta.
  board_textures: {}
}
// Placas genéricas de antes → su equivalente de MAVEQ S.A. (para lo que se crea
// de ahora en más; los muebles ya hechos no se tocan). Las de 3/5,5 mm de fondo no
// tienen código MAVEQ cargado todavía: quedan como están.
export const GENERIC_TO_MAVEQ = {
  'MEL-BLA-18': 'MV-1002', 'MEL-BLA-15': 'MV-1001', 'MEL-NEG-18': 'MV-1048',
  'MEL-ROB-18': 'MV-1004', 'MEL-NOG-18': 'MV-1003', 'MDF-CRU-18': 'MV-1013'
}
export const maveqEquivalent = (code) => GENERIC_TO_MAVEQ[code] || code

export function normalizeDefaults(d = {}) {
  const base = JSON.parse(JSON.stringify(DEFAULT_ACCOUNT))
  if (d.material_id) d = { ...d, material_id: maveqEquivalent(d.material_id) }
  return {
    ...base,
    ...d,
    margin: { ...base.margin, ...(d.margin || {}) },
    board_textures: { ...(d.board_textures || {}) },
    prices: {
      boards: { ...(d.prices?.boards || {}) },
      canto: { ...(d.prices?.canto || {}) },
      hardware: { ...(d.prices?.hardware || {}) }
    }
  }
}
const isCustomCanto = (c) => c.id.startsWith('canto-')
const plain = (v) => JSON.parse(JSON.stringify(v))
// Une por id: lo local primero (puede tener cambios más nuevos) + lo del servidor que falte
const mergeById = (local, remote) => {
  const ids = new Set(local.map((x) => x.id))
  return [...local, ...remote.filter((x) => !ids.has(x.id))]
}
let pushChain = Promise.resolve()

export const useCatalogStore = defineStore('catalog', {
  state: () => ({
    templates: [...MODULE_TEMPLATES],
    materials: [],
    hardware: [],
    cantos: [...DEFAULT_CANTOS],
    defaults: normalizeDefaults()
  }),
  getters: {
    // Placas para elegir (Apariencia, figuras, pintar): las de MAVEQ S.A.
    // precargadas (código MV-…) y las que cargó la cuenta. Las genéricas de
    // antes (MEL-BLA-18…) quedan en el catálogo solo para que los proyectos
    // viejos sigan calculando, pero ya no se ofrecen.
    // Con partner oficial (defaults.price_source, p. ej. MAVEQ en Paraguay) solo se
    // ofrece lo que tiene precio en su lista; lo demás queda en el catálogo para que
    // los proyectos que ya lo usan sigan dibujándose, pero no se elige.
    priceLock: (s) => s.defaults.price_source || null,
    boardChoices: (s) => s.materials.filter((m) => (m.type === 'melamina' || m.type === 'mdf') &&
      (s.defaults.price_source ? s.defaults.prices.boards[m.code] != null : (String(m.code).startsWith('MV-') || m.custom))),
    cantoChoices: (s) => (s.defaults.price_source
      ? s.cantos.filter((c) => {
        const tone = cantoTone(c.name, c.color)
        return s.defaults.prices.canto[cantoRowName(c.thickness, tone)] != null || s.defaults.prices.canto[cantoRowName(c.thickness, null)] != null
      })
      : s.cantos),
    hardwareChoices: (s) => (s.defaults.price_source
      ? s.hardware.filter((h) => (s.defaults.price_source.hardware_codes || []).includes(h.code) || s.defaults.prices.hardware[h.name] != null)
      : s.hardware),
    materialColors: (s) => Object.fromEntries(
      s.materials.filter((m) => m.color_hex).map((m) => [m.code, m.color_hex])
    ),
    boardTextures: (s) => s.defaults.board_textures || {}
  },
  actions: {
    // Una placa con textura veteada tiene veta: el corte no rota sus piezas.
    applyTextureGrain() {
      const tex = this.defaults.board_textures || {}
      for (const m of this.materials) {
        if (m.has_grain_base === undefined) m.has_grain_base = !!m.has_grain
        m.has_grain = m.has_grain_base || (!!tex[m.code]?.image && tex[m.code].grain !== 'none')
      }
    },
    // Placas y herrajes que creó el partner oficial en su panel (defaults.partner_items):
    // se suman al catálogo; si el código ya existe, manda el del partner.
    addPartnerItems() {
      const extra = this.defaults.partner_items || {}
      for (const [list, items] of [['materials', extra.materials || []], ['hardware', extra.hardware || []]]) {
        if (!items.length) continue
        const codes = new Set(items.map((x) => x.code))
        this[list] = [...this[list].filter((x) => !codes.has(x.code)), ...items]
      }
    },
    async setBoardTexture(code, value) {
      const next = { ...(this.defaults.board_textures || {}) }
      if (value) next[code] = value
      else delete next[code]
      const ok = await this.saveDefaults({ board_textures: next })
      this.applyTextureGrain()
      return ok
    },
    async load() {
      await this.syncCustomsFromServer()
      await this.loadCustomTemplates()
      this.defaults = normalizeDefaults((await db.kv.get('account_defaults'))?.value || {})
      const customCantos = (await db.kv.get('custom_cantos'))?.value || []
      this.cantos = [...DEFAULT_CANTOS, ...customCantos]
      const customMats = (await db.kv.get('custom_materials'))?.value || []
      const customHw = (await db.kv.get('custom_hardware'))?.value || []
      try {
        const [mats, hw] = await Promise.all([
          axios.get('/api/v1/catalog/materials'),
          axios.get('/api/v1/catalog/hardware')
        ])
        this.materials = [...mats.data, ...customMats]
        this.hardware = [...hw.data, ...customHw]
        this.addPartnerItems()
        // Cache offline del catálogo
        await db.kv.bulkPut([
          { key: 'materials', value: mats.data },
          { key: 'hardware', value: hw.data }
        ])
      } catch {
        // Sin conexión: restaurar desde IndexedDB
        this.materials = [...((await db.kv.get('materials'))?.value || []), ...customMats]
        this.hardware = [...((await db.kv.get('hardware'))?.value || []), ...customHw]
        this.addPartnerItems()
      }
      this.applyTextureGrain()
    },
    // Trae el catálogo propio de la cuenta y actualiza la copia local. Sin sesión o
    // sin conexión no toca nada (se sigue con la copia local).
    async syncCustomsFromServer() {
      const auth = useAuthStore()
      if (!auth.accessToken) return
      let remote
      try {
        remote = (await axios.get('/api/v1/catalog/mine', { headers: { Authorization: `Bearer ${auth.accessToken}` } })).data
      } catch {
        return
      }
      const owner = (await db.kv.get('custom_catalog_owner'))?.value ?? null
      const dirty = !!(await db.kv.get('custom_catalog_dirty'))?.value
      const local = {
        materials: (await db.kv.get('custom_materials'))?.value || [],
        hardware: (await db.kv.get('custom_hardware'))?.value || [],
        cantos: (await db.kv.get('custom_cantos'))?.value || [],
        templates: await db.modules.toArray()
      }
      const keys = ['materials', 'hardware', 'cantos', 'templates']
      let next
      let mustPush = false
      if (owner === null || (owner === remote.user_id && dirty)) {
        // Primera vez en este navegador (datos solo locales) o cambios sin subir: unir y subir
        next = Object.fromEntries(keys.map((k) => [k, mergeById(local[k], remote[k] || [])]))
        mustPush = true
      } else {
        // El servidor manda (misma cuenta sin cambios pendientes, u otra cuenta en este navegador)
        next = Object.fromEntries(keys.map((k) => [k, remote[k] || []]))
      }
      // Materiales y precios: el servidor manda (también se editan desde el panel
      // web), salvo cambios hechos acá sin conexión, que se suben primero.
      next.defaults = remote.defaults || {}
      const localDefaults = (await db.kv.get('account_defaults'))?.value
      if ((await db.kv.get('account_defaults_dirty'))?.value && localDefaults) {
        try {
          next.defaults = (await axios.patch('/api/v1/catalog/mine/defaults', localDefaults, { headers: { Authorization: `Bearer ${auth.accessToken}` } })).data
          await db.kv.put({ key: 'account_defaults_dirty', value: false })
        } catch {
          next.defaults = localDefaults
        }
      }
      await db.kv.bulkPut([
        { key: 'custom_materials', value: plain(next.materials) },
        { key: 'custom_hardware', value: plain(next.hardware) },
        { key: 'custom_cantos', value: plain(next.cantos) },
        { key: 'account_defaults', value: plain(next.defaults) },
        { key: 'custom_catalog_owner', value: remote.user_id },
        { key: 'custom_catalog_dirty', value: mustPush }
      ])
      await db.transaction('rw', db.modules, async () => {
        await db.modules.clear()
        await db.modules.bulkPut(plain(next.templates))
      })
      if (mustPush) await this.pushCustomsToServer()
    },
    // Sube el catálogo propio completo. En cola (un PUT a la vez, en orden) para que
    // un guardado viejo nunca pise a uno nuevo. Si falla queda marcado para reintentar.
    pushCustomsToServer() {
      pushChain = pushChain.then(async () => {
        const auth = useAuthStore()
        const body = {
          materials: plain((await db.kv.get('custom_materials'))?.value || []),
          hardware: plain((await db.kv.get('custom_hardware'))?.value || []),
          cantos: plain((await db.kv.get('custom_cantos'))?.value || []),
          templates: plain(await db.modules.toArray())
        }
        try {
          if (!auth.accessToken) throw new Error('Sin sesión')
          const { data } = await axios.put('/api/v1/catalog/mine', body, { headers: { Authorization: `Bearer ${auth.accessToken}` } })
          await db.kv.bulkPut([
            { key: 'custom_catalog_owner', value: data.user_id },
            { key: 'custom_catalog_dirty', value: false }
          ])
        } catch {
          await db.kv.put({ key: 'custom_catalog_dirty', value: true })
        }
      })
      return pushChain
    },
    // Guarda cambios de la configuración de cuenta (parcial; prices se une por tipo
    // y un precio vacío lo borra, para volver al del catálogo).
    // Aplica un cambio solo en pantalla (sin guardar): lo que se escribe se ve al
    // instante aunque el guardado vaya después (si no, un redibujado lo pisaba).
    previewDefaults(patch) {
      const next = normalizeDefaults({ ...this.defaults, ...patch })
      if (patch.prices) {
        for (const k of ['boards', 'canto', 'hardware']) {
          next.prices[k] = { ...this.defaults.prices[k], ...(patch.prices[k] || {}) }
          for (const [name, v] of Object.entries(next.prices[k])) {
            if (v === null || v === '' || Number.isNaN(v)) delete next.prices[k][name]
          }
        }
      }
      this.defaults = next
      return next
    },
    async saveDefaults(patch) {
      const next = this.previewDefaults(patch)
      await db.kv.put({ key: 'account_defaults', value: plain(next) })
      // Solo el cambio (PATCH): no pisa lo que se haya cargado desde el panel web.
      const auth = useAuthStore()
      try {
        if (!auth.accessToken) throw new Error('Sin sesión')
        const { data } = await axios.patch('/api/v1/catalog/mine/defaults', plain(patch), { headers: { Authorization: `Bearer ${auth.accessToken}` } })
        this.defaults = normalizeDefaults(data)
        await db.kv.put({ key: 'account_defaults', value: plain(data) })
        return true
      } catch {
        // Sin conexión: queda guardado en el dispositivo y se sube en la próxima carga.
        await db.kv.put({ key: 'account_defaults_dirty', value: true })
        return false
      }
    },
    // Ferretería propia: bisagras, tiradores, luces, tornillos, tarugos, etc.
    // Queda en el catálogo para siempre y se puede agregar manualmente a cualquier proyecto.
    async addHardware({ name, type, unit, price, dimensions }) {
      const item = {
        id: `hw-${Date.now()}`,
        code: `CUSTOM-${name.replace(/\s+/g, '-').toUpperCase().slice(0, 20)}`,
        name,
        type: type || 'otro',
        unit: unit || 'unidad',
        dimensions: dimensions || null,
        price: price || 0,
        custom: true
      }
      this.hardware.push(item)
      const customs = this.hardware.filter((h) => h.custom)
      await db.kv.put({ key: 'custom_hardware', value: JSON.parse(JSON.stringify(customs)) })
      this.pushCustomsToServer()
      return item
    },
    async updateHardware(id, patch) {
      const hw = this.hardware.find((h) => h.id === id && h.custom)
      if (!hw) return
      Object.assign(hw, patch)
      const customs = this.hardware.filter((h) => h.custom)
      await db.kv.put({ key: 'custom_hardware', value: JSON.parse(JSON.stringify(customs)) })
      this.pushCustomsToServer()
    },
    async deleteHardware(id) {
      const hw = this.hardware.find((h) => h.id === id)
      if (!hw) return
      if (hw.custom) {
        this.hardware = this.hardware.filter((h) => h.id !== id)
        const customs = this.hardware.filter((h) => h.custom)
        await db.kv.put({ key: 'custom_hardware', value: JSON.parse(JSON.stringify(customs)) })
      this.pushCustomsToServer()
      } else {
        await axios.delete(`/api/v1/admin/catalog/hardware/${id}`)
        this.hardware = this.hardware.filter((h) => h.id !== id)
      }
    },
    // Materiales/tableros propios: nombre, espesor, color, tamaño de tablero y precio
    async addMaterial({ name, thickness, color, board_w, board_h, price }) {
      const mat = {
        id: `mat-${Date.now()}`,
        code: `CUSTOM-${name.replace(/\s+/g, '-').toUpperCase().slice(0, 16)}-${Math.round(thickness)}`,
        name: `${name} ${thickness}mm`,
        thickness_mm: thickness,
        color_hex: color,
        type: 'melamina',
        has_grain: false,
        board_w: board_w || 2750,
        board_h: board_h || 1830,
        price: price || 0,
        custom: true
      }
      this.materials.push(mat)
      const customs = this.materials.filter((m) => m.custom)
      await db.kv.put({ key: 'custom_materials', value: JSON.parse(JSON.stringify(customs)) })
      this.pushCustomsToServer()
      return mat
    },
    // Editar/eliminar un tablero propio. Nunca toca `code` (es lo que usan las
    // piezas ya generadas como material_id) — solo los datos mostrables/de precio.
    async updateMaterial(id, patch) {
      const mat = this.materials.find((m) => m.id === id && m.custom)
      if (!mat) return
      Object.assign(mat, patch)
      const customs = this.materials.filter((m) => m.custom)
      await db.kv.put({ key: 'custom_materials', value: JSON.parse(JSON.stringify(customs)) })
      this.pushCustomsToServer()
    },
    // Ítems propios: se borran solo del IndexedDB local. Ítems del catálogo
    // base (compartido por todas las cuentas): pide el borrado físico al
    // backend, que lo rechaza si la cuenta no es admin (ver admin.py).
    async deleteMaterial(id) {
      const mat = this.materials.find((m) => m.id === id)
      if (!mat) return
      if (mat.custom) {
        this.materials = this.materials.filter((m) => m.id !== id)
        const customs = this.materials.filter((m) => m.custom)
        await db.kv.put({ key: 'custom_materials', value: JSON.parse(JSON.stringify(customs)) })
      this.pushCustomsToServer()
      } else {
        await axios.delete(`/api/v1/admin/catalog/materials/${id}`)
        this.materials = this.materials.filter((m) => m.id !== id)
      }
    },
    boardSizes() {
      return Object.fromEntries(
        this.materials.filter((m) => m.board_w).map((m) => [m.code, { width: m.board_w, height: m.board_h }])
      )
    },
    async loadCustomTemplates() {
      const customs = await db.modules.toArray()
      this.templates = [...MODULE_TEMPLATES, ...customs]
    },
    // Guardar módulo propio (spec §8.2): aparece en la biblioteca, pestaña Custom
    async saveCustomTemplate(template) {
      await db.modules.put(template)
      await this.loadCustomTemplates()
      this.pushCustomsToServer()
    },
    async deleteCustomTemplate(id) {
      await db.modules.delete(id)
      await this.loadCustomTemplates()
      this.pushCustomsToServer()
    },
    async addCanto({ name, thickness, color, price, profile }) {
      const canto = { id: `canto-${Date.now()}`, name, thickness, color, price: price || 0, profile: profile || 'flat' }
      this.cantos.push(canto)
      const customs = this.cantos.filter((c) => c.id.startsWith('canto-'))
      await db.kv.put({ key: 'custom_cantos', value: JSON.parse(JSON.stringify(customs)) })
      this.pushCustomsToServer()
      return canto
    },
    async updateCanto(id, patch) {
      const canto = this.cantos.find((c) => c.id === id && c.id.startsWith('canto-'))
      if (!canto) return
      Object.assign(canto, patch)
      const customs = this.cantos.filter((c) => c.id.startsWith('canto-'))
      await db.kv.put({ key: 'custom_cantos', value: JSON.parse(JSON.stringify(customs)) })
      this.pushCustomsToServer()
    },
    async deleteCanto(id) {
      if (!this.cantos.some((c) => c.id === id && c.id.startsWith('canto-'))) return
      this.cantos = this.cantos.filter((c) => c.id !== id)
      const customs = this.cantos.filter((c) => c.id.startsWith('canto-'))
      await db.kv.put({ key: 'custom_cantos', value: JSON.parse(JSON.stringify(customs)) })
      this.pushCustomsToServer()
    }
  }
})
