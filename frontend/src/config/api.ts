export const API_CONFIG = {
  baseUrl: (import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:5290').replace(/\/+$/, ''),
  endpoints: {
    getAllTasks: '/api/Tasks/GetAllTask',
    getTaskById: (id: number) => `/api/Tasks/GetTask/${id}`,
    createTask: '/api/Tasks/CreateTask',
    updateTask: (id: number) => `/api/Tasks/UpdateTask/${id}`,
    deleteTask: (id: number) => `/api/Tasks/DeleteTask/${id}`,
  },
} as const;