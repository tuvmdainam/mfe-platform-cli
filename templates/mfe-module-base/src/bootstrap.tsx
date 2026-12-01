import { StandaloneShellProvider } from '@dnu/mfe-shell-runtime'
import '@dnu/mfe-shell-runtime/styles.css'
import api from './lib/shellRuntimeApi'
import { resolveShellUrl } from './lib/runtimeConfig'
import { MODULE_SCOPE } from './lib/moduleMeta'
import React from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { QueryClientProvider } from '@tanstack/react-query'
import App from './App'
import { bootstrapStandaloneAuth } from './lib/api'
import queryClient from './services/queryClient'

const container = document.getElementById('root')
if (!container) {
  throw new Error('Root element #root not found')
}
const root = createRoot(container)

const start = async () => {
  // Standalone mode must self-provide design-system CSS.
  // In federated mode, shell-app is the single owner of DS global styles.
  if (process.env.STANDALONE === 'true') {
    await Promise.all([
      import('@sth87/shadcn-design-system/theme.css'),
      import('@sth87/shadcn-design-system/index.css'),
      import('@sth87/shadcn-design-system/animation.css'),
    ])
  }

  const authReady = await bootstrapStandaloneAuth()
  if (!authReady) {
    return
  }

  root.render(
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <StandaloneShellProvider api={api} moduleScope={MODULE_SCOPE} shellUrl={resolveShellUrl()} tenantDomain={process.env.REACT_APP_TENANT_DOMAIN || window.location.host}><App /></StandaloneShellProvider>
      </BrowserRouter>
    </QueryClientProvider>,
  )
}

void start()
