import type { RuntimeApi } from '@dnu/mfe-shell-runtime'
import api from './api'

// Shell metadata lives on the platform backend, not the module's OpenAPI service.
const tenantHeaders = () => ({
  'x-tenant-domain': process.env.REACT_APP_TENANT_DOMAIN || window.location.host,
})
const shellRuntimeApi: RuntimeApi = {
  get: (path, options) => api.get(path, {
    ...options,
    headers: { ...tenantHeaders(), ...options?.headers },
    route: 'backend',
  }),
  post: (path, data) => api.post(path, data, { headers: tenantHeaders(), route: 'backend' }),
}
export default shellRuntimeApi
