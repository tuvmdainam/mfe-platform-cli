let current
const styles = new Map()
function attach(key, css) {
  if (!current || current.styles.has(key)) return
  const style = document.createElement('style')
  style.dataset.mfeStyle = key
  style.textContent = css.replaceAll(':root', ':host').replace(/\bhtml\s*\{/g, ':host {')
  current.shadowRoot.prepend(style)
  current.styles.set(key, style)
}
export function registerStyle(key, css) { styles.set(key, css); attach(key, css) }
export function enterMount(element, context) {
  if (current) throw new Error('Module đã được mount; cần cleanup trước khi mount lại.')
  const position = location.pathname.indexOf(context.prefix)
  current = { ...context, element, styles: new Map(), routers: [], basename: context.hostedByShell ? (position >= 0 ? location.pathname.slice(0, position) + context.prefix : context.prefix) : (context.basename || '/') }
  for (const [key, css] of styles) attach(key, css)
  const instance = current
  let stopNavigation = () => {}
  if (context.hostedByShell && context.automatic) {
    let notified = location.href
    const notify = () => {
      if (current !== instance || location.href === notified || !location.pathname.startsWith(instance.basename)) return
      notified = location.href
      window.dispatchEvent(new PopStateEvent('popstate', { state: history.state }))
    }
    const originalPush = history.pushState
    const originalReplace = history.replaceState
    const push = function (...args) { const value = originalPush.apply(this, args); queueMicrotask(notify); return value }
    const replace = function (...args) { const value = originalReplace.apply(this, args); queueMicrotask(notify); return value }
    history.pushState = push; history.replaceState = replace
    window.addEventListener('mfe:location', notify)
    stopNavigation = () => {
      window.removeEventListener('mfe:location', notify)
      if (history.pushState === push) history.pushState = originalPush
      if (history.replaceState === replace) history.replaceState = originalReplace
    }
  }
  return () => { stopNavigation(); for (const router of instance.routers) router.dispose(); for (const style of instance.styles.values()) style.remove(); if (current === instance) current = undefined }
}
export function routerBasename(fallback) { return current?.basename || fallback }
export function portalContainer() { return current?.element }

// Module-level data routers must be recreated per mount, including a new preview basename.
export function managedRouter(factory) {
  const instances = new WeakMap()
  const resolve = () => {
    if (!current) throw new Error('Router accessed outside module mount')
    let router = instances.get(current)
    if (!router) { router = factory(); instances.set(current, router); current.routers.push(router) }
    return router
  }
  return new Proxy({}, {
    get(_target, key) { const router = resolve(); const value = router[key]; return typeof value === 'function' ? value.bind(router) : value },
    set(_target, key, value) { resolve()[key] = value; return true },
    has(_target, key) { return key in resolve() },
    ownKeys() { return Reflect.ownKeys(resolve()) },
    getOwnPropertyDescriptor(_target, key) { const property = Object.getOwnPropertyDescriptor(resolve(), key); return property ? { ...property, configurable: true } : undefined },
  })
}
