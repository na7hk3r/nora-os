import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  detectManualPwaPlatform,
  getPwaInstallSnapshot,
  initPwaInstallCapture,
  promptPwaInstall,
  resetPwaInstallStateForTests,
} from './pwaInstall'

const CHROME_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
const IOS_SAFARI_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1'
const MAC_SAFARI_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15'

function setUserAgent(ua: string) {
  Object.defineProperty(window.navigator, 'userAgent', { configurable: true, value: ua })
}

function setWebBridge(enabled: boolean) {
  if (enabled) {
    Object.defineProperty(window, '__NORA_WEB__', { configurable: true, writable: true, value: true })
  } else {
    delete (window as Window & { __NORA_WEB__?: boolean }).__NORA_WEB__
  }
}

function fireBeforeInstallPrompt(outcome: 'accepted' | 'dismissed' = 'accepted') {
  const prompt = vi.fn(async () => undefined)
  const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
    prompt,
    userChoice: Promise.resolve({ outcome, platform: 'web' }),
  })
  window.dispatchEvent(event)
  return { event, prompt }
}

describe('pwaInstall', () => {
  let cleanupCapture: (() => void) | null = null

  beforeEach(() => {
    resetPwaInstallStateForTests()
    setUserAgent(CHROME_UA)
    setWebBridge(false)
  })

  afterEach(() => {
    cleanupCapture?.()
    cleanupCapture = null
    resetPwaInstallStateForTests()
    setWebBridge(false)
  })

  it('detects manual install platforms only for Safari on iOS and macOS', () => {
    setUserAgent(IOS_SAFARI_UA)
    expect(detectManualPwaPlatform()).toBe('ios')
    setUserAgent(MAC_SAFARI_UA)
    expect(detectManualPwaPlatform()).toBe('mac')
    setUserAgent(CHROME_UA)
    expect(detectManualPwaPlatform()).toBeNull()
  })

  it('is not installable outside the web build', () => {
    const snapshot = getPwaInstallSnapshot()
    expect(snapshot.isWeb).toBe(false)
    expect(snapshot.canInstall).toBe(false)
  })

  it('becomes installable after capturing beforeinstallprompt and resolves the install', async () => {
    setWebBridge(true)
    cleanupCapture = initPwaInstallCapture()
    expect(getPwaInstallSnapshot().canInstall).toBe(false)

    const { event, prompt } = fireBeforeInstallPrompt('accepted')
    expect(event.defaultPrevented).toBe(true)

    const snapshot = getPwaInstallSnapshot()
    expect(snapshot.canPrompt).toBe(true)
    expect(snapshot.canInstall).toBe(true)

    await expect(promptPwaInstall()).resolves.toBe('accepted')
    expect(prompt).toHaveBeenCalledTimes(1)

    const after = getPwaInstallSnapshot()
    expect(after.installed).toBe(true)
    expect(after.canInstall).toBe(false)
  })

  it('keeps install hidden once the app is installed', () => {
    setWebBridge(true)
    cleanupCapture = initPwaInstallCapture()
    fireBeforeInstallPrompt('dismissed')

    window.dispatchEvent(new Event('appinstalled'))

    expect(getPwaInstallSnapshot().installed).toBe(true)
    expect(getPwaInstallSnapshot().canInstall).toBe(false)
  })

  it('offers manual instructions for Safari without a native prompt', () => {
    setWebBridge(true)
    setUserAgent(IOS_SAFARI_UA)

    const snapshot = getPwaInstallSnapshot()
    expect(snapshot.canPrompt).toBe(false)
    expect(snapshot.manualPlatform).toBe('ios')
    expect(snapshot.canInstall).toBe(true)
  })
})
