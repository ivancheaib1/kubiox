<template>
  <div v-if="accessGranted" class="designer" @mousedown.capture="onPopupMouseDown">
    <!-- Desplegables y selector de color propios: se abren siempre adentro de la
         pantalla (los del navegador se salían por la derecha desde la bandeja). -->
    <TraySelectMenu ref="selectMenu" />
    <TrayColorMenu ref="colorMenu" />
    <header v-if="!isPro" class="topbar">
      <!-- Izquierda: marca y nombre del proyecto -->
      <div class="tb-left">
        <span class="brand"><span class="brand-mark" aria-hidden="true"></span><strong>Kubiox</strong></span>
        <input class="project-name" :value="project.current.metadata.name" aria-label="Nombre del proyecto"
          @change="project.setName($event.target.value)" />
        <span v-if="offline.pending" class="pending" :title="`${offline.pending} cambio(s) sin sincronizar`">{{ offline.pending }}</span>
      </div>

      <!-- Centro: Diseñá con IA -->
      <div class="tb-center">
        <button v-if="auth.isLoggedIn" class="ai-btn" :class="{ locked: aiLocked }"
          :title="aiLocked ? 'Incluido en planes superiores: subí de nivel' : 'Armá un ambiente completo con IA'" @click="showDesign = true">
          <span class="ai-spark" aria-hidden="true">✨</span><span class="lbl">Diseñá con IA</span><span v-if="aiLocked" aria-hidden="true">🔒</span>
        </button>
      </div>

      <!-- Derecha: acciones agrupadas -->
      <div class="tb-right">
        <button v-if="!isPro" class="tool-btn" title="Medir el ambiente con la cámara" @click="openMeasure">📷<span class="lbl">Medir</span></button>

        <div v-if="!isPro" class="tb-menu">
          <button class="tool-btn" :class="{ active: openMenu === 'import' }" @click="toggleMenu('import')">⤓<span class="lbl">Importar</span> ▾</button>
          <div v-if="openMenu === 'import'" class="tb-dropdown">
            <button class="dd-item" @click="showImportPlan = true; openMenu = null">🗺 Importar plano (imagen o PDF)</button>
            <button class="dd-item" @click="showImportModel = true; openMenu = null">🧊 Importar 3D (SketchUp, .obj, .glb)</button>
            <button v-if="project.guides.length" class="dd-item" @click="project.clearGuides(); openMenu = null">✕ Borrar guías</button>
          </div>
        </div>

        <div v-if="!isPro" class="tb-menu view-menu">
          <button class="tool-btn" :class="{ active: openMenu === 'view' }" @click="toggleMenu('view')">👁<span class="lbl">Ver</span> ▾</button>
          <div v-if="openMenu === 'view'" class="tb-dropdown view-dropdown">
            <label class="view-item">
              <input type="checkbox" :checked="settings.uiMode === 'pro'" @change="settings.setUiMode($event.target.checked ? 'pro' : 'classic')" />
              Interfaz Pro (cinta y navegador)
            </label>
            <label v-if="settings.uiMode !== 'pro'" class="view-item">
              <input type="checkbox" :checked="project.showToolbox" @change="project.toggleToolbox()" />
              Ver caja de herramientas
            </label>
            <label v-if="project.refPlan" class="view-item">
              <input type="checkbox" :checked="project.refPlan.visible"
                @change="project.setRefPlanView({ visible: $event.target.checked })" />
              Plano de referencia
            </label>
            <label class="view-item">
              <input type="checkbox" :checked="project.roofView.show"
                @change="project.setRoofView({ show: $event.target.checked })" />
              Techo
            </label>
            <label class="view-item">
              <input type="checkbox" :checked="settings.controls.open"
                @change="settings.setControls({ open: $event.target.checked })" />
              Controles para mover (flechas)
            </label>
            <p class="view-section">Calidad del 3D</p>
            <label v-for="q in QUALITY_OPTS" :key="q.id" class="view-item">
              <input type="radio" name="quality3d" :checked="settings.quality3d === q.id" @change="settings.setQuality3d(q.id)" />
              {{ q.label }}
            </label>
            <p class="view-section">Transparencia (alcance)</p>
            <label class="view-item">
              <input type="radio" name="transparentScope" value="all" :checked="project.transparentScope === 'all'"
                @change="project.setTransparentScope('all')" />
              Todo
            </label>
            <label class="view-item">
              <input type="radio" name="transparentScope" value="module" :checked="project.transparentScope === 'module'"
                @change="project.setTransparentScope('module')" />
              Módulo seleccionado
            </label>
            <label class="view-item">
              <input type="radio" name="transparentScope" value="piece" :checked="project.transparentScope === 'piece'"
                @change="project.setTransparentScope('piece')" />
              Pieza seleccionada
            </label>
            <p class="view-section">Abrir puertas (alcance)</p>
            <label class="view-item">
              <input type="radio" name="openScope" value="all" :checked="project.openScope === 'all'"
                @change="project.setOpenScope('all')" />
              Todos los módulos
            </label>
            <label class="view-item">
              <input type="radio" name="openScope" value="selected" :checked="project.openScope === 'selected'"
                @change="project.setOpenScope('selected')" />
              Solo el módulo seleccionado
            </label>
          </div>
        </div>

        <button v-if="!isPro" class="tool-btn icon tutorial-menu-btn" :class="{ on: tutorial.visible.value }" @click="tutorial.toggle()"
          :title="tutorial.visible.value ? 'Ocultar tutoriales' : 'Mostrar tutoriales (YouTube)'"
          :aria-label="tutorial.visible.value ? 'Ocultar tutoriales' : 'Mostrar tutoriales'">
          <svg viewBox="0 0 24 17" width="20" height="14" aria-hidden="true">
            <rect width="24" height="17" rx="4.5" fill="#ff0000" />
            <path d="M9.6 4.8v7.4l6.4-3.7z" fill="#fff" />
          </svg>
        </button>
        <button v-if="crmEnabled && !isPro" class="tool-btn" title="CRM: cliente, etapa, cobros y seguimientos de este proyecto" @click="showCrm = true">📊<span class="lbl">CRM</span></button>
        <button v-if="!isPro" class="tool-btn" title="PDF, Excel, SketchUp, etiquetas y presupuesto" @click="onProAction('export')">⬇<span class="lbl">Exportar</span></button>
        <button class="tool-btn cloud" @click="cloudSave">☁<span class="lbl">{{ auth.isLoggedIn ? 'Guardar' : 'Ingresar' }}</span></button>
        <button v-if="!isPro" class="tool-btn icon" :title="isDark ? 'Modo claro' : 'Modo oscuro'" :aria-label="isDark ? 'Modo claro' : 'Modo oscuro'"
          @click="settings.setTheme(isDark ? 'light' : 'dark')">{{ isDark ? '☀️' : '🌙' }}</button>

        <AccountMenu :user="auth.user" :api-ok="apiOk" :online="offline.online" :version="appVersion" :install-state="installState" links
          @settings="showSettings = true" @install="onProAction('install')" @logout="showLogoutConfirm = true" />
        <span class="clock" :title="clockTitle"><b>{{ clock.time }}</b><span class="sec">:{{ clock.sec }}</span></span>
      </div>
      <span v-if="cloudMsg" class="cloud-msg" :class="{ err: cloudErr }">{{ cloudMsg }}</span>
    </header>
    <!-- Interfaz Pro: cinta con pestañas (Configuración → Interfaz; la clásica sigue disponible). -->
    <ProRibbon v-if="isPro" :can-install="installState === 'install' || installState === 'ios-hint'" :crm="crmEnabled" @action="onProAction">
      <template #left>
        <span class="pro-brand" title="Kubiox"><span class="brand-mark" aria-hidden="true"></span></span>
        <input class="pro-name" :value="project.current.metadata.name" aria-label="Nombre del proyecto"
          @change="project.setName($event.target.value)" />
        <span v-if="offline.pending" class="pending" :title="`${offline.pending} cambio(s) sin sincronizar`">{{ offline.pending }}</span>
        <button class="pro-hist" :disabled="!project.canUndo" title="Deshacer (Ctrl+Z)" aria-label="Deshacer" @click="project.undo()">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 14L4 9l5-5 M4 9h10a6 6 0 010 12h-3" /></svg>
        </button>
        <button class="pro-hist" :disabled="!project.canRedo" title="Rehacer (Ctrl+Y)" aria-label="Rehacer" @click="project.redo()">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 14l5-5-5-5 M20 9H10a6 6 0 000 12h3" /></svg>
        </button>
      </template>
      <template #right>
        <span v-if="cloudMsg" class="pro-msg" :class="{ err: cloudErr }">{{ cloudMsg }}</span>
        <button v-if="auth.isLoggedIn" class="pro-ai" :class="{ locked: aiLocked }"
          :title="aiLocked ? 'Incluido en planes superiores: subí de nivel' : 'Armá un ambiente completo con IA'" @click="showDesign = true">
          <span aria-hidden="true">✨</span> Diseñá con IA<span v-if="aiLocked" aria-hidden="true"> 🔒</span>
        </button>
        <!-- Guardar está en Archivo (y Ctrl+S); acá solo queda Ingresar si no hay sesión. -->
        <button v-if="!auth.isLoggedIn" class="pro-save" title="Ingresar para guardar" @click="cloudSave">Ingresar</button>
        <AccountMenu :user="auth.user" :api-ok="apiOk" :online="offline.online" :version="appVersion" :install-state="installState"
          @settings="showSettings = true" @install="onProAction('install')" @logout="showLogoutConfirm = true" />
      </template>
    </ProRibbon>
    <ProModuleBar v-if="isPro" />
    <div class="editor-stage" :class="{ 'pro-nav-open': proNavDocked, 'pro-mode': isPro && !isPhone, 'pro-tools-on': proTools, 'pro-tools-labels': proTools && settings.proToolbar.labels !== false, coarse, [`tools-${settings.proToolbar.dock}`]: proTools, 'tray-min': !settings.proTray }">
      <ThreeViewer class="viewer" />
      <FloorPlan2D v-if="project.planView" class="viewer plan-layer" />
      <div class="view-switch" role="group" aria-label="Vista">
        <button type="button" :class="{ on: !project.planView }" @click="project.setPlanView(false)">3D</button>
        <button type="button" :class="{ on: project.planView }" @click="project.setPlanView(true)">2D</button>
      </div>
      <ProToolbar v-if="proTools" :touch="coarse" />
      <ProNavigator v-if="proNavDocked" class="stage-nav" @action="onProAction" />
      <ProDialogs :dialog="proDialog" @close="proDialog = null" />
      <ProGallery v-if="isPro" />
      <div v-if="isPhone && !proTools && project.railExpanded" class="rail-backdrop" @click="project.toggleRail(false)"></div>
      <EditorRail v-if="!isPhone && project.showToolbox && !isPro" class="stage-rail" @upsell="(msg) => flash(msg, true)" />
      <EditorRail v-if="isPhone && !proTools" drawer :rail-expanded="project.railExpanded" class="stage-rail" @upsell="(msg) => flash(msg, true)" />
      <button v-if="isPhone && !proTools" class="rail-toggle" @click="project.toggleRail()" title="Herramientas">☰</button>
      <StatusLine />
      <PaintPalette />
      <SectionPanel />
      <SketchOptionsBar />
      <MetroBar />
      <TutorialBox />
      <HoleBar />
      <EditorTray :hide-icons="isPro" />
      <!-- Interfaz Pro: propiedades en la bandeja fija de la derecha (estilo SketchUp). -->
      <ProTray v-if="proTools" @action="onProAction" />
      <template v-else>
      <RightPanel v-if="project.selectedModuleId" />
      <DrawnSolidPanel v-if="project.selectedDrawnSolidId && !project.selectedModuleId" />
      <!-- Mismo anclaje (right:12px; top:64px) que DrawnSolidPanel: se excluyen
           mutuamente para que no se apilen uno encima del otro. -->
      <CutPanel v-if="project.selectedCutId && !project.selectedModuleId && !project.selectedDrawnSolidId" />
      <FloorPanel v-if="project.selectedFloor" />
      <OpeningPanel v-if="project.selectedOpeningIndex !== null && !project.selectedModuleId" />
      <AccessoryPanel v-if="project.selectedAccessoryId && !project.selectedModuleId" />
      <RefPlanPanel v-if="project.selectedRefPlan" />
      </template>
      <ContextBar />
      <MoveControls />
      <NavCluster v-if="!project.planView" />
    </div>
    <ProStatusBar v-if="proTools" />
    <ExportModal v-if="showExport" @close="showExport = false" @action="(a) => { showExport = false; onProAction(a, true) }" />
    <RenderPhotoModal v-if="showRenderPhoto" :dashboard-origin="dashboardOrigin" @close="showRenderPhoto = false" />
    <CarpenterPrompt v-if="carpenterAsk" mode="modal" @continue="() => { exportCheck = carpenterAsk; carpenterAsk = null }" />
    <ExportCheckModal v-if="exportCheck" @cancel="exportCheck = null" @ok="runCheckedExport" />
    <SendOrderModal v-if="showSendOrder" @close="showSendOrder = false" />
    <NewProjectModal v-if="showNewProject" @close="showNewProject = false" @create="createNewProject" />
    <NewProjectModal v-if="newProjectStart" start :initial-client-id="newProjectStart.clientId" @close="newProjectStart = null" @start="startNewProject" />
    <ClientPickModal v-if="clientPick" :reason="clientPick.reason" :limited="clientPick.limited" @close="clientPick = null" @saved="onClientSaved" />
    <RoomMeasureAR v-if="showMeasure" @close="showMeasure = false" @measured="onMeasured" @traced="onTraced" />
    <ImportPlanModal v-if="showImportPlan" @close="showImportPlan = false" />
    <ImportModelModal v-if="showImportModel" @close="showImportModel = false" />
    <DesignWizardModal v-if="showDesign" :access="aiAccess" :dashboard-origin="dashboardOrigin" @close="showDesign = false" />
    <SettingsModal v-if="showSettings" @close="showSettings = false" />
    <CrmQuickModal v-if="showCrm" :dashboard-origin="dashboardOrigin" @close="showCrm = false" />
    <AuthModal v-if="showAuth" @close="showAuth = false" @success="onAuthSuccess" />
    <LogoutConfirmModal v-if="showLogoutConfirm" @close="showLogoutConfirm = false" @confirm="confirmLogout" />
    <div v-if="showIosHint" class="ios-hint-backdrop" @click="showIosHint = false">
      <div class="ios-hint" @click.stop>
        <p><strong>Instalar en iPhone / iPad</strong></p>
        <p>Tocá <strong>Compartir</strong> ⬆️ y elegí <strong>“Agregar a inicio”</strong>.</p>
        <button class="tool-btn" @click="showIosHint = false">Entendido</button>
      </div>
    </div>
  </div>
  <div v-else class="access-gate">
    <div class="gate-card">
      <strong>Kubiox</strong>
      <p v-if="!auth.isLoggedIn">Necesitás iniciar sesión para usar el diseñador.</p>
      <p v-else>Necesitás un plan activo para usar el diseñador.</p>
      <button v-if="!auth.isLoggedIn" class="tool-btn" @click="showAuth = true">Iniciar sesión</button>
      <a v-else class="tool-btn" :href="`${dashboardOrigin}/me/plan`">Ver planes</a>
    </div>
    <AuthModal v-if="showAuth" @close="showAuth = false" @success="onGateAuthSuccess" />
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount, watch, defineAsyncComponent } from 'vue'
import { useRouter } from 'vue-router'
import axios from 'axios'
// Three.js (~150KB gz) se carga en chunk aparte para mantener liviano el bundle inicial
const ThreeViewer = defineAsyncComponent(() => import('../components/viewer/ThreeViewer.vue'))
import EditorRail from '../components/editor/EditorRail.vue'
import EditorTray from '../components/editor/EditorTray.vue'
import ContextBar from '../components/editor/ContextBar.vue'
import MoveControls from '../components/editor/MoveControls.vue'
import NavCluster from '../components/editor/NavCluster.vue'
const FloorPlan2D = defineAsyncComponent(() => import('../components/viewer/FloorPlan2D.vue'))
import StatusLine from '../components/editor/StatusLine.vue'
import PaintPalette from '../components/editor/PaintPalette.vue'
import SectionPanel from '../components/editor/SectionPanel.vue'
import SketchOptionsBar from '../components/editor/SketchOptionsBar.vue'
import MetroBar from '../components/editor/MetroBar.vue'
import HoleBar from '../components/editor/HoleBar.vue'
import RightPanel from '../components/ui/RightPanel.vue'
import FloorPanel from '../components/ui/FloorPanel.vue'
import OpeningPanel from '../components/ui/OpeningPanel.vue'
import AccessoryPanel from '../components/ui/AccessoryPanel.vue'
import RefPlanPanel from '../components/ui/RefPlanPanel.vue'
import DrawnSolidPanel from '../components/ui/DrawnSolidPanel.vue'
import CutPanel from '../components/ui/CutPanel.vue'
// Se carga recién cuando se abre (no pesa en el arranque del editor).
const ExportModal = defineAsyncComponent(() => import('../components/ui/ExportModal.vue'))
import CarpenterPrompt, { shouldAskCarpenter } from '../components/ui/CarpenterPrompt.vue'
import ProRibbon from '../components/pro/ProRibbon.vue'
import AccountMenu from '../components/editor/AccountMenu.vue'
const ClientPickModal = defineAsyncComponent(() => import('../components/editor/ClientPickModal.vue'))
const NewProjectModal = defineAsyncComponent(() => import('../components/editor/NewProjectModal.vue'))
import ProNavigator from '../components/pro/ProNavigator.vue'
import ProToolbar from '../components/pro/ProToolbar.vue'
import ProModuleBar from '../components/pro/ProModuleBar.vue'
import ProTray from '../components/pro/ProTray.vue'
import ProStatusBar from '../components/pro/ProStatusBar.vue'
import TraySelectMenu from '../components/pro/TraySelectMenu.vue'
import TrayColorMenu from '../components/pro/TrayColorMenu.vue'
const selectMenu = ref(null)
const colorMenu = ref(null)
function onPopupMouseDown(e) {
  colorMenu.value?.onMouseDown(e)
  if (!e.defaultPrevented) selectMenu.value?.onMouseDown(e)
}
import ProDialogs from '../components/pro/ProDialogs.vue'
import ProGallery from '../components/pro/ProGallery.vue'
const RenderPhotoModal = defineAsyncComponent(() => import('../components/ui/RenderPhotoModal.vue'))
const showRenderPhoto = ref(false)
// Antes de la primera exportación de la sesión: "¿Ya tenés carpintero?" (se puede apagar).
const carpenterAsk = ref(null)
const ExportCheckModal = defineAsyncComponent(() => import('../components/ui/ExportCheckModal.vue'))
const SendOrderModal = defineAsyncComponent(() => import('../components/ui/SendOrderModal.vue'))
const ImportPlanModal = defineAsyncComponent(() => import('../components/editor/ImportPlanModal.vue'))
const ImportModelModal = defineAsyncComponent(() => import('../components/editor/ImportModelModal.vue'))
const DesignWizardModal = defineAsyncComponent(() => import('../components/editor/DesignWizardModal.vue'))
const SettingsModal = defineAsyncComponent(() => import('../components/editor/SettingsModal.vue'))
const CrmQuickModal = defineAsyncComponent(() => import('../components/editor/CrmQuickModal.vue'))
import TutorialBox from '../components/editor/TutorialBox.vue'
import { useTutorialBox } from '../composables/useTutorialBox'
import { getViewerApi } from '../components/viewer/viewerApi.js'
const AuthModal = defineAsyncComponent(() => import('../components/modals/AuthModal.vue'))
const LogoutConfirmModal = defineAsyncComponent(() => import('../components/modals/LogoutConfirmModal.vue'))
import { useProjectStore } from '../stores/project'
import { useCatalogStore } from '../stores/catalog'
import { useOfflineStore } from '../stores/offline'
import { useAuthStore } from '../stores/auth'
import { useSettingsStore, SHORTCUT_ACTIONS, comboFromEvent } from '../stores/settings'
import { pickBootSource, remoteBootPlan } from './bootProject.js'
// Medir con cámara: se carga recién al tocar el botón (trae Three/WebXR y no hace falta antes).
import buildStamp, { appVersion } from 'virtual:build-stamp'
const RoomMeasureAR = defineAsyncComponent(() => import('../components/ar/RoomMeasureAR.vue'))
import { useInstallPrompt } from '../composables/useInstallPrompt'

const { state: installState, promptInstall } = useInstallPrompt()
const router = useRouter()
const showIosHint = ref(false)
const apiOk = ref(false)
const showExport = ref(false)
const showImportPlan = ref(false)
const showImportModel = ref(false)
const showAuth = ref(false)
const showLogoutConfirm = ref(false)
const cloudMsg = ref('')
const cloudErr = ref(false)
const accessGranted = ref(false)
// Menús de la barra (Importar / Ver / Cuenta): uno abierto a la vez.
const openMenu = ref(null)
function toggleMenu(key) { openMenu.value = openMenu.value === key ? null : key }
const QUALITY_OPTS = [{ id: 'auto', label: 'Automática' }, { id: 'basic', label: 'Básica (liviana)' }, { id: 'good', label: 'Buena (sombras y reflejos)' }, { id: 'high', label: 'Alta' }]
const themeTick = ref(0)
const isDark = computed(() => { themeTick.value; settings.theme; return document.documentElement.dataset.theme === 'dark' })
// Reloj en vivo con la fecha y hora del dispositivo (su zona horaria y formato).
const clock = ref({ date: '', time: '', sec: '' })
const clockTitle = ref('')
function tickClock() {
  const d = new Date()
  clock.value = {
    date: d.toLocaleDateString(undefined, { day: '2-digit', month: '2-digit', year: '2-digit' }),
    time: d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }),
    sec: String(d.getSeconds()).padStart(2, '0')
  }
  clockTitle.value = `${d.toLocaleString(undefined, { dateStyle: 'full', timeStyle: 'medium' })} (${Intl.DateTimeFormat().resolvedOptions().timeZone})`
}
tickClock()
const clockTimer = setInterval(tickClock, 1000)
// Fecha/hora de la versión en la zona horaria y el formato del dispositivo.
const buildLocal = (() => {
  const d = new Date(buildStamp)
  if (Number.isNaN(d.getTime())) return buildStamp
  return d.toLocaleString(undefined, { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' })
})()
const showSettings = ref(false)
// CRM (planes que lo incluyen): acceso rápido desde la barra.
const showCrm = ref(false)
const crmEnabled = ref(false)
// Diseñá con IA: abierta a todos para ver, pero solo los planes que la incluyen la usan.
const showDesign = ref(false)
const aiAccess = ref(null)
const aiLocked = computed(() => !!aiAccess.value && !aiAccess.value.allowed)
async function checkAi() {
  if (!auth.isLoggedIn || !navigator.onLine) return
  try {
    aiAccess.value = (await axios.get('/api/v1/ai/status', { headers: { Authorization: `Bearer ${auth.accessToken}` } })).data
  } catch {
    aiAccess.value = null
  }
}
async function checkCrm() {
  if (!auth.isLoggedIn || !navigator.onLine) { crmEnabled.value = false; return }
  try {
    const { data } = await axios.get('/api/v1/crm/access', { headers: { Authorization: `Bearer ${auth.accessToken}` } })
    crmEnabled.value = !!data.enabled
  } catch {
    crmEnabled.value = false
  }
}
const tutorial = useTutorialBox()
const settings = useSettingsStore()
const showMeasure = ref(false)
function openMeasure() {
  if (!project.canUseArMeasure) {
    flash('Medición con cámara disponible en los planes Carpintero o superior', true)
    return
  }
  showMeasure.value = true
}
function onMeasured(dimensions) {
  project.applyMeasuredDimensions(dimensions)
  showMeasure.value = false
}
function onTraced({ pointsMm, heightMm, thicknessMm }) {
  project.applyTracedEnvironment(pointsMm, heightMm, thicknessMm)
  showMeasure.value = false
}
// El dashboard corre en otro origen que el editor:
//  - dev por IP/localhost: mismo host, puerto 17301.
//  - bajo el dominio: el dominio base (el editor vive en app.<dominio base>).
const dashboardOrigin = (() => {
  const { origin, hostname, protocol } = window.location
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(hostname) || hostname === 'localhost') {
    return origin.replace(/:\d+$/, ':17301')
  }
  return `${protocol}//${hostname.replace(/^app\./, '')}`
})()
const project = useProjectStore()

// Igual que en EditorTray: en < 768px el rail sale como cajón y la bandeja como overlay a pantalla casi completa.
// También se trata como "teléfono" (rail en cajón) a una tablet angosta en
// vertical (hasta 1024px de ancho): el rail fijo de escritorio no entra
// cómodo ahí, y el resto del layout (FloatingPanel, etc.) ya se adapta solo
// por ancho — cambia sola al girar la pantalla porque el listener de abajo
// reacciona a cualquier cambio de esta media query, incluida la rotación.
const isPhone = ref(false)
// Interfaz Pro: cinta arriba; el navegador va acoplado a la izquierda en pantallas grandes.
const isPro = computed(() => settings.uiMode === 'pro')
// Con la barra lateral (proTools) el navegador vive en una pestaña de la bandeja.
const proNavDocked = computed(() => isPro.value && !isPhone.value && settings.proNavigator && !proTools.value)
// Barra lateral de herramientas (estilo SketchUp) en la Interfaz Pro, también en
// tablet vertical; solo en celular (< 600 px) las herramientas siguen en el cajón.
const narrowPhone = ref(typeof window !== 'undefined' && !!window.matchMedia?.('(max-width: 599px)').matches)
const proTools = computed(() => isPro.value && !narrowPhone.value)
const coarse = ref(typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches)
const showSendOrder = ref(false)
// Toda exportación pasa antes por la ventana roja de control (piezas, medidas, fondos);
// `checked`: ya se controló (acciones que vienen de la ventana de exportar).
const exportCheck = ref(null)
const isExportAction = (a) => a === 'export' || a === 'csv' || a === 'sendOrder' || a.startsWith('export3d')
function runCheckedExport() {
  const a = exportCheck.value
  exportCheck.value = null
  onProAction(a, true)
}
function onProAction(a, checked = false) {
  if (!checked && isExportAction(a)) {
    if (shouldAskCarpenter()) carpenterAsk.value = a
    else exportCheck.value = a
    return
  }
  if (a === 'export') showExport.value = true
  else if (a === 'importPlan') showImportPlan.value = true
  else if (a === 'importModel') showImportModel.value = true
  else if (a === 'measure') openMeasure()
  else if (a === 'design') showDesign.value = true
  else if (a === 'crm') { if (crmEnabled.value) showCrm.value = true; else flash('El CRM está en los planes Carpintería y Carpintería Pro', true) }
  else if (a === 'sendOrder') showSendOrder.value = true
  else if (a === 'renderPhoto') showRenderPhoto.value = true
  else if (a === 'csv') downloadMachiningCsv()
  else if (a.startsWith('route:')) router.push(a.slice(6))
  else if (a === 'tutorial') tutorial.toggle()
  else if (a === 'newProject') showNewProject.value = true
  else if (a === 'save') cloudSave()
  else if (a === 'saveAs') saveAs()
  else if (a === 'client') clientPick.value = { reason: '', limited: false }
  else if (a === 'deleteProject') deleteCurrentProject()
  else if (a === 'settings') showSettings.value = true
  else if (a === 'install') { if (installState.value === 'install') promptInstall(); else showIosHint.value = true }
  else if (a === 'hinges') flash(project.selectedModuleId ? 'Bisagras: en el panel del mueble, sección Puertas' : 'Elegí un mueble con puertas: sus bisagras se configuran en su panel', !project.selectedModuleId)
  else proDialog.value = a // params | interf | export3d:<fmt>
}
const proDialog = ref(null)
// ARCHIVO → Eliminar proyecto: lo borra de la cuenta (si estaba guardado) y abre uno nuevo.
async function deleteCurrentProject() {
  const name = project.current.metadata.name || 'este proyecto'
  if (!confirm(`¿Eliminar "${name}" de tu cuenta? No se puede deshacer.`)) return
  const id = project.current.metadata.remote_id
  if (id && auth.isLoggedIn) {
    try {
      await axios.delete(`/api/v1/projects/${id}`, { headers: { Authorization: `Bearer ${auth.accessToken}` } })
    } catch (e) {
      if (e.response?.status !== 404) { flash('No se pudo eliminar (¿sin conexión?). Probá de nuevo.', true); return }
    }
  }
  project.dirty = false
  window.location.assign('/?new=1')
}
async function downloadMachiningCsv() {
  const [{ generateBOM }, { buildMachiningCsv }] = await Promise.all([import('../engine/BOM.js'), import('../exporters/machiningCsv.js')])
  const materialsByCode = Object.fromEntries(catalog.materials.map((m) => [m.code, m]))
  const excludedKeys = project.current.config.excluded_bom_keys || []
  const bom = generateBOM(project.bomModules, materialsByCode, project.current.extras, { excludedKeys }).filter((r) => !excludedKeys.includes(r.key))
  const { text } = buildMachiningCsv({ modules: project.bomModules, bom, materialsByCode, excludedKeys })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }))
  a.download = `${(project.current.metadata.name || 'proyecto').replace(/[^\w\- ]+/g, '').trim() || 'proyecto'} - corte y mecanizado.csv`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}
const mq = window.matchMedia('(max-width: 767px), (max-width: 1024px) and (orientation: portrait)')
const mqNarrow = window.matchMedia('(max-width: 599px)')
const syncIsPhone = () => { isPhone.value = mq.matches; narrowPhone.value = mqNarrow.matches }
syncIsPhone()
const catalog = useCatalogStore()
const offline = useOfflineStore()
const auth = useAuthStore()

function flash(msg, isError = false) {
  cloudMsg.value = msg
  cloudErr.value = isError
  setTimeout(() => { cloudMsg.value = '' }, 4000)
}

async function cloudSave() {
  if (!auth.isLoggedIn) {
    showAuth.value = true
    openMenu.value = null // cerrar el ⋮ al abrir el modal de ingreso
    return
  }
  try {
    await project.saveToCloud()
    flash('Guardado en la nube ✓')
  } catch (e) {
    if (askClient(e)) return
    // Paywall (spec §16): límite del plan gratis
    flash(detailText(e) || 'Error al guardar', true)
  }
}
// ARCHIVO → Guardar como: una copia nueva en la cuenta, con otro nombre. El
// proyecto abierto pasa a ser la copia (el original queda como estaba).
async function saveAs() {
  if (!auth.isLoggedIn) { showAuth.value = true; return }
  const base = project.current.metadata.name || 'Proyecto'
  const name = prompt('Guardar como — nombre de la copia:', `${base} (copia)`)
  if (!name || !name.trim()) return
  const prevId = project.current.metadata.remote_id, prevName = base
  project.current.metadata.remote_id = null
  project.setName(name.trim())
  try {
    await project.saveToCloud()
    flash(`Guardado como "${name.trim()}" ✓`)
  } catch (e) {
    project.current.metadata.remote_id = prevId
    project.setName(prevName)
    if (askClient(e)) return
    flash(detailText(e) || 'No se pudo guardar la copia', true)
  }
}
// Plan con 1 proyecto por cliente: si el servidor pide cliente (o el elegido ya tiene
// su proyecto), se abre la ventana para elegirlo/crearlo en vez de solo avisar.
const clientPick = ref(null) // { reason, limited } | null
// ARCHIVO → Nuevo: ventana con nombre y cliente; guarda el actual y abre el nuevo.
const showNewProject = ref(false)
// Ventana de inicio de un proyecto recién creado ({ clientId } | null).
const newProjectStart = ref(null)
function startNewProject({ name, clientId, action }) {
  newProjectStart.value = null
  if (name) project.setName(name)
  if (clientId !== undefined && clientId !== (project.current.metadata.client_id || null)) project.setClientId(clientId)
  if (action === 'room') { if (!project.current.environments?.length) project.createEnvironment(); project.snapshot() }
  else if (action === 'library') { if (settings.uiMode === 'pro') project.openGallery(null); else project.openLibrary() }
  else if (action) onProAction(action) // design | importPlan | measure
}
async function createNewProject({ name, clientId }) {
  clearTimeout(saveTimer)
  try { await autoSave({ snapshot: false }) } catch { /* el autoguardado local ya corrió; no frenar */ }
  project.dirty = false
  const q = new URLSearchParams({ new: '1' })
  if (clientId) q.set('client', clientId)
  if (name) q.set('name', name)
  window.location.assign(`/?${q}`)
}
const detailText = (e) => { const d = e.response?.data?.detail; return typeof d === 'string' ? d : d?.message || '' }
function askClient(e) {
  const code = e.response?.data?.detail?.code
  if (e.response?.status !== 403 || !['needs_client', 'client_full'].includes(code)) return false
  clientPick.value = { reason: detailText(e), limited: true }
  return true
}
function onClientSaved() {
  autoCloudBlocked = false
  lastCloudJson = null
  flash('Guardado en la nube ✓')
}

function onAuthSuccess() {
  offline.flush()
  cloudSave()
}

// Autosave con debounce (offline-first) + snapshot para deshacer: primero en el
// navegador y después en la nube, sin tener que tocar "Guardar en la nube".
// Un proyecto nuevo se crea en la nube solo en cuanto tiene algún mueble.
// Sin conexión, el cambio queda en la cola y se sube al reconectar.
let saveTimer = null
let autoCloudBlocked = false // ej. límite de proyectos del plan: avisar una vez, no reintentar en bucle
// Último contenido subido a la nube: seleccionar una pieza también sube `rev`
// (redibuja el 3D) pero no cambia el proyecto — en ese caso no se sube nada.
let lastCloudJson = null
async function autoSave({ snapshot }) {
  if (snapshot) project.snapshot()
  const tree = project.serialize()
  const remoteId = tree.metadata.remote_id
  const json = JSON.stringify(tree)
  // Primero SIEMPRE al dispositivo (funciona sin internet), marcando si ya está en la nube.
  await offline.saveLocal(tree.metadata.name, tree, !!remoteId && json === lastCloudJson)
  if (!auth.isLoggedIn || autoCloudBlocked) return
  if (!remoteId && !project.modules.length) return
  if (remoteId && json === lastCloudJson) return
  try {
    await project.saveToCloud()
    lastCloudJson = json
    await offline.dropQueued(project.current.metadata.remote_id)
    await offline.saveLocal(tree.metadata.name, project.serialize(), true) // guarda el remote_id recién asignado
  } catch (e) {
    const status = e.response?.status
    if (status === 402 || status === 403) {
      autoCloudBlocked = true
      if (!askClient(e)) flash(detailText(e) || 'No se pudo guardar en la nube', true)
    } else if (remoteId) {
      offline.queueChange({ action: 'update', project_id: remoteId, name: tree.metadata.name, data: tree })
    }
  }
}
watch(() => project.rev, () => {
  clearTimeout(saveTimer)
  saveTimer = setTimeout(() => autoSave({ snapshot: true }), 800)
})
// Volvió internet: subir enseguida lo hecho sin conexión (y marcar la copia como al día).
function onBackOnline() {
  clearTimeout(saveTimer)
  saveTimer = setTimeout(() => autoSave({ snapshot: false }), 1500)
}
onMounted(() => window.addEventListener('online', onBackOnline))
onBeforeUnmount(() => window.removeEventListener('online', onBackOnline))
// Precios del presupuesto (costos, margen, venta manual): no cambian la escena
// (no pasan por rev) pero se tienen que guardar solos igual.
watch(() => JSON.stringify(project.current.config?.pricing || {}), () => {
  if (!project.dirty) return // abrir un proyecto también lo cambia: eso no es una edición
  clearTimeout(saveTimer)
  saveTimer = setTimeout(() => autoSave({ snapshot: false }), 800)
})
// Botón "Guardar" del presupuesto: guarda ya (local y nube) y avisa.
watch(() => project.saveRequest, async () => {
  clearTimeout(saveTimer)
  await autoSave({ snapshot: false })
  flash(auth.isLoggedIn ? 'Guardado ✓' : 'Guardado en este dispositivo ✓')
})
// Nombre y cliente no pasan por rev (no cambian la escena), pero también se autoguardan
watch(() => [project.current.metadata.name, project.current.metadata.client_id, project.current.metadata.export_notes], () => {
  clearTimeout(saveTimer)
  saveTimer = setTimeout(() => autoSave({ snapshot: false }), 800)
})

// Atajos de teclado configurables (⚙ Configuración, stores/settings.js).
// Ctrl+Shift+Z rehace siempre, además del atajo asignado a "Rehacer".
const ACTIONS_BY_ID = Object.fromEntries(SHORTCUT_ACTIONS.map((a) => [a.id, a]))
function onKeyDown(e) {
  if (e.key === 'Escape' && openMenu.value) {
    openMenu.value = null
    return
  }
  const tag = e.target.tagName
  if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return
  const combo = comboFromEvent(e)
  if (!combo) return
  // Archivo (fijos, como en todo programa): guardar, guardar como, abrir, nuevo.
  const fileAct = { 'ctrl+s': 'save', 'ctrl+shift+s': 'saveAs', 'ctrl+o': 'route:/proyectos', 'ctrl+n': 'newProject' }[combo]
  if (fileAct) { e.preventDefault(); onProAction(fileAct); return }
  const actionId = settings.actionByCombo[combo] || (combo === 'ctrl+shift+z' ? 'redo' : null)
  const action = actionId && ACTIONS_BY_ID[actionId]
  if (!action) return
  // Espacio no debe scrollear la página ni re-disparar un botón enfocado; Ctrl+… no debe abrir lo del navegador
  e.preventDefault()
  action.run({ project, viewer: getViewerApi() })
}

function onWindowPointerDown(e) {
  if (openMenu.value && !e.target.closest?.('.tb-menu')) openMenu.value = null
}

onMounted(() => { mq.addEventListener('change', syncIsPhone); mqNarrow.addEventListener('change', syncIsPhone) })
onBeforeUnmount(() => {
  clearInterval(clockTimer)
  window.removeEventListener('keydown', onKeyDown)
  window.removeEventListener('pointerdown', onWindowPointerDown)
  mq.removeEventListener('change', syncIsPhone); mqNarrow.removeEventListener('change', syncIsPhone)
})

async function initDesigner() {
  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('pointerdown', onWindowPointerDown)
  // El catálogo (tapacantos/tableros propios) se espera antes de abrir el
  // proyecto: al abrirlo se regeneran los muebles, y un canto que todavía no
  // cargó dejaba el mueble sin canto. Si tarda (red lenta), se abre igual y se
  // regeneran las piezas apenas llega.
  const catalogReady = catalog.load().then(() => true, () => true)
  offline.init()
  const catalogInTime = await Promise.race([catalogReady, new Promise((r) => setTimeout(() => r(false), 6000))])

  // ?project=<id> abre ese proyecto puntual de la nube; sin id, se restaura el
  // autoguardado local si existe (offline.loadLocal — ver bootProject.js) para no
  // perder trabajo si la pestaña se recargó sin ese parámetro (ej. al volver de
  // exportar un PDF en una tablet); recién si no hay ninguno de los dos, arranca
  // en blanco (el store ya nace con un proyecto vacío por defecto).
  const urlParams = new URLSearchParams(location.search)
  const remoteId = urlParams.get('project')
  const forceNew = urlParams.get('new') === '1'
  const localTree = (remoteId || forceNew) ? null : await offline.loadLocal()
  const bootSource = pickBootSource(remoteId, !!localTree, forceNew)
  if (bootSource === 'cloud' && auth.isLoggedIn) {
    // La copia del dispositivo puede tener trabajo hecho sin internet: no pisarla.
    const localRec = await offline.loadLocalRecord()
    const plan = remoteBootPlan(remoteId, localRec, navigator.onLine)
    const openLocal = (msg) => { project.loadProject(localRec.data); flash(msg) }
    if (plan === 'local') {
      openLocal(navigator.onLine
        ? 'Se abrió la versión de este dispositivo: tenía cambios sin subir (se suben solos).'
        : 'Sin conexión: abriste la copia guardada en este dispositivo. Se sube sola al volver internet.')
    } else {
      try {
        await project.loadFromCloud(remoteId)
        // Recién bajado de la nube: la copia local queda igual (no hace falta volver a subirlo).
        const tree = project.serialize()
        lastCloudJson = JSON.stringify(tree)
        await offline.saveLocal(tree.metadata.name, tree, true)
      } catch {
        if (plan === 'cloud-or-local') openLocal('Sin conexión con el servidor: abriste la copia guardada en este dispositivo.')
        else flash('No se pudo cargar el proyecto (sin conexión y sin copia en este dispositivo).', true)
      }
    }
  } else if (bootSource === 'local') {
    project.loadProject(localTree)
  } else {
    // En blanco: nace con la moneda, margen y materiales por defecto de la cuenta.
    await catalogReady
    project.applyAccountDefaults(catalog.defaults)
  }
  if (!catalogInTime) catalogReady.then(() => project.refreshPiecesFromCatalog())

  // ?client=<id> viene de "+ Nuevo proyecto" en el dashboard (MyProjects.vue),
  // que ya pide los datos del cliente ANTES de abrir el editor — así el
  // proyecto nuevo nace con el cliente puesto, sin tener que elegirlo de
  // nuevo al exportar. Solo aplica a proyecto nuevo: uno cargado (cloud/local)
  // ya trae su propio cliente, si tiene.
  const clientId = urlParams.get('client')
  if (forceNew && clientId) project.setClientId(clientId)
  // ?name= viene de la ventana "Nuevo proyecto" del editor.
  const newName = urlParams.get('name')
  if (forceNew && newName) project.setName(newName.slice(0, 120))
  if (forceNew) {
    // Ya creado: se saca ?new=1 de la URL. Si quedaba, recargar la página (tablet
    // que se duerme, volver de un PDF…) arrancaba OTRA VEZ en blanco y se perdía
    // lo hecho (el autoguardado local se ignora con new=1).
    const clean = new URLSearchParams(location.search)
    for (const k of ['new', 'client', 'name']) clean.delete(k)
    history.replaceState(null, '', location.pathname + (clean.toString() ? `?${clean}` : ''))
    // Proyecto nuevo desde el dashboard: ventana de inicio (nombre, cliente
    // opcional y por dónde empezar). Desde la ventana del editor ya vino con nombre.
    if (!newName) newProjectStart.value = { clientId: clientId || '' }
  }

  try {
    const { data } = await axios.get('/api/v1/health')
    apiOk.value = data.status === 'ok'
    offline.flush()
  } catch {
    apiOk.value = false
  }
}

// El link "Abrir Diseñador 3D" del dashboard agrega #access=... para entrar ya
// logueado (dashboard y PWA son apps separadas, en puertos distintos, con
// sesiones independientes en localStorage).
async function consumeAuthHandoff() {
  if (!location.hash) return
  const params = new URLSearchParams(location.hash.slice(1))
  const access = params.get('access')
  if (!access) return
  const refresh = params.get('refresh')
  history.replaceState(null, '', location.pathname + location.search)
  try {
    await auth.loginWithTokens(access, refresh)
  } catch {
    auth.logout()
  }
}

async function checkAccess() {
  await consumeAuthHandoff()
  if (!auth.isLoggedIn) {
    accessGranted.value = false
    return
  }
  // Sin conexión: entrar con el token guardado. NO desloguear por falta de red —
  // se revalida al reconectar (con un reload). Antes, offline, fetchMe() fallaba
  // con error de red y el catch deslogueaba → quedabas afuera sin poder volver.
  if (!navigator.onLine) {
    accessGranted.value = true
    await initDesigner()
    return
  }
  try {
    await auth.fetchMe()
  } catch (e) {
    const st = e?.response?.status
    if (st === 401 || st === 403) {
      auth.logout()
      accessGranted.value = false
      return
    }
    // Falla de red (el server no respondió): entrar con lo cacheado, sin desloguear.
    accessGranted.value = true
    await initDesigner()
    return
  }
  if (auth.user?.role === 'admin') {
    accessGranted.value = true
    checkCrm()
    checkAi()
    await initDesigner()
    return
  }
  try {
    const { data } = await axios.get('/api/v1/subscriptions/current', {
      headers: { Authorization: `Bearer ${auth.accessToken}` }
    })
    accessGranted.value = !!data
    auth.setPlanCode(data?.plan ?? null)
    if (!project.canUseRealisticRender) project.setRealisticRender(false)
  } catch (e) {
    // Sin respuesta del server (offline / caído): confiar en el último estado
    // conocido y dejar entrar; si es un rechazo real (4xx), bloquear.
    accessGranted.value = !e?.response
  }
  if (accessGranted.value) {
    checkCrm()
    checkAi()
    await initDesigner()
  }
}

async function onGateAuthSuccess() {
  showAuth.value = false
  await checkAccess()
}

function confirmLogout() {
  showLogoutConfirm.value = false
  auth.logout()
  window.location.reload()
}

onMounted(checkAccess)
</script>

<style scoped>
.designer {
  display: flex; flex-direction: column;
  overflow: hidden; /* nada (un menú, una tarjeta) puede agregar barras de scroll y correr el editor */
  height: 100vh; /* fallback */
  height: 100dvh; /* gana donde hay soporte: deja ContextBar/NavCluster sobre la barra del navegador móvil */
  background: var(--su-bg); color: var(--su-text);
}
/* Barra superior: tres zonas que nunca se pisan (izquierda: proyecto; centro:
   Diseñá con IA; derecha: acciones). En pantallas angostas se esconden los
   textos (.lbl) y quedan los íconos; en celular, la barra pasa a dos filas. */
.topbar {
  position: relative; z-index: 45; /* sobre los paneles (40), bajo los modales (50) */
  display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, auto); align-items: center; gap: 10px;
  min-height: 54px; padding: 8px 12px; color: var(--su-text);
  background: color-mix(in srgb, var(--su-panel) 86%, transparent);
  -webkit-backdrop-filter: saturate(180%) blur(20px); backdrop-filter: saturate(180%) blur(20px);
  border-bottom: 1px solid var(--su-border);
}
.tb-left { display: flex; align-items: center; gap: 10px; min-width: 0; }
.tb-center { display: flex; justify-content: center; }
.tb-right { display: flex; align-items: center; justify-content: flex-end; gap: 6px; min-width: 0; }
.brand { display: inline-flex; align-items: center; gap: 7px; flex-shrink: 0; font-size: 1rem; letter-spacing: -0.02em; }
.brand-mark { width: 22px; height: 22px; border-radius: 7px; background: linear-gradient(135deg, #2b7fc4, #7c3aed); box-shadow: inset 0 -6px 0 rgba(0, 0, 0, 0.18); }
.project-name {
  flex: 0 1 220px; min-width: 80px; height: 34px; box-sizing: border-box; padding: 0 12px;
  background: color-mix(in srgb, var(--su-text) 7%, transparent); border: 1px solid transparent; border-radius: 10px;
  color: var(--su-text); font-size: 0.86rem; font-weight: 600;
  transition: background-color 0.18s ease, border-color 0.18s ease;
}
.project-name:hover { background: color-mix(in srgb, var(--su-text) 11%, transparent); }
.project-name:focus { background: var(--su-panel); border-color: var(--su-accent); outline: none; box-shadow: 0 0 0 3px var(--su-accent-soft); }
.pending {
  flex-shrink: 0; font-size: 0.72rem; font-weight: 700; padding: 3px 8px; border-radius: 999px;
  background: color-mix(in srgb, var(--su-danger) 14%, transparent); color: var(--su-danger);
}

/* Diseñá con IA: degradado que se mueve. */
.ai-btn {
  display: inline-flex; align-items: center; gap: 8px; height: 38px; padding: 0 18px;
  border: none; border-radius: 999px; cursor: pointer; white-space: nowrap;
  color: #fff; font-size: 0.86rem; font-weight: 700; letter-spacing: -0.01em;
  background: var(--ai-gradient); background-size: 300% 300%; animation: ai-flow 6s ease infinite;
  box-shadow: 0 6px 18px -6px rgba(124, 58, 237, 0.65);
  transition: transform 0.15s ease, box-shadow 0.15s ease;
}
.ai-btn:hover { transform: translateY(-1px); box-shadow: 0 10px 24px -8px rgba(124, 58, 237, 0.8); }
.ai-btn:active { transform: scale(0.97); }
.ai-btn.locked { opacity: 0.85; }
.ai-spark { font-size: 1rem; }

/* Botones de acción: cápsulas planas, colores del tema. */
.tool-btn {
  --btn-bg: color-mix(in srgb, var(--su-text) 8%, transparent);
  --btn-bg-hover: color-mix(in srgb, var(--su-text) 14%, transparent);
  --btn-fg: var(--su-text);
  box-sizing: border-box; height: 34px; min-height: 34px; padding: 0 11px;
  display: inline-flex; align-items: center; justify-content: center; gap: 6px; flex-shrink: 0;
  border: none; border-radius: 999px; cursor: pointer;
  background: var(--btn-bg); color: var(--btn-fg);
  font-size: 0.78rem; font-weight: 600; white-space: nowrap; text-decoration: none;
  -webkit-tap-highlight-color: transparent;
  transition: background-color 0.18s ease, transform 0.12s ease;
}
.tool-btn:hover { background: var(--btn-bg-hover); }
.tool-btn:active { transform: scale(0.96); }
.tool-btn:focus-visible { outline: 3px solid var(--su-accent-soft); outline-offset: 1px; }
.tool-btn.icon { width: 34px; padding: 0; }
.tool-btn.active { --btn-bg: var(--su-accent-soft); --btn-fg: var(--su-accent); }
.tool-btn.cloud { --btn-bg: var(--su-accent); --btn-bg-hover: color-mix(in srgb, var(--su-accent) 85%, #000); --btn-fg: #fff; }
.tutorial-menu-btn { opacity: 0.7; }
.tutorial-menu-btn.on, .tutorial-menu-btn:hover { opacity: 1; }
.avatar {
  width: 34px; height: 34px; border-radius: 50%; border: 2px solid transparent; cursor: pointer; flex-shrink: 0;
  background: linear-gradient(135deg, #2b7fc4, #7c3aed); color: #fff; font-size: 0.74rem; font-weight: 800;
}
.avatar.active, .avatar:hover { border-color: var(--su-accent-soft); }
.clock { font-size: 0.7rem; color: var(--su-text-dim); white-space: nowrap; font-variant-numeric: tabular-nums; flex-shrink: 0; }
.clock b { font-weight: 700; color: var(--su-text); }
.clock .sec { color: var(--su-text-faint); font-size: 0.62rem; }

/* Menús desplegables */
.tb-menu { position: relative; flex-shrink: 0; }
.tb-dropdown {
  position: absolute; top: calc(100% + 8px); left: 0; z-index: 20; min-width: 230px;
  display: flex; flex-direction: column; gap: 2px; padding: 6px;
  background: var(--su-panel); border: 1px solid var(--su-border); border-radius: 14px;
  box-shadow: var(--su-shadow-float); white-space: nowrap;
}
.tb-dropdown.right { left: auto; right: 0; }
.tb-dropdown.view-dropdown { padding: 10px 12px; gap: 4px; }
.dd-item {
  display: flex; align-items: center; gap: 8px; width: 100%; min-height: 36px; padding: 0 10px;
  border: none; border-radius: 9px; background: none; color: var(--su-text); cursor: pointer;
  font-size: 0.84rem; text-align: left; text-decoration: none;
}
.dd-item:hover { background: var(--su-panel-2); }
.dd-item.danger { color: var(--su-danger); }
.dd-head { margin: 4px 10px 6px; font-size: 0.78rem; font-weight: 700; color: var(--su-text-dim); overflow: hidden; text-overflow: ellipsis; max-width: 240px; }
.dd-theme { display: flex; align-items: center; gap: 4px; padding: 6px 10px; font-size: 0.8rem; color: var(--su-text-dim); }
.dd-theme span { margin-right: auto; }
.dd-theme button { height: 28px; padding: 0 10px; border-radius: 8px; border: 1px solid var(--su-border); background: none; color: var(--su-text); cursor: pointer; font-size: 0.74rem; }
.dd-theme button.on { background: var(--su-accent); border-color: var(--su-accent); color: #fff; }
.dd-meta { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin: 4px 10px; font-size: 0.7rem; color: var(--su-text-faint); }
.api-status { font-size: 0.7rem; font-weight: 600; padding: 3px 9px; border-radius: 999px; color: var(--su-danger); background: color-mix(in srgb, var(--su-danger) 12%, transparent); }
.api-status.ok { color: var(--su-ok); background: color-mix(in srgb, var(--su-ok) 14%, transparent); }
.api-dot { display: inline-block; width: 7px; height: 7px; border-radius: 50%; background: currentColor; margin-right: 5px; vertical-align: 1px; }
.cloud-msg {
  position: absolute; top: calc(100% + 6px); right: 12px; z-index: var(--su-z-modal);
  max-width: min(360px, calc(100vw - 24px)); padding: 8px 12px; border-radius: 12px; font-size: 0.78rem;
  background: var(--su-panel); color: var(--su-text-dim); box-shadow: var(--su-shadow-float); border: 1px solid var(--su-border);
}
.cloud-msg.err { color: var(--su-danger); }

/* Menos ancho: primero se van los textos de los botones, después el reloj. */
@media (max-width: 1380px) { .tb-right .lbl { display: none; } .tb-right .tool-btn:not(.icon) { padding: 0 10px; } }
@media (max-width: 1100px) { .clock { display: none; } .brand strong { display: none; } }
@media (max-width: 860px) {
  .topbar { grid-template-columns: minmax(0, 1fr) auto; }
  .tb-center { grid-column: 2; grid-row: 1; }
  .tb-right { grid-column: 1 / -1; grid-row: 2; justify-content: flex-start; overflow-x: auto; scrollbar-width: none; padding-bottom: 2px; }
  .tb-right::-webkit-scrollbar { display: none; }
  .tb-dropdown { position: fixed; top: 104px; left: 8px !important; right: 8px !important; max-height: calc(100dvh - 120px); overflow-y: auto; }
  .tutorial-menu-btn { display: none; }
}
@media (max-width: 480px) { .ai-btn .lbl { display: none; } .ai-btn { padding: 0 14px; } }
.editor-stage { position: relative; flex: 1; overflow: hidden; }
.editor-stage .viewer { position: absolute; inset: 0; }
.stage-rail { position: absolute; left: 0; top: 0; bottom: 0; z-index: var(--su-z-overlay); }
.stage-nav { position: absolute; left: 0; top: 0; bottom: 0; z-index: var(--su-z-overlay); }
/* width:auto — el visor trae su propio width:100%; con left:260px eso lo hacía
   salir 260px fuera de la pantalla (la escena quedaba corrida y cortada a la derecha). */
.editor-stage.pro-nav-open .viewer { left: 260px; width: auto; }
/* Barra de herramientas acoplada (ProToolbar): el navegador y el visor le dejan
   lugar en el borde donde esté (--tl/--tr/--tt/--tb); flotando, no ocupa nada. */
.editor-stage { --pro-tools-w: 0px; --pro-tools-h: 0px; --tl: 0px; --tr: 0px; --tt: 0px; --tb: 0px; }
.editor-stage.pro-tools-on { --pro-tools-w: 46px; --pro-tools-h: 46px; }
.editor-stage.pro-tools-on.coarse { --pro-tools-w: 54px; --pro-tools-h: 54px; }
/* Con el nombre bajo cada herramienta la barra es un poco más ancha/alta */
.editor-stage.pro-tools-on.pro-tools-labels { --pro-tools-w: 58px; --pro-tools-h: 56px; }
.editor-stage.pro-tools-on.pro-tools-labels.coarse { --pro-tools-w: 66px; --pro-tools-h: 64px; }
.editor-stage.pro-tools-on.tools-left { --tl: var(--pro-tools-w); }
.editor-stage.pro-tools-on.tools-right { --tr: var(--pro-tools-w); }
.editor-stage.pro-tools-on.tools-top { --tt: var(--pro-tools-h); }
.editor-stage.pro-tools-on.tools-bottom { --tb: var(--pro-tools-h); }
.editor-stage.pro-tools-on .stage-nav { left: var(--tl); top: var(--tt); bottom: var(--tb); }
.editor-stage.pro-tools-on { --tray-w: 300px; }
.editor-stage.pro-tools-on.tray-min { --tray-w: 38px; }
.editor-stage.pro-tools-on .viewer { left: var(--tl); right: calc(var(--tr) + var(--tray-w)); top: var(--tt); bottom: var(--tb); width: auto; height: auto; }
.editor-stage.pro-tools-on.pro-nav-open .viewer { left: calc(var(--tl) + 260px); }
.editor-stage .plan-layer { z-index: 20; }
.view-switch {
  position: absolute; top: calc(var(--tt) + 12px); left: 50%; transform: translateX(-50%); z-index: var(--su-z-overlay);
  display: flex; padding: 3px; gap: 2px; border-radius: 10px; background: var(--su-panel); border: 1px solid var(--su-border); box-shadow: var(--su-shadow-float);
}
.view-switch button {
  min-width: 44px; height: 30px; border: 0; border-radius: 7px; background: none; color: var(--su-text-dim); font-weight: 700; font-size: 0.8rem; cursor: pointer;
}
.view-switch button.on { background: var(--su-accent); color: #fff; }
/* Interfaz Pro: marca, nombre y acciones en la misma fila de las pestañas. */
.pro-brand { display: flex; align-items: center; padding: 0 6px 0 2px; }
.pro-name { width: 190px; height: 28px; padding: 0 8px; margin-right: 8px; background: transparent; border: 1px solid transparent; border-radius: 5px; color: var(--su-text); font-size: 13px; font-weight: 600; }
.pro-name:hover, .pro-name:focus { border-color: var(--su-border-strong); background: var(--su-bg); outline: none; }
.pro-ai { display: flex; align-items: center; gap: 6px; height: 30px; padding: 0 14px; border: 0; border-radius: 15px; color: #fff; font-size: 12.5px; font-weight: 700; cursor: pointer;
  background: var(--ai-gradient); background-size: 300% 300%; animation: ai-flow 8s ease infinite; white-space: nowrap; }
.pro-ai.locked { filter: grayscale(.4); }
.pro-save { display: flex; align-items: center; gap: 6px; height: 30px; padding: 0 12px; border: 1px solid var(--su-accent); border-radius: 6px; background: var(--su-accent); color: var(--pro-on-accent, #fff); font-size: 12.5px; font-weight: 700; cursor: pointer; white-space: nowrap; }
.pro-save:hover { filter: brightness(1.08); }
.pro-msg { font-size: 12px; color: var(--su-ok); white-space: nowrap; }
.pro-hist { display: flex; align-items: center; justify-content: center; width: 30px; height: 30px; border: 1px solid transparent; border-radius: 6px; background: none; color: var(--su-text); cursor: pointer; }
.pro-hist:hover:not(:disabled) { background: var(--su-panel-2); border-color: var(--su-border-strong); }
.pro-hist:disabled { opacity: .35; cursor: default; }
.pro-msg.err { color: var(--su-danger); }
/* Lo que se acomodaba al rail de herramientas (tutoriales, etc.) ahora se corre del navegador. */
.editor-stage.pro-mode { --su-rail-w: var(--tl); }
.editor-stage.pro-nav-open { --su-rail-w: calc(var(--tl) + 260px); }
.editor-stage.pro-nav-open .viewer { --su-rail-w: 0px; } /* el visor ya arranca después del navegador */
.editor-stage.pro-tools-on .viewer { --su-rail-w: 0px; } /* idem, después de la barra lateral */
.rail-toggle {
  position: absolute; left: 8px; top: 8px; z-index: var(--su-z-overlay);
  width: 44px; height: 44px; min-height: var(--su-tap);
  background: var(--su-panel); border: 1px solid var(--su-border);
  border-radius: var(--su-radius); box-shadow: var(--su-shadow-float);
  color: var(--su-text); cursor: pointer;
}
.rail-backdrop { position: absolute; inset: 0; z-index: var(--su-z-overlay); background: rgba(0, 0, 0, 0.35); }
.view-item { display: flex; align-items: center; gap: 8px; font-size: 0.82rem; color: var(--su-text); cursor: pointer; }
.view-section {
  font-size: 0.7rem; text-transform: uppercase; letter-spacing: 0.03em;
  color: var(--su-text-dim); margin: 10px 0 4px;
}
.access-gate {
  min-height: 100vh; display: flex; align-items: center; justify-content: center;
  background: var(--su-bg); color: var(--su-text);
}
.gate-card {
  display: flex; flex-direction: column; gap: 12px; align-items: center; text-align: center;
  max-width: 320px; padding: 24px; border-radius: var(--su-radius);
  background: var(--su-panel); border: 1px solid var(--su-border); box-shadow: var(--su-shadow); color: var(--su-text);
}
.ios-hint-backdrop {
  position: fixed; inset: 0; background: rgba(0, 0, 0, 0.35); z-index: 210;
  display: flex; align-items: center; justify-content: center;
}
.ios-hint {
  background: var(--su-panel); border: 1px solid var(--su-border); border-radius: 12px; padding: 20px;
  max-width: 320px; display: flex; flex-direction: column; gap: 10px; font-size: 0.9rem;
}
</style>
