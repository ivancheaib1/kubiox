import { ref, computed, onMounted, onBeforeUnmount } from 'vue'

// Estado del botón "Instalar app":
//  'install'   → Android/desktop con el evento beforeinstallprompt listo.
//  'ios-hint'  → iOS, que nunca dispara ese evento (instalación manual).
//  'hidden'    → ya instalada, o sin evento y no-iOS.
// Puro y testeable.
export function resolveInstallState({ deferredPrompt, isStandalone, isIOS }) {
  if (isStandalone) return 'hidden'
  if (deferredPrompt) return 'install'
  if (isIOS) return 'ios-hint'
  return 'hidden'
}

export function useInstallPrompt() {
  const deferredPrompt = ref(null)
  const installed = ref(false)

  const isStandalone = () =>
    window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true
  const isIOS = /iphone|ipad|ipod/i.test(window.navigator.userAgent)

  const onBIP = (e) => { e.preventDefault(); deferredPrompt.value = e }
  const onInstalled = () => { installed.value = true; deferredPrompt.value = null }

  onMounted(() => {
    window.addEventListener('beforeinstallprompt', onBIP)
    window.addEventListener('appinstalled', onInstalled)
  })
  onBeforeUnmount(() => {
    window.removeEventListener('beforeinstallprompt', onBIP)
    window.removeEventListener('appinstalled', onInstalled)
  })

  const state = computed(() =>
    installed.value ? 'hidden' : resolveInstallState({
      deferredPrompt: deferredPrompt.value, isStandalone: isStandalone(), isIOS
    })
  )

  async function promptInstall() {
    if (!deferredPrompt.value) return
    deferredPrompt.value.prompt()
    await deferredPrompt.value.userChoice
    deferredPrompt.value = null
  }

  return { state, promptInstall }
}
