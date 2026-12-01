import config from './config.json'
import { enterMount } from './mount-context.js'

async function start() {
  const element = document.getElementById(config.rootId || 'root')
  if (!element) throw new Error('Không tìm thấy phần tử root trong HTML của project.')
  const shadowRoot = element.shadowRoot || element.attachShadow({ mode: 'open' })
  const container = document.createElement('div')
  shadowRoot.append(container)
  const context = { prefix: config.prefix, basename: '/', scope: config.scope, automatic: Boolean(config.automaticEntry), shadowRoot, hostedByShell: false }
  const release = enterMount(container, context)
  let cleanup
  try {
    const { mount } = await import('__MFE_MOUNT_ENTRY__')
    cleanup = await mount(container, context)
  } catch (error) { release(); throw error }
  window.addEventListener('pagehide', () => { cleanup?.(); release(); container.remove() }, { once: true })
}
void start().catch(error => {
  console.error('[mfe] standalone bootstrap failed', error)
  const element = document.getElementById(config.rootId || 'root')
  if (element) {
    const parent = element.shadowRoot || element
    parent.textContent = 'Không khởi động được ứng dụng. Kiểm tra cấu hình hoặc thử tải lại trang.'
  }
})
