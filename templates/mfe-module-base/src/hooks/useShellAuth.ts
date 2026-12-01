import { useMemo } from 'react'

type UseAuthResult = {
  hasRole: (role: string) => boolean
}

const fallbackUseAuth = (): UseAuthResult => ({
  hasRole: () => true,
})

function resolveUseAuthHook(): () => UseAuthResult {
  try {
    const shellAuthModule = require('shell/useAuth')
    const hook = shellAuthModule?.useAuth
    if (typeof hook === 'function') {
      return hook as () => UseAuthResult
    }
  } catch {
    // shell/useAuth unavailable in standalone mode
  }

  return fallbackUseAuth
}

export function useShellAuth(): UseAuthResult {
  const useAuth = useMemo(() => resolveUseAuthHook(), [])
  return useAuth()
}
