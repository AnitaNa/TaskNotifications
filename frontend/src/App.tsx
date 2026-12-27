import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  Container,
  CssBaseline,
  FormControlLabel,
  Paper,
  Skeleton,
  TextField,
  ThemeProvider,
  createTheme,
} from '@mui/material';
import {
  tasksApi,
  type CreateTaskRequest,
  type TaskItem,
} from './api/tasksApi';
import { TaskAiSearchPanel } from './components/TaskAiSearchPanel'

const emptyForm: CreateTaskRequest = {
  title: '',
  description: '',
  isComplete: false,
  priority: 1,
};

const darkTheme = createTheme({
  palette: {
    mode: 'dark',
    primary: { main: '#60a5fa' },
    background: {
      default: '#0f1117',
      paper: '#161b22',
    },
  },
  shape: {
    borderRadius: 10,
  },
});

export function App() {
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [form, setForm] = useState<CreateTaskRequest>(emptyForm);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [highlightedTaskId, setHighlightedTaskId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const taskRowRefs = useRef<Record<number, HTMLDivElement | null>>({});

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
    setHighlightedTaskId(task.id);
    setForm({
      title: task.title,
      description: task.description,
      isComplete: task.isComplete,
      priority: task.priority,
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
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
      if (highlightedTaskId === id) {
        setHighlightedTaskId(null);
      }
      await loadTasks();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  function handleSelectTaskFromSearch(taskId: number) {
    setHighlightedTaskId(taskId);
    taskRowRefs.current[taskId]?.scrollIntoView({
    behavior: 'smooth',
    block: 'center',
    });
  }

  return (
    <ThemeProvider theme={darkTheme}>
      <CssBaseline />
      <Container maxWidth="md" sx={{ py: 4 }}>
        <Box sx={{ display: 'grid', gap: 3 }}>
          <Box component="h1" sx={{ m: 0, fontSize: '2rem', fontWeight: 700 }}>
            TaskFlow
          </Box>
          <TaskAiSearchPanel onSelectTask={handleSelectTaskFromSearch} />
          <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 3 }}>
            <Box
              component="form"
              onSubmit={handleSubmit}
              sx={{ display: 'grid', gap: 2 }}
            >
              <TextField
                label="Task title"
                value={form.title}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, title: e.target.value }))
                }
                required
                fullWidth
                size="small"
              />
              <TextField
                label="Description"
                value={form.description}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, description: e.target.value }))
                }
                fullWidth
                size="small"
              />

              <Box sx={{ display: 'flex', gap: 2, alignItems: 'center', flexWrap: 'wrap' }}>
                <TextField
                  type="number"
                  label="Priority"
                  value={form.priority}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      priority: Math.max(1, Number(e.target.value) || 1),
                    }))
                  }
                  slotProps={{ htmlInput: { min: 1 } }}
                  size="small"
                  sx={{ width: 130 }}
                />
                <FormControlLabel
                  control={
                    <Checkbox
                      checked={form.isComplete}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          isComplete: e.target.checked,
                        }))
                      }
                    />
                  }
                  label="Completed"
                />
              </Box>

              <Box sx={{ display: 'flex', gap: 1 }}>
                <Button type="submit" variant="contained" disabled={submitting}>
                  {editingId !== null ? 'Update Task' : 'Create Task'}
                </Button>
                {editingId !== null && (
                  <Button
                    type="button"
                    variant="outlined"
                    onClick={() => {
                      setEditingId(null);
                      setForm(emptyForm);
                    }}
                  >
                    Cancel
                  </Button>
                )}
              </Box>
            </Box>
          </Paper>

          {error && <Alert severity="error">{error}</Alert>}

          {loading ? (
            <Box sx={{ display: 'grid', gap: 1.5 }}>
              <Skeleton variant="rounded" height={86} />
              <Skeleton variant="rounded" height={86} />
            </Box>
          ) : tasks.length === 0 ? (
            <Alert severity="info">No tasks yet.</Alert>
          ) : (
            <Box sx={{ display: 'grid', gap: 1.5 }}>
              {tasks.map((task) => {
                const isHighlighted = highlightedTaskId === task.id;
                return (
                  <Paper
                    key={task.id}
                    ref={(el: HTMLDivElement | null) => {
                      taskRowRefs.current[task.id] = el;
                    }}
                    variant="outlined"
                    sx={{
                      p: 2,
                      borderRadius: 2.5,
                      borderColor: isHighlighted ? 'primary.main' : 'divider',
                      boxShadow: isHighlighted
                        ? (theme) => `0 0 0 1px ${theme.palette.primary.main}`
                        : 'none',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 2,
                      flexWrap: 'wrap',
                    }}
                  >
                    <Box>
                      <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
                        <Box
                          component="strong"
                          sx={{
                            textDecoration: task.isComplete ? 'line-through' : 'none',
                            opacity: task.isComplete ? 0.7 : 1,
                          }}
                        >
                          {task.title}
                        </Box>
                        <Chip label={`#${task.id}`} size="small" variant="outlined" />
                        <Chip
                          label={`Priority ${task.priority}`}
                          size="small"
                          color="primary"
                          variant="outlined"
                        />
                      </Box>
                      {task.description && (
                        <Box sx={{ color: 'text.secondary', mt: 0.5, fontSize: 14 }}>
                          {task.description}
                        </Box>
                      )}
                    </Box>

                    <Box sx={{ display: 'flex', gap: 1 }}>
                      <Button
                        size="small"
                        variant="outlined"
                        onClick={() => handleToggleComplete(task)}
                      >
                        {task.isComplete ? 'Reopen' : 'Complete'}
                      </Button>
                      <Button
                        size="small"
                        variant="outlined"
                        onClick={() => startEdit(task)}
                      >
                        Edit
                      </Button>
                      <Button
                        size="small"
                        color="error"
                        variant="outlined"
                        onClick={() => handleDelete(task.id)}
                      >
                        Delete
                      </Button>
                    </Box>
                  </Paper>
                );
              })}
            </Box>
          )}
        </Box>
      </Container>
    </ThemeProvider>
  );
}

export default App;