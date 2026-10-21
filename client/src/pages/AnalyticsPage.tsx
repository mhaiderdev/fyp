import { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Button } from '../components/ui/Button';
import { Notification } from '../components/ui/Notification';
import { Spinner } from '../components/ui/Spinner';
import { ApiError } from '../services/apiClient';
import { transportApi } from '../services/transportApi';

export function AnalyticsPage() {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void transportApi
      .analytics()
      .then(setData)
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Failed to load analytics'));
  }, []);

  if (error) return <Notification tone="error" title="Analytics unavailable" message={error} />;
  if (!data) return <Spinner label="Calculating KPIs from database…" />;

  const kpis = [
    ['Scheduled', data.kpis.scheduled],
    ['Completed', data.kpis.completed],
    ['Cancelled', data.kpis.cancelled],
    ['In progress', data.kpis.inProgress],
    ['Avg delay (min)', data.kpis.averageDelayMinutes ?? 'n/a'],
    ['On-time %', data.kpis.onTimePercentage ?? 'n/a'],
    ['Deviations', data.kpis.deviationIncidents],
    ['Stale GPS', data.kpis.staleGpsBuses],
    ['ETA MAE (min)', data.kpis.etaModelMaeMinutes ?? 'n/a'],
  ];

  const chartData = data.routePerformance.map((r: any) => ({
    route: r.routeId.slice(-4),
    trips: r.tripVolume,
    delay: r.averageDelayMinutes ?? 0,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-3xl">Analytics</h2>
          <p className="mt-2 text-[var(--color-muted)]">
            KPIs are computed from persisted trip records — not hardcoded demo charts.
          </p>
        </div>
        <Button
          variant="secondary"
          onClick={() => {
            void fetch(`${import.meta.env.VITE_API_BASE_URL || '/api'}/analytics/export.csv`, {
              credentials: 'include',
            })
              .then(async (res) => {
                if (!res.ok) throw new Error('Export failed');
                const blob = await res.blob();
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = 'trip-report.csv';
                a.click();
                URL.revokeObjectURL(url);
              })
              .catch((err) => setError(err instanceof Error ? err.message : 'Export failed'));
          }}
        >
          Export CSV
        </Button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {kpis.map(([label, value]) => (
          <article key={String(label)} className="rounded-xl border bg-white p-4">
            <p className="text-sm text-[var(--color-muted)]">{label}</p>
            <p className="mt-2 text-2xl font-semibold">{value}</p>
          </article>
        ))}
      </div>
      {chartData.length === 0 ? (
        <Notification tone="info" title="No chart data" message="Schedule and complete trips to populate route performance." />
      ) : (
        <div className="h-80 rounded-xl border bg-white p-4">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="route" />
              <YAxis />
              <Tooltip />
              <Bar dataKey="trips" fill="#1f4e79" name="Trip volume" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
      <details className="rounded-xl border bg-white p-4 text-sm text-[var(--color-muted)]">
        <summary className="cursor-pointer font-medium text-[var(--color-ink)]">Metric definitions</summary>
        <ul className="mt-3 space-y-2">
          {Object.entries(data.definitions).map(([k, v]) => (
            <li key={k}>
              <strong>{k}:</strong> {String(v)}
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}
