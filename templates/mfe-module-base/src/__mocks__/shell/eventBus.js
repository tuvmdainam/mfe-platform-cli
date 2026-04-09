const listeners = {}

export const eventBus = {
  emit(event, data) {
    ;(listeners[event] || []).forEach((handler) => {
      try {
        handler(data)
      } catch (error) {
        console.error('[mock-eventBus] listener error', error)
      }
    })
  },
  on(event, callback) {
    if (!listeners[event]) listeners[event] = []
    listeners[event].push(callback)
    return () => {
      listeners[event] = (listeners[event] || []).filter((handler) => handler !== callback)
    }
  },
  clearLatest() {},
}
