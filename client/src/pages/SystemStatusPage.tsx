import { Notification } from '../components/ui/Notification';
import { Spinner } from '../components/ui/Spinner';
import { StatusBadge } from '../components/ui/StatusBadge';
import { useHealthStatus } from '../hooks/useHealthStatus';

export function SystemStatusPage() {
  const health = useHealthStatus();

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-3xl">System status</h2>
        <p className="mt-2 text-[var(--color-muted)]">
          Live checks against the Express API health endpoint. Values come from the running
          services, not hardcoded dashboard numbers.
        </p>
      </div>

      {health.status === 'loading' || health.status === 'idle' ? (
        <Spinner label="Checking API health…" />
      ) : null}

      {health.status === 'error' ? (
        <Notification
          tone="error"
          title="API unavailable"
          message={`${health.message} Start the backend with npm run dev:server and ensure server/.env is configured.`}
        />
      ) : null}

      {health.status === 'success' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <StatusBadge
              label={health.data.status === 'ok' ? 'Healthy' : 'Degraded'}
              tone={health.data.status === 'ok' ? 'success' : 'warning'}
            />
            <span className="text-sm text-[var(--color-muted)]">
              Checked at {new Date(health.data.timestamp).toLocaleString()}
            </span>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            <StatusCard
              title="MongoDB"
              ok={health.data.checks.database.connected}
              detail={health.data.checks.database.message}
            />
            <StatusCard
              title="ML service"
              ok={health.data.checks.mlService.reachable}
              detail={health.data.checks.mlService.detail}
            />
            <StatusCard
              title="Google Maps key"
              ok={health.data.checks.googleMapsConfigured}
              detail={
                health.data.checks.googleMapsConfigured
                  ? 'API key present on server'
                  : 'Not configured yet — maps features will stay unavailable'
              }
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}

function StatusCard({
  title,
  ok,
  detail,
}: {
  title: string;
  ok: boolean;
  detail: string;
}) {
  return (
    <article className="rounded-xl border border-[var(--color-border)] bg-white p-5">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-lg">{title}</h3>
        <StatusBadge label={ok ? 'Ready' : 'Unavailable'} tone={ok ? 'success' : 'warning'} />
      </div>
      <p className="mt-3 text-sm text-[var(--color-muted)]">{detail}</p>
    </article>
  );
}
