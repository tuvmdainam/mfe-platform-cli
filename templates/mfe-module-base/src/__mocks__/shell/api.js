const mockResponse = (data) => Promise.resolve({ data: { success: true, data } })

const api = {
  get: async () => mockResponse([]),
  post: async () => mockResponse({}),
  put: async () => mockResponse({}),
  delete: async () => mockResponse({}),
}

export default api
