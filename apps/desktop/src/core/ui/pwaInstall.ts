import { useEffect, useState } from 'react'

export type PwaManualPlatform = 'ios' | 'mac'

export interface PwaInstallSnapshot {
  isWeb: boolean
  isStandalone: boolean
  canPrompt: boolean
  manualPlatform: PwaManualPlatform | null
  installed: boolean
  canInstall: boolean
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
}

let deferredPrompt: BeforeInstallPromptEvent | null = null
let installedInSession = false
let captureAttached = false
const listeners = new Set<() => void>()

function notify(): void {
  for (const listener of listeners) listener()
}

function hasWebBridge(): boolean {
  return typeof window !== 'undefined' && Boolean((window as Window & { __NORA_WEB__?: boolean }).__NORA_WEB__)
}

export function isStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false
  try {
    if (window.matchMedia?.('(display-mode: standalone)').matches) return true
  } catch {
    /* matchMedia may be unavailable */
  }
  return (window.navigator as Navigator & { standalone?: boolean }).standalone === true
}

/** Safari (iOS/macOS) no dispara `beforeinstallprompt`; hay que guiar al usuario. */
export function detectManualPwaPlatform(): PwaManualPlatform | null {
  if (typeof navigator === 'undefined') return null
  const ua = navigator.userAgent
  const isIOS = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)
  if (isIOS) return 'ios'
  const isSafari = /Safari\//.test(ua) && !/Chrome|Chromium|Edg\/|OPR\//.test(ua)
  if (isSafari && /Macintosh/.test(ua)) return 'mac'
  return null
}

export function getPwaInstallSnapshot(): PwaInstallSnapshot {
  const isWeb = hasWebBridge()
  const isStandalone = isStandaloneMode()
  const eligible = isWeb && !isStandalone && !installedInSession
  const canPrompt = eligible && deferredPrompt !== null
  const manualPlatform = eligible && deferredPrompt === null ? detectManualPwaPlatform() : null
  return {
    isWeb,
    isStandalone,
    canPrompt,
    manualPlatform,
    installed: installedInSession,
    canInstall: canPrompt || manualPlatform !== null,
  }
}

/**
 * Registra los listeners del navegador lo antes posible (al arrancar la app web)
 * para no perder el evento `beforeinstallprompt`.
 */
export function initPwaInstallCapture(): () => void {
  if (typeof window === 'undefined' || captureAttached) return () => {}
  captureAttached = true

  const handleBeforeInstallPrompt = (event: Event) => {
    event.preventDefault()
    deferredPrompt = event as BeforeInstallPromptEvent
    notify()
  }
  const handleInstalled = () => {
    installedInSession = true
    deferredPrompt = null
    notify()
  }

  window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
  window.addEventListener('appinstalled', handleInstalled)

  return () => {
    captureAttached = false
    window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
    window.removeEventListener('appinstalled', handleInstalled)
  }
}

export async function promptPwaInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  const event = deferredPrompt
  if (!event) return 'unavailable'
  deferredPrompt = null
  try {
    await event.prompt()
    const choice = await event.userChoice
    if (choice.outcome === 'accepted') installedInSession = true
    return choice.outcome
  } catch {
    return 'unavailable'
  } finally {
    notify()
  }
}

export function usePwaInstall(): PwaInstallSnapshot {
  const [snapshot, setSnapshot] = useState<PwaInstallSnapshot>(getPwaInstallSnapshot)

  useEffect(() => {
    const update = () => setSnapshot(getPwaInstallSnapshot())
    listeners.add(update)
    update()
    return () => {
      listeners.delete(update)
    }
  }, [])

  return snapshot
}

/** Solo para tests: limpia el estado capturado entre casos. */
export function resetPwaInstallStateForTests(): void {
  deferredPrompt = null
  installedInSession = false
  captureAttached = false
  listeners.clear()
}
