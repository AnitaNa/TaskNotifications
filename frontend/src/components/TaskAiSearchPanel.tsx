import { type FormEvent, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  MenuItem,
  Paper,
  TextField,
} from '@mui/material';
import { useTaskSemanticSearch } from '../hooks/useTaskSemanticSearch';

interface TaskAiSearchPanelProps {
  onSelectTask?: (taskId: number) => void;
}

export function TaskAiSearchPanel({ onSelectTask }: TaskAiSearchPanelProps) {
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
    <Paper variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.5 }}>
        <strong>AI Task Search</strong>
        <Chip label="pgvector" size="small" variant="outlined" />
      </Box>

      <Box
        component="form"
        onSubmit={handleSubmit}
        sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mb: 1.5 }}
      >
        <TextField
          size="small"
          label="Search tasks"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          sx={{ flex: 1, minWidth: 200 }}
        />
        <TextField
          select
          size="small"
          label="Top K"
          value={topK}
          onChange={(e) => setTopK(Number(e.target.value))}
          sx={{ width: 90 }}
        >
          <MenuItem value={3}>3</MenuItem>
          <MenuItem value={5}>5</MenuItem>
        </TextField>
        <Button type="submit" variant="contained" disabled={loading || !query.trim()}>
          Search
        </Button>
        {query && (
          <Button type="button" onClick={clear}>
            Clear
          </Button>
        )}
      </Box>

      {error && <Alert severity="error" sx={{ mb: 1 }}>{error}</Alert>}
      {loading && <Box sx={{ color: 'text.secondary' }}>Searching...</Box>}
      {!loading && !error && hasSearched && results.length === 0 && (
        <Alert severity="info">No matches.</Alert>
      )}

      {!loading && results.length > 0 && (
        <Box sx={{ display: 'grid', gap: 1 }}>
          {results.map((match) => (
            <Box
              key={`${match.taskId}-${match.chunkIndex}`}
              sx={{ p: 1.25, border: '1px solid', borderColor: 'divider', borderRadius: 1.5 }}
            >
              <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1 }}>
                <strong>{match.title}</strong>
                <span>{(match.similarity * 100).toFixed(1)}%</span>
              </Box>
              <Box sx={{ color: 'text.secondary', fontSize: 14, my: 0.5 }}>
                {match.snippet}
              </Box>
              {onSelectTask && (
                <Button size="small" onClick={() => onSelectTask(match.taskId)}>
                  Open Task #{match.taskId}
                </Button>
              )}
            </Box>
          ))}
        </Box>
      )}
    </Paper>
  );
}