export const errorReporter = {
  report(error, context = {}) {
    console.warn('[mock-errorReporter]', context, error?.message || error)
  },
}
