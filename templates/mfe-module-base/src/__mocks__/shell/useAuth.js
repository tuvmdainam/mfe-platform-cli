export function useAuth() {
  return {
    user: { id: 'dev-local', email: 'dev@local' },
    roles: ['admin', 'developer'],
    isAuthenticated: true,
    loading: false,
    hasRole: () => true,
    login: async () => {},
    logout: () => {},
    logoutAll: () => {},
  }
}

export default useAuth
