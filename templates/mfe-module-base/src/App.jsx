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
  const { hasRole } = useAuth()
  const canAccess =
    hasRole('__MFE_SCOPE__.view') || hasRole('admin') || hasRole('developer')

  const hostedByShell = Boolean(__hostedByShell)
  const previewEnabled = process.env.PREVIEW_SHELL_FRAME !== 'false'
  const shouldUsePreviewFrame = previewEnabled && !hostedByShell

  useEffect(() => {
    let cancelled = false

    if (!shouldUsePreviewFrame) {
      setPreviewLoaded(true)
      return () => {
        cancelled = true
      }
    }

    import('shell/PreviewFrame')
      .then((moduleValue) => {
        if (cancelled) return
        setPreviewFrame(() => moduleValue.default || moduleValue.PreviewFrame || null)
      })
      .catch(() => {
        if (cancelled) return
        setPreviewFrame(() => null)
      })
      .finally(() => {
        if (!cancelled) setPreviewLoaded(true)
      })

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

  if (!canAccess) {
    return <Forbidden />
  }

  if (!shouldUsePreviewFrame) return routes
  if (!previewLoaded) return routes
  if (!PreviewFrame) return routes

  return <PreviewFrame moduleScope="__MFE_SCOPE__">{routes}</PreviewFrame>
}
