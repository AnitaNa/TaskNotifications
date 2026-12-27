import { useCallback, useEffect, useRef, useState } from 'react';
import { tasksApi, type TaskSearchMatch } from '../api/tasksApi';

export function useTaskSemanticSearch(topK = 3, debounceMs = 300) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<TaskSearchMatch[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);

  const abortRef = useRef<AbortController | null>(null);

  const runSearch = useCallback(
    async (rawQuery: string) => {
      const trimmed = rawQuery.trim();
      abortRef.current?.abort();

      if (!trimmed) {
        setResults([]);
        setError(null);
        setLoading(false);
        setHasSearched(false);
        return;
      }

      const controller = new AbortController();
      abortRef.current = controller;
      setLoading(true);
      setError(null);
      setHasSearched(true);

      try {
        const matches = await tasksApi.semanticSearch(
          { query: trimmed, topK },
          controller.signal,
        );
        setResults(matches);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        setError(err instanceof Error ? err.message : 'Semantic search failed.');
      } finally {
        if (abortRef.current === controller) {
          setLoading(false);
        }
      }
    },
    [topK],
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void runSearch(query);
    }, debounceMs);

    return () => {
      window.clearTimeout(timer);
    };
  }, [query, debounceMs, runSearch]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const clear = useCallback(() => {
    abortRef.current?.abort();
    setQuery('');
    setResults([]);
    setError(null);
    setLoading(false);
    setHasSearched(false);
  }, []);

  return {
    query,
    setQuery,
    results,
    loading,
    error,
    hasSearched,
    runSearch,
    clear,
  };
}