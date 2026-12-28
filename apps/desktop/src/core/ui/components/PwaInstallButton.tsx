import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Download, Share, X } from 'lucide-react'
import { useI18n } from '@core/i18n'
import { useToast } from '@core/ui/components/ToastProvider'
import { promptPwaInstall, usePwaInstall } from '../pwaInstall'

interface PwaInstallButtonProps {
  collapsed?: boolean
  variant?: 'sidebar' | 'row'
}

/**
 * Opción "Instalar app" para la PWA web.
 *
 * - Chromium/Edge: usa el prompt nativo (`beforeinstallprompt`).
 * - Safari (iOS/macOS): no existe prompt, abre una guía con los pasos.
 * - Standalone (ya instalada), Electron o navegadores no instalables: no renderiza.
 */
export function PwaInstallButton({ collapsed = false, variant = 'sidebar' }: PwaInstallButtonProps) {
  const { t } = useI18n()
  const { toast } = useToast()
  const install = usePwaInstall()
  const [helpOpen, setHelpOpen] = useState(false)
  const closeButtonRef = useRef<HTMLButtonElement | null>(null)

  useEffect(() => {
    if (!helpOpen) return
    closeButtonRef.current?.focus()
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setHelpOpen(false)
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [helpOpen])

  if (!install.canInstall) return null

  const label = t.pwa.install

  const handleClick = async () => {
    if (!install.canPrompt) {
      setHelpOpen(true)
      return
    }
    const outcome = await promptPwaInstall()
    if (outcome === 'accepted') toast.success(t.pwa.installed)
    else if (outcome === 'unavailable') toast.error(t.pwa.failed)
  }

  const button = variant === 'row' ? (
    <button
      type="button"
      onClick={() => void handleClick()}
      className="flex w-full items-center gap-3 rounded-lg border border-border bg-surface px-4 py-3 text-left transition-colors hover:border-accent/50"
    >
      <Download size={16} className="shrink-0 text-accent-light" aria-hidden />
      <span className="min-w-0">
        <span className="block text-sm font-medium text-white">{label}</span>
        <span className="block text-xs text-muted">{t.pwa.installDescription}</span>
      </span>
    </button>
  ) : (
    <button
      type="button"
      onClick={() => void handleClick()}
      aria-label={label}
      title={label}
      className={
        collapsed
          ? 'mx-auto inline-flex h-9 w-9 items-center justify-center rounded-md text-muted transition-colors hover:bg-surface-lighter hover:text-accent-light'
          : 'flex w-full items-center justify-center gap-2 rounded-md px-2 py-1.5 text-xs text-muted transition-colors hover:bg-surface-lighter hover:text-white'
      }
    >
      <Download size={14} aria-hidden />
      {!collapsed && <span>{label}</span>}
    </button>
  )

  return (
    <>
      {button}
      {helpOpen && createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-title"
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/60 px-4 backdrop-blur-xs"
          onClick={() => setHelpOpen(false)}
        >
          <section
            className="w-full max-w-sm rounded-xl border border-border bg-surface-light p-5 text-left text-white shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2">
                <Share size={16} className="shrink-0 text-accent-light" aria-hidden />
                <h2 id="pwa-install-title" className="text-base font-semibold">
                  {t.pwa.installTitle}
                </h2>
              </div>
              <button
                ref={closeButtonRef}
                type="button"
                onClick={() => setHelpOpen(false)}
                aria-label={t.common.close}
                className="rounded-md p-1 text-muted transition-colors hover:bg-surface hover:text-white"
              >
                <X size={14} aria-hidden />
              </button>
            </div>
            <p className="mt-2 text-xs text-muted">{t.pwa.installDescription}</p>
            <p className="mt-3 rounded-lg border border-border bg-surface px-3 py-2 text-xs text-white">
              {install.manualPlatform === 'mac' ? t.pwa.installMacSteps : t.pwa.installIosSteps}
            </p>
          </section>
        </div>,
        document.body,
      )}
    </>
  )
}
