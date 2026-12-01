import { StandaloneFrame } from '@dnu/mfe-shell-runtime'
import { resolveShellPort } from '../lib/runtimeConfig'

export function useShellPreviewFrame(enabled: boolean) {
  return {
    PreviewFrame: enabled ? StandaloneFrame : null,
    previewLoaded: true,
    previewError: '',
    shellPort: resolveShellPort(),
  }
}
