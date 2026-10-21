import { useEffect, useState } from 'react';
import { fetchHealth } from '../services/healthService';
import type { AsyncState, HealthResponse } from '../types';

export function useHealthStatus() {
  const [state, setState] = useState<AsyncState<HealthResponse>>({ status: 'idle' });

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setState({ status: 'loading' });
      try {
        const data = await fetchHealth();
        if (!cancelled) setState({ status: 'success', data });
      } catch (error) {
        if (!cancelled) {
          setState({
            status: 'error',
            message:
              error instanceof Error
                ? error.message
                : 'Unable to reach the API health endpoint.',
          });
        }
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  return state;
}
