import { useEffect, useState, type FormEvent } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  Collapse,
  TextField,
} from '@mui/material';
import { useTaskAgent } from '../hooks/useTaskAgent';

interface TaskAgentPanelProps {
  onSelectTask?: (taskId: number) => void;
  externalPrompt?: string;
  onExternalPromptConsumed?: () => void;
}

export function TaskAgentPanel({
  onSelectTask,
  externalPrompt,
  onExternalPromptConsumed,
}: TaskAgentPanelProps) {
  const {
    prompt,
    setPrompt,
    data,
    loading,
    error,
    hasRun,
    runAgent,
    cancel,
    clear,
  } = useTaskAgent();

  const [expandedSteps, setExpandedSteps] = useState<Record<number, boolean>>({});

  useEffect(() => {
    if (!externalPrompt?.trim()) return;
    setPrompt(externalPrompt);
    onExternalPromptConsumed?.();
  }, [externalPrompt, onExternalPromptConsumed, setPrompt]);

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void runAgent(prompt);
  };

  const toggleStep = (index: number) => {
    setExpandedSteps((prev) => ({ ...prev, [index]: !prev[index] }));
  };

  const drafts = data?.drafts ?? [];
  const steps = data?.steps ?? [];

  return (
    <Box
      sx={{
        p: 2.5,
        borderRadius: 3,
        border: '1px solid',
        borderColor: 'divider',
        bgcolor: 'background.default',
      }}
    >
      <Box
        sx={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'baseline',
          gap: 1,
          flexWrap: 'wrap',
          mb: 0.5,
        }}
      >
        <Box component="strong" sx={{ fontSize: 16 }}>
          Task Assistant
        </Box>
        <Chip label="Auto Triage" size="small" variant="outlined" />
      </Box>
      <Box sx={{ color: 'text.secondary', fontSize: 13, mb: 2 }}>
        Reviews your tasks, picks priorities, and drafts follow-up reminders.
      </Box>

      <Box
        component="form"
        onSubmit={handleSubmit}
        sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mb: 1.5 }}
      >
        <TextField
          size="small"
          label="What should the assistant do?"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          multiline
          minRows={2}
          disabled={loading}
          sx={{ flex: 1, minWidth: 240 }}
        />
        <Box sx={{ display: 'flex', gap: 1, alignItems: 'flex-start' }}>
          <Button type="submit" variant="contained" disabled={loading || !prompt.trim()}>
            {loading ? 'Working...' : 'Run Assistant'}
          </Button>
          {loading && (
            <Button type="button" variant="outlined" color="warning" onClick={cancel}>
              Stop
            </Button>
          )}
          {(prompt || data) && (
            <Button type="button" onClick={clear} disabled={loading}>
              Clear
            </Button>
          )}
        </Box>
      </Box>

      {error && <Alert severity="error" sx={{ mb: 1 }}>{error}</Alert>}
      {loading && (
        <Box sx={{ color: 'text.secondary', fontSize: 14 }}>
          Checking tasks and drafting reminders...
        </Box>
      )}

      {!loading && !error && data && (
        <Box sx={{ display: 'grid', gap: 1.25 }}>
          <Box sx={{ p: 1.5, bgcolor: 'action.hover', borderRadius: 2 }}>
            <strong>Summary</strong>
            <Box sx={{ mt: 0.5, fontSize: 14, whiteSpace: 'pre-wrap' }}>{data.answer}</Box>
          </Box>

          <Box sx={{ display: 'grid', gap: 0.75 }}>
            <strong>Drafted Reminders ({drafts.length})</strong>
            {drafts.length === 0 ? (
              <Alert severity="info">No reminders drafted.</Alert>
            ) : (
              drafts.map((draft, idx) => (
                <Box
                  key={`${draft.task_id}-${idx}`}
                  sx={{ p: 1.5, border: '1px solid', borderColor: 'divider', borderRadius: 2 }}
                >
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
                    <strong>Task #{draft.task_id}</strong>
                    <Chip label={draft.status} size="small" />
                  </Box>
                  <Box sx={{ color: 'text.secondary', fontSize: 14, my: 0.5 }}>
                    {draft.message}
                  </Box>
                  {onSelectTask && (
                    <Button size="small" onClick={() => onSelectTask(draft.task_id)}>
                      Jump to #{draft.task_id}
                    </Button>
                  )}
                </Box>
              ))
            )}
          </Box>

          {steps.length > 0 && (
            <Box sx={{ display: 'grid', gap: 0.5 }}>
              <strong>Actions Taken ({steps.length})</strong>
              {steps.map((step, idx) => {
                const isOpen = Boolean(expandedSteps[idx]);
                return (
                  <Box
                    key={`${step.tool}-${idx}`}
                    sx={{ p: 1.25, border: '1px solid', borderColor: 'divider', borderRadius: 1.5, fontSize: 13 }}
                  >
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <code>{step.tool}</code>
                      <Button size="small" onClick={() => toggleStep(idx)}>
                        {isOpen ? 'Hide' : 'Details'}
                      </Button>
                    </Box>
                    <Collapse in={isOpen}>
                      <Box
                        component="pre"
                        sx={{ mt: 1, mb: 0, p: 1, bgcolor: 'action.hover', borderRadius: 1, overflow: 'auto', fontSize: 12 }}
                      >
                        {JSON.stringify({ args: step.args, result: step.result }, null, 2)}
                      </Box>
                    </Collapse>
                  </Box>
                );
              })}
            </Box>
          )}
        </Box>
      )}

      {!loading && !error && hasRun && !data && <Alert severity="info">No output returned.</Alert>}
    </Box>
  );
}