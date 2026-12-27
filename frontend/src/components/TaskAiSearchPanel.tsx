import { useState, type FormEvent } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  MenuItem,
  TextField,
} from '@mui/material';
import { type TaskSearchMatch } from '../api/tasksApi';
import { useTaskSemanticSearch } from '../hooks/useTaskSemanticSearch';

interface TaskAiSearchPanelProps {
  onSelectTask?: (taskId: number) => void;
  onAskAgent?: (match: TaskSearchMatch) => void;
}

export function TaskAiSearchPanel({
  onSelectTask,
  onAskAgent,
}: TaskAiSearchPanelProps) {
  const [topK, setTopK] = useState(3);
  const {
    query,
    setQuery,
    results,
    loading,
    error,
    hasSearched,
    runSearch,
    clear,
  } = useTaskSemanticSearch(topK);

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void runSearch(query);
  };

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
          Find Similar Tasks
        </Box>
        <Chip label="Vector Match" size="small" variant="outlined" />
      </Box>
      <Box sx={{ color: 'text.secondary', fontSize: 13, mb: 2 }}>
        Matches tasks by topic or intent, even if the exact words do not match.
      </Box>

      <Box
        component="form"
        onSubmit={handleSubmit}
        sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mb: 1.5 }}
      >
        <TextField
          size="small"
          label="What are you looking for?"
          placeholder="e.g. overdue invoices, client alerts"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          sx={{ flex: 1, minWidth: 220 }}
        />
        <TextField
          select
          size="small"
          label="Show up to"
          value={topK}
          onChange={(e) => setTopK(Number(e.target.value))}
          sx={{ width: 120 }}
        >
          <MenuItem value={3}>3 matches</MenuItem>
          <MenuItem value={5}>5 matches</MenuItem>
        </TextField>
        <Button type="submit" variant="contained" disabled={loading || !query.trim()}>
          Find Tasks
        </Button>
        {query && (
          <Button type="button" onClick={clear}>
            Clear
          </Button>
        )}
      </Box>

      {error && <Alert severity="error" sx={{ mb: 1 }}>{error}</Alert>}
      {loading && <Box sx={{ color: 'text.secondary', fontSize: 14 }}>Finding matching tasks...</Box>}
      {!loading && !error && hasSearched && results.length === 0 && (
        <Alert severity="info">No matching tasks found.</Alert>
      )}

      {!loading && results.length > 0 && (
        <Box sx={{ display: 'grid', gap: 1 }}>
          {results.map((match) => (
            <Box
              key={`${match.taskId}-${match.chunkIndex}`}
              sx={{
                p: 1.5,
                border: '1px solid',
                borderColor: 'divider',
                borderRadius: 2,
              }}
            >
              <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1 }}>
                <strong>{match.title}</strong>
                <Chip
                  label={`${(match.similarity * 100).toFixed(0)}% match`}
                  size="small"
                  variant="outlined"
                />
              </Box>
              <Box sx={{ color: 'text.secondary', fontSize: 14, my: 0.75 }}>
                {match.snippet}
              </Box>
              <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                {onSelectTask && (
                  <Button size="small" onClick={() => onSelectTask(match.taskId)}>
                    Jump to #{match.taskId}
                  </Button>
                )}
                {onAskAgent && (
                  <Button size="small" variant="outlined" onClick={() => onAskAgent(match)}>
                    Draft Reminder
                  </Button>
                )}
              </Box>
            </Box>
          ))}
        </Box>
      )}
    </Box>
  );
}