import { useCallback, useEffect, useRef, useState } from 'react';
import { tasksApi, type RunAgentResponse } from '../api/tasksApi';

const DEFAULT_PROMPT =
  'Find tasks related to notifications or vectors and draft a reminder for the highest-priority incomplete one.';

export function useTaskAgent(initialPrompt = DEFAULT_PROMPT) {
  const [prompt, setPrompt] = useState(initialPrompt);
  const [data, setData] = useState<RunAgentResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasRun, setHasRun] = useState(false);

  const abortRef = useRef<AbortController | null>(null);

  const runAgent = useCallback(async (rawPrompt: string) => {
    const trimmed = rawPrompt.trim();
    abortRef.current?.abort();

    if (!trimmed) {
      setData(null);
      setError(null);
      setLoading(false);
      setHasRun(false);
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setError(null);
    setHasRun(true);

    try {
      const response = await tasksApi.runAgent(
        { prompt: trimmed },
        controller.signal,
      );
      setData(response);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      setError(err instanceof Error ? err.message : 'Agent run failed.');
    } finally {
      if (abortRef.current === controller) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => () => abortRef.current?.abort(), []);

  const cancel = useCallback(() => {
    abortRef.current?.abort();
    setLoading(false);
  }, []);

  const clear = useCallback(() => {
    abortRef.current?.abort();
    setPrompt('');
    setData(null);
    setError(null);
    setLoading(false);
    setHasRun(false);
  }, []);

  return {
    prompt,
    setPrompt,
    data,
    loading,
    error,
    hasRun,
    runAgent,
    cancel,
    clear,
  };
}