export interface TaskItem {
  id: number;
  title: string;
  description: string;
  isComplete: boolean;
  priority: number;
  createdAtUtc: string;
  updatedAtUtc: string;
}

export interface CreateTaskRequest {
  title: string;
  description: string;
  isComplete: boolean;
  priority: number;
}

export interface UpdateTaskRequest {
  title: string;
  description: string;
  isComplete: boolean;
  priority: number;
}

export interface SemanticSearchRequest {
  query: string;
  topK?: number;
}

export interface TaskSearchMatch {
  taskId: number;
  chunkIndex: number;
  title: string;
  snippet: string;
  similarity: number;
  priority?: number;
  isComplete?: boolean;
}

export interface RunAgentRequest {
  prompt: string;
}

export interface AgentDraft {
  task_id: number;
  message: string;
  status: string;
}

export interface AgentStep {
  tool: string;
  args: Record<string, unknown>;
  result: unknown;
}

export interface RunAgentResponse {
  answer: string;
  steps: AgentStep[];
  drafts: AgentDraft[];
}

const BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:5290';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });

  if (!res.ok) {
    throw new Error(`Request failed (${res.status}) for ${path}`);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  return res.json() as Promise<T>;
}

export const tasksApi = {
  getAll: (signal?: AbortSignal) =>
    request<TaskItem[]>('/api/Tasks/GetAllTask', { signal }),

  getById: (id: number, signal?: AbortSignal) =>
    request<TaskItem>(`/api/Tasks/GetTask/${id}`, { signal }),

  create: (payload: CreateTaskRequest) =>
    request<TaskItem>('/api/Tasks/CreateTask', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  update: (id: number, payload: UpdateTaskRequest) =>
    request<void>(`/api/Tasks/UpdateTask/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  remove: (id: number) =>
    request<void>(`/api/Tasks/DeleteTask/${id}`, {
      method: 'DELETE',
    }),

  semanticSearch: (payload: SemanticSearchRequest, signal?: AbortSignal) =>
    request<TaskSearchMatch[]>('/api/Tasks/SemanticSearch', {
      method: 'POST',
      body: JSON.stringify({ query: payload.query, topK: payload.topK ?? 3 }),
      signal,
    }),

  runAgent: (payload: RunAgentRequest, signal?: AbortSignal) =>
    request<RunAgentResponse>('/api/Tasks/RunAgent', {
      method: 'POST',
      body: JSON.stringify({ prompt: payload.prompt }),
      signal,
    }),
};