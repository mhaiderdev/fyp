export type HealthResponse = {
  service: string;
  status: 'ok' | 'degraded';
  timestamp: string;
  environment: string;
  checks: {
    database: {
      connected: boolean;
      readyState: number;
      message: string;
    };
    mlService: {
      reachable: boolean;
      detail: string;
    };
    googleMapsConfigured: boolean;
  };
};

export type AsyncState<T> =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'success'; data: T }
  | { status: 'error'; message: string };
