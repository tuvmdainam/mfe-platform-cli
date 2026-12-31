import { developmentPreview, fetchPreview, getCurrentAccessToken } from '@dnu/mfe-shell-runtime/preview'
import { resolveBackendUrl, resolveShellUrl } from './runtimeConfig'

type ApiRequestOptions = {
  params?: Record<string, string | number | boolean | undefined>
  data?: unknown
  headers?: Record<string, string>
  route?: 'backend' | 'openapi'
  serviceUrl?: string
}

type ApiResponse<TData = unknown> = {
  data: TData
}

type ApiClient = {
  get: <TData = unknown>(path: string, options?: ApiRequestOptions) => Promise<ApiResponse<TData>>
  post: <TData = unknown>(
    path: string,
    data?: unknown,
    options?: ApiRequestOptions,
  ) => Promise<ApiResponse<TData>>
  put: <TData = unknown>(
    path: string,
    data?: unknown,
    options?: ApiRequestOptions,
  ) => Promise<ApiResponse<TData>>
  delete: <TData = unknown>(path: string, options?: ApiRequestOptions) => Promise<ApiResponse<TData>>
}

type StandaloneApiClient = ApiClient & {
  bootstrapAuth: () => Promise<boolean>
}

const AUTH_RECOVERY_SKIP_PATHS = ['/auth/login', '/auth/refresh', '/auth/key-exchange', '/auth/sso/session']
const AUTH_REDIRECT_MARKER_KEY = 'mfe_auth_redirect_marker_ts'
const AUTH_REDIRECT_MARKER_TTL_MS = 60_000
const ACCESS_TOKEN_COOKIE_KEY = 'access_token'
const REFRESH_TOKEN_COOKIE_KEY = 'refresh_token'
const DEFAULT_REQUEST_ROUTE: 'backend' | 'openapi' = 'openapi'

const normalizeBaseUrl = (value: string): string => {
  return String(value || '').trim().replace(/\/+$/, '')
}

const shouldSkipAuthRecovery = (path: string): boolean => {
  return AUTH_RECOVERY_SKIP_PATHS.some((token) => String(path || '').includes(token))
}

const isRunningInsideShellOrigin = (): boolean => {
  if (typeof window === 'undefined') return false
  try {
    return window.location.origin === new URL(resolveShellUrl()).origin
  } catch {
    return false
  }
}

let hasRedirectedToShellLogin = false

const getAuthRedirectMarker = (): number => {
  if (typeof window === 'undefined') return 0
  const raw = window.sessionStorage.getItem(AUTH_REDIRECT_MARKER_KEY)
  const marker = Number(raw)
  return Number.isFinite(marker) ? marker : 0
}

const clearAuthRedirectMarker = (): void => {
  if (typeof window === 'undefined') return
  window.sessionStorage.removeItem(AUTH_REDIRECT_MARKER_KEY)
}

const hasRecentAuthRedirect = (): boolean => {
  const marker = getAuthRedirectMarker()
  if (!marker) return false
  return Date.now() - marker < AUTH_REDIRECT_MARKER_TTL_MS
}

const markAuthRedirect = (): void => {
  if (typeof window === 'undefined') return
  window.sessionStorage.setItem(AUTH_REDIRECT_MARKER_KEY, String(Date.now()))
}

const isReturnedFromShellLogin = (): boolean => {
  if (typeof window === 'undefined') return false
  const ref = String(window.document.referrer || '').trim()
  if (!ref) return false
  try {
    const shellOrigin = new URL(resolveShellUrl()).origin
    return ref.startsWith(shellOrigin)
  } catch {
    return false
  }
}

const shouldSuppressRedirectLoop = (): boolean => {
  return hasRecentAuthRedirect() && isReturnedFromShellLogin()
}

const redirectToShellLogin = (): boolean => {
  if (typeof window === 'undefined' || hasRedirectedToShellLogin) return false
  if (shouldSuppressRedirectLoop()) return false

  hasRedirectedToShellLogin = true
  markAuthRedirect()

  const shellLoginUrl = `${resolveShellUrl()}/login?returnUrl=${encodeURIComponent(window.location.href)}&forceAuth=1`
  window.location.replace(shellLoginUrl)
  return true
}

const getCookie = (name: string): string => {
  if (typeof document === 'undefined') return ''
  const prefix = `${name}=`
  const found = document.cookie
    .split(';')
    .map((item) => item.trim())
    .find((item) => item.startsWith(prefix))
  if (!found) return ''
  try {
    return decodeURIComponent(found.slice(prefix.length))
  } catch {
    return found.slice(prefix.length)
  }
}

const setCookie = (name: string, value: string, maxAgeSeconds: number): void => {
  if (typeof document === 'undefined') return
  const secure = window.location.protocol === 'https:' ? '; Secure' : ''
  document.cookie = `${name}=${encodeURIComponent(value)}; Max-Age=${maxAgeSeconds}; Path=/; SameSite=Lax${secure}`
}

const persistRefreshToken = (value: string): void => {
  if (typeof window === 'undefined') return
  const token = String(value || '').trim()
  if (!token) return
  const secure = window.location.protocol === 'https:' ? '; Secure' : ''
  document.cookie = `${REFRESH_TOKEN_COOKIE_KEY}=${encodeURIComponent(token)}; Path=/; SameSite=Lax${secure}`
}

const persistAccessToken = (value: string): void => {
  const token = String(value || '').trim()
  if (!token) return
  setCookie(ACCESS_TOKEN_COOKIE_KEY, token, 15 * 60)
}

const clearStoredRefreshToken = (): void => {
  if (typeof window === 'undefined') return
  const secure = window.location.protocol === 'https:' ? '; Secure' : ''
  document.cookie = `${REFRESH_TOKEN_COOKIE_KEY}=; Max-Age=0; Path=/; SameSite=Lax${secure}`
}

const clearStoredAccessToken = (): void => {
  if (typeof window === 'undefined') return
  const secure = window.location.protocol === 'https:' ? '; Secure' : ''
  document.cookie = `${ACCESS_TOKEN_COOKIE_KEY}=; Max-Age=0; Path=/; SameSite=Lax${secure}`
}

const hydrateTokensFromUrl = (): void => {
  if (typeof window === 'undefined') return
  const params = new URLSearchParams(window.location.search || '')
  const capturedRefresh = String(params.get('refresh_token') || '').trim()
  const capturedAccess = String(params.get('access_token') || '').trim()
  params.delete('refresh_token')
  params.delete('access_token')

  if (capturedRefresh || capturedAccess) {
    if (capturedRefresh) persistRefreshToken(capturedRefresh)
    if (capturedAccess) persistAccessToken(capturedAccess)
    const nextSearch = params.toString()
    const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash || ''}`
    window.history.replaceState({}, '', nextUrl)
  }
}

const createStandaloneApi = (): StandaloneApiClient => {
  const backendBaseUrl = resolveBackendUrl()
  const openApiBaseUrl = normalizeBaseUrl(process.env.OPENAPI_URL || process.env.REACT_APP_OPENAPI_URL || '')
  const openApiApiKey = String(process.env.OPENAPI_API_KEY || process.env.REACT_APP_OPENAPI_API_KEY || '').trim()
  let refreshPromise: Promise<string | null> | null = null

  const resolveRouteTarget = (
    route: 'backend' | 'openapi',
    serviceUrl?: string,
  ): { baseUrl: string; headers: Record<string, string> } => {
    const dynamicBaseUrl = normalizeBaseUrl(serviceUrl || '')

    if (route === 'backend') {
      return { baseUrl: dynamicBaseUrl || backendBaseUrl, headers: {} }
    }

    if (!openApiBaseUrl) {
      throw new Error('Thiếu OPENAPI_URL (hoặc REACT_APP_OPENAPI_URL) trong cấu hình frontend')
    }

    if (!openApiApiKey) {
      throw new Error('Thiếu OPENAPI_API_KEY (hoặc REACT_APP_OPENAPI_API_KEY) trong cấu hình frontend')
    }

    return {
      baseUrl: dynamicBaseUrl || openApiBaseUrl,
      headers: { 'x-api-key': openApiApiKey },
    }
  }

  const resolveRefreshTarget = (): { baseUrl: string; headers: Record<string, string> } => {
    if (openApiBaseUrl && openApiApiKey) {
      return { baseUrl: openApiBaseUrl, headers: { 'x-api-key': openApiApiKey } }
    }
    return { baseUrl: backendBaseUrl, headers: {} }
  }

  const parseAccessToken = (json: unknown): string | null => {
    const payload = (json as { data?: { access_token?: string }; access_token?: string })?.data
      ?? (json as { access_token?: string })
    const token = payload?.access_token
    return typeof token === 'string' && token.length > 0 ? token : null
  }

  const parseRefreshToken = (json: unknown): string | null => {
    const payload = (json as { data?: { refresh_token?: string }; refresh_token?: string })?.data
      ?? (json as { refresh_token?: string })
    const token = payload?.refresh_token
    return typeof token === 'string' && token.length > 0 ? token : null
  }

  const requestRefreshToken = async (): Promise<string | null> => {
    if (refreshPromise) return refreshPromise

    refreshPromise = (async () => {
      try {
        const refreshTarget = resolveRefreshTarget()
        const fallbackRefreshToken = getCookie(REFRESH_TOKEN_COOKIE_KEY)
        const response = await fetch(`${refreshTarget.baseUrl}/auth/refresh`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...(refreshTarget.headers || {}) },
          body: fallbackRefreshToken ? JSON.stringify({ refresh_token: fallbackRefreshToken }) : undefined,
          credentials: 'include',
        })
        if (!response.ok) return null

        const json = await response.json().catch(() => null)
        const refreshedToken = parseAccessToken(json)
        if (!refreshedToken) return null
        const refreshedRefreshToken = parseRefreshToken(json)

        persistAccessToken(refreshedToken)
        if (refreshedRefreshToken) {
          persistRefreshToken(refreshedRefreshToken)
        }
        clearAuthRedirectMarker()
        return refreshedToken
      } catch {
        return null
      } finally {
        refreshPromise = null
      }
    })()

    return refreshPromise
  }

  const request = async <TData = unknown>(
    method: string,
    path: string,
    options: ApiRequestOptions = {},
  ): Promise<ApiResponse<TData>> => {
    const { params, data, headers, route = DEFAULT_REQUEST_ROUTE, serviceUrl } = options
    const routeTarget = resolveRouteTarget(route, serviceUrl)
    const requestPath = path.startsWith('/') ? path : `/${path}`
    const qs = params ? `?${new URLSearchParams(params as Record<string, string>).toString()}` : ''
    const requestUrl = `${routeTarget.baseUrl}${requestPath}${qs}`

    const preview = developmentPreview()
    const send = (url: string, init: RequestInit) => preview
      ? fetchPreview(url, init)
      : fetch(url, init)
    let token: string | null = preview ? getCurrentAccessToken() : getCookie(ACCESS_TOKEN_COOKIE_KEY)
    if (!token && !shouldSkipAuthRecovery(requestPath)) {
      token = await requestRefreshToken()
    }

    const performRequest = (currentToken: string | null) =>
      send(requestUrl, {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...(route === 'backend' && typeof window !== 'undefined'
            ? { 'x-tenant-domain': process.env.REACT_APP_TENANT_DOMAIN || window.location.host }
            : {}),
          ...(currentToken ? { Authorization: `Bearer ${currentToken}` } : {}),
          ...(routeTarget.headers || {}),
          ...(headers || {}),
        },
        body: data ? JSON.stringify(data) : undefined,
        credentials: 'include',
      })

    let response = await performRequest(token)

    if (response.status === 401 && !shouldSkipAuthRecovery(requestPath)) {
      const refreshedToken = await requestRefreshToken()
      if (refreshedToken) {
        response = await performRequest(refreshedToken)
      }

      if (response.status === 401) {
        clearStoredAccessToken()
        clearStoredRefreshToken()
        redirectToShellLogin()
      }
    }

    const json = await response.json().catch(() => ({ success: false, error: 'Invalid response' }))
    if (!response.ok) {
      throw new Error((json as { error?: string })?.error || 'Request failed')
    }

    return { data: json as TData }
  }

  return {
    get: (path, options) => request('GET', path, options),
    post: (path, data, options) => request('POST', path, { ...(options || {}), data }),
    put: (path, data, options) => request('PUT', path, { ...(options || {}), data }),
    delete: (path, options) => request('DELETE', path, options),
    bootstrapAuth: async () => {
      if (developmentPreview()) return true
      hydrateTokensFromUrl()
      if (isRunningInsideShellOrigin()) return true
      if (getCookie(ACCESS_TOKEN_COOKIE_KEY)) {
        clearAuthRedirectMarker()
        return true
      }

      const refreshedToken = await requestRefreshToken()
      if (!refreshedToken) {
        redirectToShellLogin()
        return false
      }
      clearAuthRedirectMarker()
      return true
    },
  }
}

const standaloneApiClient = createStandaloneApi()
let apiClient: ApiClient = standaloneApiClient

if (!developmentPreview() && isRunningInsideShellOrigin()) {
  try {
    const mod = require('shell/api') as { default?: ApiClient }
    apiClient = (mod.default || mod) as ApiClient
  } catch {
    // shell/api chưa sẵn sàng: fallback standalone
  }
}

export const bootstrapStandaloneAuth = async (): Promise<boolean> => {
  return standaloneApiClient.bootstrapAuth()
}

export default apiClient

export { getCurrentAccessToken }
