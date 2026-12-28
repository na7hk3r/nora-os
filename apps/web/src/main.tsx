import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { StrictMode } from 'react'
import { App } from '@/App'
import { I18nProvider } from '@core/i18n'
import { NoraLogoMark } from '@core/ui/components/NoraLogo'
import { initBridges } from './bridge/bootstrap'
import { initPwaInstallCapture } from '@core/ui/pwaInstall'
import '@/index.css'

// Captura `beforeinstallprompt` antes de que arranque el boot (sql.js tarda),
// para que el botón "Instalar app" no pierda el evento.
initPwaInstallCapture()

function registerServiceWorker() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch((err) => {
      console.warn('Service Worker registration failed', err)
    })
  })
}

registerServiceWorker()

function NoraWeb() {
  const [ready, setReady] = useState(false)
  const [error, setError] = useState<Error | null>(null)

  useEffect(() => {
    initBridges()
      .then(() => setReady(true))
      .catch((e) => setError(e))
  }, [])

  if (error) {
    return (
      <div className="flex h-screen items-center justify-center bg-base px-4 text-foreground">
        <div className="w-full max-w-md border border-border bg-surface px-10 py-8 text-center">
          <NoraLogoMark size={64} glow className="mx-auto mb-4" />
          <p className="text-base font-medium">Nora no pudo iniciar</p>
          <pre className="mt-2 max-w-md text-left text-xs text-red-400 break-words">{error.message}</pre>
        </div>
      </div>
    )
  }

  if (!ready) {
    return (
      <div className="flex h-screen items-center justify-center bg-base px-4 text-foreground">
        <div className="w-full max-w-md border border-border bg-surface px-10 py-8 text-center">
          <NoraLogoMark size={64} glow className="mx-auto mb-4 animate-pulse" />
          <p className="mt-2 text-base font-medium">Iniciando Nora…</p>
        </div>
      </div>
    )
  }

  return (
    <StrictMode>
      <I18nProvider>
        <App />
      </I18nProvider>
    </StrictMode>
  )
}

createRoot(document.getElementById('root')!).render(<NoraWeb />)
