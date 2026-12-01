const env = import.meta.env
const shellUrl = String(env.VITE_MFE_SHELL_URL || env.REACT_APP_SHELL_URL || 'http://localhost:6978').replace(/\/+$/, '')
const backendUrl = String(env.VITE_MFE_BACKEND_URL || env.REACT_APP_BACKEND_URL || 'http://localhost:6976').replace(/\/+$/, '')
const cookie = name => {
  const raw = document.cookie.split(';').map(x => x.trim()).find(x => x.startsWith(name + '='))?.slice(name.length + 1)
  try { return decodeURIComponent(raw || '') } catch { return '' }
}
let pending
export function login() {
  const target = new URL('/login', shellUrl)
  target.searchParams.set('returnUrl', window.location.href)
  window.location.assign(target.href)
}
export async function refresh() {
  if (!pending) pending = (async () => {
    const r = await fetch(backendUrl + '/auth/refresh', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cookie('refresh_token') ? { refresh_token: cookie('refresh_token') } : {}) })
    if (!r.ok) return null
    const json = await r.json(); const token = (json.data || json).access_token
    if (typeof token !== 'string' || !token) return null
    document.cookie = 'access_token=' + encodeURIComponent(token) + '; Path=/; SameSite=Lax' + (location.protocol === 'https:' ? '; Secure' : '')
    return token
  })().finally(() => { pending = null })
  return pending
}
export async function getAccessToken() { return cookie('access_token') || refresh() }
export async function bootstrap() {
  const url = new URL(location.href)
  // Accept Shell's existing local callback transport and remove it before rendering.
  const token = url.searchParams.get('access_token')
  const refreshToken = url.searchParams.get('refresh_token')
  if (token) {
    document.cookie = 'access_token=' + encodeURIComponent(token) + '; Path=/; SameSite=Lax' + (location.protocol === 'https:' ? '; Secure' : '')
    if (refreshToken) document.cookie = 'refresh_token=' + encodeURIComponent(refreshToken) + '; Path=/; SameSite=Lax' + (location.protocol === 'https:' ? '; Secure' : '')
    url.searchParams.delete('access_token'); url.searchParams.delete('refresh_token')
    history.replaceState(history.state, '', url.pathname + url.search + url.hash)
  }
  if (await getAccessToken()) return true
  login(); return false
}
export async function logout(all = false) {
  const token = await getAccessToken()
  try { await fetch(backendUrl + (all ? '/auth/logout-all' : '/auth/logout'), { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: '{}' }) }
  finally {
    for (const name of ['access_token', 'refresh_token', 'user_info']) document.cookie = name + '=; Max-Age=0; Path=/; SameSite=Lax'
    login()
  }
}
