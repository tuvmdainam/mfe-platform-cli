const normalizeProtocol = (value?: string): 'http' | 'https' => {
  const normalized = String(value || '').trim().toLowerCase()
  if (normalized === 'https' || normalized === 'https:') return 'https'
  return 'http'
}

const normalizeBaseUrl = (value?: string): string => {
  return String(value || '').trim().replace(/\/+$/, '')
}

const normalizeHost = (value?: string): string => {
  const normalized = String(value || '').trim()
  return normalized || 'localhost'
}

const normalizePort = (value: string | undefined, fallback: string): string => {
  const parsed = Number(value)
  if (Number.isInteger(parsed) && parsed > 0 && parsed <= 65535) {
    return String(parsed)
  }
  return fallback
}

const parseUrl = (value: string): URL | null => {
  try {
    return new URL(value)
  } catch {
    return null
  }
}

const isLocalHost = (hostname: string): boolean => {
  const normalized = String(hostname || '').trim().toLowerCase()
  return normalized === 'localhost' || normalized === '127.0.0.1' || normalized === '::1'
}

const shouldRewriteLocalhostToCurrentHost = (configuredBaseUrl: string): boolean => {
  if (typeof window === 'undefined') return false

  const currentHost = String(window.location.hostname || '').trim().toLowerCase()
  if (!currentHost || isLocalHost(currentHost)) return false

  const configured = parseUrl(configuredBaseUrl)
  if (!configured) return false

  return isLocalHost(configured.hostname)
}

const rewriteBaseUrlHost = (baseUrl: string, host: string): string => {
  const parsed = parseUrl(baseUrl)
  if (!parsed) return normalizeBaseUrl(baseUrl)
  parsed.hostname = host
  return normalizeBaseUrl(parsed.toString())
}

export function resolveShellUrl(): string {
  const overrideShellUrl = normalizeBaseUrl(
    process.env.REACT_APP_SHELL_URL || process.env.SHELL_URL || '',
  )
  if (overrideShellUrl) return overrideShellUrl

  const protocol = normalizeProtocol(process.env.APP_PROTOCOL)
  const host = normalizeHost(process.env.APP_HOST)
  const port = normalizePort(process.env.SHELL_PORT, '6978')
  return `${protocol}://${host}:${port}`
}

export function resolveShellPort(): string {
  try {
    const parsed = new URL(resolveShellUrl())
    return parsed.port || (parsed.protocol === 'https:' ? '443' : '80')
  } catch {
    return '6978'
  }
}

export function resolveBackendUrl(): string {
  const protocol = normalizeProtocol(process.env.APP_PROTOCOL)
  const host = normalizeHost(process.env.APP_HOST)
  const port = normalizePort(process.env.BACKEND_PORT, '6976')
  const defaultBackendUrl = `${protocol}://${host}:${port}`

  const configured = normalizeBaseUrl(
    process.env.REACT_APP_BACKEND_URL || process.env.BACKEND_URL || defaultBackendUrl,
  )
  if (!configured) return defaultBackendUrl
  if (!shouldRewriteLocalhostToCurrentHost(configured)) return configured

  return rewriteBaseUrlHost(configured, window.location.hostname)
}
