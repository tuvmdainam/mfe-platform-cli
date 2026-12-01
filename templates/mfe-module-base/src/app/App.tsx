import React from 'react'
import AppRoutes from './AppRoutes'
import AccessDenied from '../components/AccessDenied'
import { MODULE_SCOPE } from '../lib/moduleMeta'
import { useShellAuth } from '../hooks/useShellAuth'
import { useShellI18n } from '../hooks/useShellI18n'
import { useShellPreviewFrame } from '../hooks/useShellPreviewFrame'

type AppProps = {
  __hostedByShell?: boolean
}

export default function App({ __hostedByShell = false }: AppProps) {
  const { hasRole } = useShellAuth()
  const { t } = useShellI18n()
  const hostedByShell = Boolean(__hostedByShell)
  const canAccess =
    hasRole(`${MODULE_SCOPE}.view`) || hasRole('admin') || hasRole('developer')
  const previewEnabled = process.env.PREVIEW_SHELL_FRAME !== 'false'
  const shouldUsePreviewFrame = previewEnabled && !hostedByShell
  const { PreviewFrame, previewLoaded, previewError, shellPort } =
    useShellPreviewFrame(shouldUsePreviewFrame)

  const routes = <AppRoutes hostedByShell={hostedByShell} />

  if (hostedByShell && !canAccess) {
    return <AccessDenied scope={MODULE_SCOPE} />
  }

  if (!shouldUsePreviewFrame || !previewLoaded || !PreviewFrame) {
    return (
      <>
        {shouldUsePreviewFrame && previewLoaded && previewError ? (
          <div className="module-preview-alert">
            <strong>{t(`${MODULE_SCOPE}.preview.unavailable.title`)}</strong>
            <p>{previewError}</p>
            <p>
              {t(`${MODULE_SCOPE}.preview.unavailable.hint`, { port: String(shellPort) })}
            </p>
          </div>
        ) : null}
        {routes}
      </>
    )
  }

  return <PreviewFrame moduleScope={MODULE_SCOPE}>{routes}</PreviewFrame>
}
