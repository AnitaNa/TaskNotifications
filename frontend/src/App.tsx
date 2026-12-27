import { useEffect, useState, type FormEvent } from 'react';
import {
  tasksApi,
  type CreateTaskRequest,
  type TaskItem,
} from './api/tasksApi';

const emptyForm: CreateTaskRequest = {
  title: '',
  description: '',
  isComplete: false,
  priority: 1,
};

export function App() {
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [form, setForm] = useState<CreateTaskRequest>(emptyForm);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function loadTasks(signal?: AbortSignal) {
    setLoading(true);
    setError(null);
    try {
      const data = await tasksApi.getAll(signal);
      setTasks(data);
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setError((err as Error).message);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    void loadTasks(controller.signal);
    return () => controller.abort();
  }, []);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      if (editingId !== null) {
        await tasksApi.update(editingId, form);
        setEditingId(null);
      } else {
        await tasksApi.create(form);
      }
      setForm(emptyForm);
      await loadTasks();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  function startEdit(task: TaskItem) {
    setEditingId(task.id);
    setForm({
      title: task.title,
      description: task.description,
      isComplete: task.isComplete,
      priority: task.priority,
    });
  }

  async function handleToggleComplete(task: TaskItem) {
    setError(null);
    try {
      await tasksApi.update(task.id, {
        title: task.title,
        description: task.description,
        isComplete: !task.isComplete,
        priority: task.priority,
      });
      await loadTasks();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function handleDelete(id: number) {
    setError(null);
    try {
      await tasksApi.remove(id);
      if (editingId === id) {
        setEditingId(null);
        setForm(emptyForm);
      }
      await loadTasks();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <main style={{ maxWidth: 760, margin: '2rem auto', padding: '0 1rem', fontFamily: 'system-ui, sans-serif' }}>
      <h1>TasNotification</h1>

      <form onSubmit={handleSubmit} style={{ display: 'grid', gap: '0.75rem', marginBottom: '2rem' }}>
        <input
          type="text"
          placeholder="Task title"
          value={form.title}
          onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
          required
        />
        <input
          type="text"
          placeholder="Description"
          value={form.description}
          onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
        />
        <div style={{ display: 'flex', gap: '1.25rem', alignItems: 'center' }}>
          <label>
            Priority:{' '}
            <input
              type="number"
              min={1}
              value={form.priority}
              onChange={(e) => setForm((prev) => ({ ...prev, priority: Number(e.target.value) }))}
            />
          </label>
          <label>
            <input
              type="checkbox"
              checked={form.isComplete}
              onChange={(e) => setForm((prev) => ({ ...prev, isComplete: e.target.checked }))}
            />{' '}
            Completed
          </label>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button type="submit" disabled={submitting}>
            {editingId !== null ? 'Update Task' : 'Create Task'}
          </button>
          {editingId !== null && (
            <button
              type="button"
              onClick={() => {
                setEditingId(null);
                setForm(emptyForm);
              }}
            >
              Cancel
            </button>
          )}
        </div>
      </form>

      {error && <p style={{ color: 'crimson' }}>{error}</p>}

      {loading ? (
        <p>Loading tasks...</p>
      ) : tasks.length === 0 ? (
        <p>No tasks yet.</p>
      ) : (
        <ul style={{ listStyle: 'none', padding: 0, display: 'grid', gap: '0.75rem' }}>
          {tasks.map((task) => (
            <li
              key={task.id}
              style={{
                border: '1px solid #d0d7de',
                borderRadius: 8,
                padding: '0.85rem 1rem',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '1rem',
              }}
            >
              <div>
                <strong style={{ textDecoration: task.isComplete ? 'line-through' : 'none' }}>
                  {task.title}
                </strong>{' '}
                <span>(Priority {task.priority})</span>
                {task.description && <div style={{ color: '#57606a' }}>{task.description}</div>}
              </div>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button type="button" onClick={() => handleToggleComplete(task)}>
                  {task.isComplete ? 'Reopen' : 'Complete'}
                </button>
                <button type="button" onClick={() => startEdit(task)}>
                  Edit
                </button>
                <button type="button" onClick={() => handleDelete(task.id)}>
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

export default App;