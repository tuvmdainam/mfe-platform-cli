// Only this tiny component consumes host React. Business React/router stay private.
import { createElement, useEffect, useRef } from 'mfe-host-react'
import config from './config.json'
import { enterMount } from './mount-context.js'

export default function IntegratedModule() {
  const ref = useRef(null)
  useEffect(() => {
    const node = ref.current
    const shadow = node.shadowRoot || node.attachShadow({ mode: 'open' })
    const container = document.createElement('div')
    shadow.append(container)
    const context = { prefix: config.prefix, scope: config.scope, automatic: Boolean(config.automaticEntry), shadowRoot: shadow, hostedByShell: true }
    const release = enterMount(container, context)
    let cleanup
    let disposed = false
    import('__MFE_MOUNT_ENTRY__').then(module => disposed ? undefined : module.mount(container, context))
      .then(value => { if (disposed) value?.(); else cleanup = value })
      .catch(error => { if (!disposed) { container.textContent = 'Không khởi động được module.'; console.error('[mfe] mount failed', error); release() } })
    return () => { disposed = true; cleanup?.(); release(); container.remove() }
  }, [])
  useEffect(() => { window.dispatchEvent(new Event('mfe:location')) })
  return createElement('div', { ref, 'data-mfe-module': config.scope })
}
