import { useState, useEffect, useCallback, useRef } from "react";

interface UseAsyncState<T> {
  data: T | null;
  /** True only for the first load (no data yet) — drives skeletons. */
  isLoading: boolean;
  /** True while refetching with data already on screen (stale-while-revalidate). */
  isRefreshing: boolean;
  error: string | null;
  refetch: () => void;
}

export function useAsync<T>(
  asyncFn: () => Promise<T>,
  deps: unknown[] = []
): UseAsyncState<T> {
  const [data, setData] = useState<T | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hasData = useRef(false);
  const requestId = useRef(0);

  const execute = useCallback(async () => {
    const id = ++requestId.current;
    if (hasData.current) setIsRefreshing(true);
    else setIsLoading(true);
    setError(null);
    try {
      const result = await asyncFn();
      if (id !== requestId.current) return; // a newer request superseded this one
      hasData.current = true;
      setData(result);
    } catch (err) {
      if (id !== requestId.current) return;
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      if (id === requestId.current) {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useEffect(() => {
    execute();
  }, [execute]);

  return { data, isLoading, isRefreshing, error, refetch: execute };
}
