declare module 'shell/useAuth' {
  export function useAuth(): {
    hasRole: (role: string) => boolean
  }
}

declare module 'shell/PreviewFrame' {
  import type { ComponentType, ReactNode } from 'react'

  export type PreviewFrameProps = {
    children?: ReactNode
    moduleScope?: string
  }

  const PreviewFrame: ComponentType<PreviewFrameProps>
  export default PreviewFrame
}

declare module 'shell/Layout' {
  import type { ComponentType, ReactNode } from 'react'

  export type ShellLayoutProps = {
    children?: ReactNode
    moduleScope?: string
  }

  const Layout: ComponentType<ShellLayoutProps>
  export default Layout
}

declare module 'shell/api' {
  type ApiRequestOptions = {
    params?: Record<string, string | number | boolean | undefined>
    data?: unknown
    headers?: Record<string, string>
    route?: 'backend' | 'openapi'
    serviceUrl?: string
  }

  export type ApiResponse<TData = unknown> = {
    data: TData
  }

  export type ApiClient = {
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
    delete: <TData = unknown>(
      path: string,
      options?: ApiRequestOptions,
    ) => Promise<ApiResponse<TData>>
  }

  const api: ApiClient
  export default api
}

declare module 'shell/i18n' {
  export type I18nParams = Record<string, string | number | boolean | null | undefined>

  export type ShellI18nApi = {
    t: (key: string, params?: I18nParams) => string
    getCurrentLanguage: () => string
    setLanguage: (lang: string) => Promise<void>
    subscribe: (cb: () => void) => () => void
  }

  const i18n: ShellI18nApi
  export default i18n
  export const t: ShellI18nApi['t']
  export const getCurrentLanguage: ShellI18nApi['getCurrentLanguage']
  export const setLanguage: ShellI18nApi['setLanguage']
  export const subscribe: ShellI18nApi['subscribe']
}
