import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { DataTable } from '../components/ui/DataTable';
import { Notification } from '../components/ui/Notification';
import { Spinner } from '../components/ui/Spinner';
import { StatusBadge } from '../components/ui/StatusBadge';
import { ApiError } from '../services/apiClient';
import { transportApi } from '../services/transportApi';

export function TripsPage() {
  const [trips, setTrips] = useState<any[]>([]);
  const [buses, setBuses] = useState<any[]>([]);
  const [routes, setRoutes] = useState<any[]>([]);
  const [drivers, setDrivers] = useState<any[]>([]);
  const [state, setState] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cancelId, setCancelId] = useState<string | null>(null);
  const [reason, setReason] = useState('Operational cancellation');
  const [form, setForm] = useState({
    code: '',
    routeId: '',
    busId: '',
    driverProfileId: '',
    scheduledDepartureAt: '',
    scheduledArrivalAt: '',
  });

  async function load() {
    setLoading(true);
    try {
      const [t, b, r, d] = await Promise.all([
        transportApi.trips(state || undefined),
        transportApi.buses(),
        transportApi.routes(),
        transportApi.drivers(),
      ]);
      setTrips(t.trips);
      setBuses(b.buses.filter((x: any) => x.status === 'ACTIVE'));
      setRoutes(r.routes.filter((x: any) => x.active));
      setDrivers(d.drivers);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load trips');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, [state]);

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    try {
      await transportApi.createTrip({
        ...form,
        scheduledDepartureAt: new Date(form.scheduledDepartureAt).toISOString(),
        scheduledArrivalAt: new Date(form.scheduledArrivalAt).toISOString(),
      });
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Create failed');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-3xl">Trips</h2>
          <p className="mt-2 text-[var(--color-muted)]">Schedule, assign, and manage trip lifecycle.</p>
        </div>
        <select className="rounded-md border px-3 py-2" value={state} onChange={(e) => setState(e.target.value)}>
          <option value="">All states</option>
          {['SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'].map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </div>
      {error ? <Notification tone="error" title="Error" message={error} /> : null}
      <form onSubmit={onCreate} className="grid gap-3 rounded-xl border bg-white p-5 md:grid-cols-3">
        <input className="rounded-md border px-3 py-2" placeholder="Trip code" required value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} />
        <select className="rounded-md border px-3 py-2" required value={form.routeId} onChange={(e) => setForm({ ...form, routeId: e.target.value })}>
          <option value="">Route</option>
          {routes.map((r) => <option key={r._id} value={r._id}>{r.code} — {r.name}</option>)}
        </select>
        <select className="rounded-md border px-3 py-2" required value={form.busId} onChange={(e) => setForm({ ...form, busId: e.target.value })}>
          <option value="">Bus</option>
          {buses.map((b) => <option key={b._id} value={b._id}>{b.code} ({b.capacity})</option>)}
        </select>
        <select className="rounded-md border px-3 py-2" required value={form.driverProfileId} onChange={(e) => setForm({ ...form, driverProfileId: e.target.value })}>
          <option value="">Driver</option>
          {drivers.map((d) => <option key={d._id} value={d._id}>{d.userId?.name || d.licenseNumber}</option>)}
        </select>
        <input className="rounded-md border px-3 py-2" type="datetime-local" required value={form.scheduledDepartureAt} onChange={(e) => setForm({ ...form, scheduledDepartureAt: e.target.value })} />
        <input className="rounded-md border px-3 py-2" type="datetime-local" required value={form.scheduledArrivalAt} onChange={(e) => setForm({ ...form, scheduledArrivalAt: e.target.value })} />
        <Button type="submit">Schedule trip</Button>
      </form>
      {loading ? <Spinner /> : (
        <DataTable
          rows={trips}
          getRowId={(t) => t._id}
          columns={[
            { key: 'code', header: 'Code', render: (t) => <Link className="text-[var(--color-primary)] underline" to={`/trips/${t._id}`}>{t.code}</Link> },
            { key: 'route', header: 'Route', render: (t) => t.routeId?.code || '—' },
            { key: 'bus', header: 'Bus', render: (t) => t.busId?.code || '—' },
            { key: 'dep', header: 'Departure', render: (t) => new Date(t.scheduledDepartureAt).toLocaleString() },
            { key: 'state', header: 'State', render: (t) => <StatusBadge label={t.state} tone={t.state === 'IN_PROGRESS' ? 'info' : t.state === 'COMPLETED' ? 'success' : t.state === 'CANCELLED' ? 'danger' : 'neutral'} /> },
            {
              key: 'actions',
              header: 'Actions',
              render: (t) => (
                <div className="flex flex-wrap gap-2">
                  {t.state === 'SCHEDULED' ? (
                    <>
                      <Button variant="secondary" onClick={() => void transportApi.startTrip(t._id).then(load).catch((err) => setError(err.message))}>Start</Button>
                      <Button variant="danger" onClick={() => setCancelId(t._id)}>Cancel</Button>
                    </>
                  ) : null}
                  {t.state === 'IN_PROGRESS' ? (
                    <Button variant="secondary" onClick={() => void transportApi.completeTrip(t._id).then(load).catch((err) => setError(err.message))}>Complete</Button>
                  ) : null}
                </div>
              ),
            },
          ]}
        />
      )}
      <ConfirmDialog
        open={Boolean(cancelId)}
        title="Cancel trip"
        message={`Reason: ${reason}`}
        confirmLabel="Cancel trip"
        danger
        onCancel={() => setCancelId(null)}
        onConfirm={() => {
          if (!cancelId) return;
          void transportApi
            .cancelTrip(cancelId, reason)
            .then(() => {
              setCancelId(null);
              return load();
            })
            .catch((err) => setError(err.message));
        }}
      />
      {cancelId ? (
        <input className="w-full rounded-md border px-3 py-2" value={reason} onChange={(e) => setReason(e.target.value)} />
      ) : null}
    </div>
  );
}
