import React, { useEffect, useMemo, useState } from 'react'
import { Routes, Route } from 'react-router-dom'
import { useAuth } from 'shell/useAuth'
import HomePage from './pages/HomePage'
import DetailPage from './pages/DetailPage'

function Forbidden() {
  return (
    <div className="module-forbidden">
      <p className="module-forbidden-code">403</p>
      <h2>No permission</h2>
      <p>
        You need role <code>__MFE_SCOPE__.view</code> or <code>admin</code>.
      </p>
    </div>
  )
}

export default function App({ __hostedByShell = false }) {
  const [PreviewFrame, setPreviewFrame] = useState(null)
  const [previewLoaded, setPreviewLoaded] = useState(false)
  const [previewError, setPreviewError] = useState('')
  const { hasRole } = useAuth()
  const canAccess =
    hasRole('__MFE_SCOPE__.view') || hasRole('admin') || hasRole('developer')

  const hostedByShell = Boolean(__hostedByShell)
  const previewEnabled = process.env.PREVIEW_SHELL_FRAME !== 'false'
  const shellUrl = process.env.REACT_APP_SHELL_URL || 'http://localhost:6978'
  const shellPort = (() => {
    try {
      const parsed = new URL(shellUrl)
      return parsed.port || (parsed.protocol === 'https:' ? '443' : '80')
    } catch {
      return '6978'
    }
  })()
  const shouldUsePreviewFrame = previewEnabled && !hostedByShell

  useEffect(() => {
    let cancelled = false

    if (!shouldUsePreviewFrame) {
      setPreviewError('')
      setPreviewFrame(() => null)
      setPreviewLoaded(true)
      return () => {
        cancelled = true
      }
    }

    const loadPreviewShellFrame = async () => {
      setPreviewLoaded(false)
      setPreviewError('')

      try {
        const moduleValue = await import('shell/PreviewFrame')
        if (cancelled) return
        const Component = moduleValue.default || moduleValue.PreviewFrame || null
        if (Component) {
          setPreviewFrame(() => Component)
          return
        }
        throw new Error('shell/PreviewFrame exports is empty')
      } catch (previewFrameError) {
        try {
          const legacyLayoutModule = await import('shell/Layout')
          if (cancelled) return
          const LegacyLayout = legacyLayoutModule.default || legacyLayoutModule.Layout || null

          if (!LegacyLayout) {
            throw new Error('shell/Layout exports is empty')
          }

          setPreviewFrame(() =>
            function LegacyShellFrame({ children, moduleScope }) {
              return <LegacyLayout moduleScope={moduleScope}>{children}</LegacyLayout>
            },
          )
          setPreviewError(
            `Không tìm thấy shell/PreviewFrame, đã fallback qua shell/Layout: ${previewFrameError?.message || 'unknown error'}`,
          )
          return
        } catch (legacyLayoutError) {
          if (cancelled) return
          setPreviewFrame(() => null)
          setPreviewError(
            `Không load được shell preview layout. PreviewFrame: ${previewFrameError?.message || 'unknown'} | Layout: ${legacyLayoutError?.message || 'unknown'}`,
          )
          if (typeof console !== 'undefined') {
            console.warn(
              '[module-template] Failed to load shell preview frame',
              previewFrameError,
              legacyLayoutError,
            )
          }
        }
      } finally {
        if (!cancelled) setPreviewLoaded(true)
      }
    }

    loadPreviewShellFrame()

    return () => {
      cancelled = true
    }
  }, [shouldUsePreviewFrame])

  const routes = useMemo(
    () => (
      <Routes>
        <Route index element={<HomePage />} />
        <Route path="profile/:id" element={<DetailPage />} />
      </Routes>
    ),
    [],
  )

  if (hostedByShell && !canAccess) {
    return <Forbidden />
  }

  if (!shouldUsePreviewFrame) return routes
  if (!previewLoaded) return routes
  if (!PreviewFrame) {
    return (
      <>
        {previewError ? (
          <div className="module-preview-alert">
            <strong>Preview shell chưa sẵn sàng.</strong>
            <p>{previewError}</p>
            <p>
              Hãy chạy/restart shell-app ở cổng <code>{shellPort}</code> với expose{' '}
              <code>./PreviewFrame</code>.
            </p>
          </div>
        ) : null}
        {routes}
      </>
    )
  }

  return <PreviewFrame moduleScope="__MFE_SCOPE__">{routes}</PreviewFrame>
}
