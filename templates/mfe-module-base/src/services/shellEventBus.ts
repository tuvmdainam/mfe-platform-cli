type ShellEventBus = {
  emit: (event: string, payload?: unknown) => void
}

const fallbackEventBus: ShellEventBus = {
  emit: () => {
    // no-op in standalone mode
  },
}

export function resolveShellEventBus(): ShellEventBus {
  try {
    const eventBusModule = require('shell/eventBus')
    return (
      (eventBusModule.eventBus || eventBusModule.default || fallbackEventBus) as ShellEventBus
    )
  } catch {
    return fallbackEventBus
  }
}
