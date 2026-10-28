import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { Button } from '../components/ui/Button';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { DataTable } from '../components/ui/DataTable';
import { Notification } from '../components/ui/Notification';
import { Spinner } from '../components/ui/Spinner';
import { StatusBadge } from '../components/ui/StatusBadge';
import { ApiError } from '../services/apiClient';
import { transportApi } from '../services/transportApi';
import { buildTripQrPayload } from '../utils/qrToken';

export function TripsPage() {
  const [trips, setTrips] = useState<any[]>([]);
  const [buses, setBuses] = useState<any[]>([]);
  const [routes, setRoutes] = useState<any[]>([]);
  const [drivers, setDrivers] = useState<any[]>([]);
  const [routeStops, setRouteStops] = useState<any[]>([]);
  const [routeSearch, setRouteSearch] = useState('');
  const [state, setState] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cancelId, setCancelId] = useState<string | null>(null);
  const [reason, setReason] = useState('Operational cancellation');
  const [form, setForm] = useState({
    routeId: '',
    busId: '',
    driverProfileId: '',
    scheduledDepartureAt: '',
    scheduledArrivalAt: '',
  });
  const [createdQr, setCreatedQr] = useState<string | null>(null);

  const selectedBus = buses.find((b) => b._id === form.busId);
  const selectedDriver = drivers.find((d) => d._id === form.driverProfileId);
  const seatCapacity = selectedBus?.capacity ?? '';

  const filteredRoutes = useMemo(() => {
    const q = routeSearch.trim().toLowerCase();
    if (!q) return routes;
    return routes.filter(
      (r) =>
        String(r.code).toLowerCase().includes(q) ||
        String(r.name).toLowerCase().includes(q) ||
        String(r.description || '').toLowerCase().includes(q),
    );
  }, [routes, routeSearch]);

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

  useEffect(() => {
    if (!form.routeId) {
      setRouteStops([]);
      return;
    }
    let cancelled = false;
    void transportApi
      .stops(form.routeId)
      .then((data) => {
        if (!cancelled) setRouteStops(data.stops || []);
      })
      .catch(() => {
        if (!cancelled) setRouteStops([]);
      });
    return () => {
      cancelled = true;
    };
  }, [form.routeId]);

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    try {
      const selected = buses.find((b) => b._id === form.busId);
      const driverFromBus = selected?.assignedDriverUserId
        ? drivers.find(
            (d) =>
              String(d.userId?._id || d.userId) ===
              String(selected.assignedDriverUserId?._id || selected.assignedDriverUserId),
          )
        : null;
      const driverProfileId = form.driverProfileId || driverFromBus?._id;
      if (!driverProfileId) {
        setError('Selected bus has no registered driver. Register the driver first.');
        return;
      }
      const created = (await transportApi.createTrip({
        routeId: form.routeId,
        busId: form.busId,
        driverProfileId,
        scheduledDepartureAt: new Date(form.scheduledDepartureAt).toISOString(),
        scheduledArrivalAt: new Date(form.scheduledArrivalAt).toISOString(),
        dropoffDepartureAt: new Date(form.scheduledArrivalAt).toISOString(),
      })) as { trip?: { boardingQrToken?: string; code?: string } };
      setCreatedQr(created.trip?.boardingQrToken || null);
      setForm({
        routeId: '',
        busId: '',
        driverProfileId: '',
        scheduledDepartureAt: '',
        scheduledArrivalAt: '',
      });
      setRouteSearch('');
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
          <p className="mt-2 text-[var(--color-muted)]">
            Create trips for a route’s bus/driver. Driver starts live GPS; trip auto-ends after 6 hours (kept in history).
          </p>
        </div>
        <select className="rounded-md border px-3 py-2" value={state} onChange={(e) => setState(e.target.value)}>
          <option value="">All states</option>
          {['SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'].map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </div>
      {error ? <Notification tone="error" title="Error" message={error} /> : null}
      <form onSubmit={onCreate} className="form-card grid gap-3 rounded-xl border bg-white p-5 md:grid-cols-3">
        <label className="text-sm md:col-span-3">
          Search routes
          <input
            className="mt-1 w-full rounded-md border px-3 py-2"
            placeholder="Search by route number or name"
            value={routeSearch}
            onChange={(e) => setRouteSearch(e.target.value)}
          />
        </label>
        <label className="text-sm md:col-span-1">
          Route
          <select
            className="mt-1 w-full rounded-md border px-3 py-2"
            required
            value={form.routeId}
            onChange={(e) => setForm({ ...form, routeId: e.target.value })}
          >
            <option value="">Select route</option>
            {filteredRoutes.map((r) => (
              <option key={r._id} value={r._id}>
                {r.code} — {r.name}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Bus plate number
          <select
            className="mt-1 w-full rounded-md border px-3 py-2"
            required
            value={form.busId}
            onChange={(e) => {
              const busId = e.target.value;
              const bus = buses.find((b) => b._id === busId);
              const driver = bus?.assignedDriverUserId
                ? drivers.find(
                    (d) =>
                      String(d.userId?._id || d.userId) ===
                      String(bus.assignedDriverUserId?._id || bus.assignedDriverUserId),
                  )
                : null;
              setForm({ ...form, busId, driverProfileId: driver?._id || '' });
            }}
          >
            <option value="">Select registered plate</option>
            {buses.map((b) => (
              <option key={b._id} value={b._id}>
                {b.registrationNumber} — {b.displayName || b.code}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Driver (auto)
          <input
            className="mt-1 w-full rounded-md border bg-slate-50 px-3 py-2"
            readOnly
            placeholder="Select a bus plate"
            value={selectedDriver?.userId?.name || ''}
          />
        </label>
        <label className="text-sm">
          Seat capacity (auto)
          <input
            className="mt-1 w-full rounded-md border bg-slate-50 px-3 py-2"
            readOnly
            placeholder="Select a bus plate"
            value={seatCapacity === '' ? '' : String(seatCapacity)}
          />
        </label>
        <label className="text-sm">
          Pick departure
          <input
            className="mt-1 w-full rounded-md border px-3 py-2"
            type="datetime-local"
            required
            value={form.scheduledDepartureAt}
            onChange={(e) => setForm({ ...form, scheduledDepartureAt: e.target.value })}
          />
        </label>
        <label className="text-sm">
          Drop-off departure
          <input
            className="mt-1 w-full rounded-md border px-3 py-2"
            type="datetime-local"
            required
            value={form.scheduledArrivalAt}
            onChange={(e) => setForm({ ...form, scheduledArrivalAt: e.target.value })}
          />
        </label>
        <div className="flex items-end">
          <Button type="submit" className="w-full">Schedule trip</Button>
        </div>
        {form.routeId ? (
          <div className="md:col-span-3 rounded-lg border border-[var(--color-border)] bg-slate-50 p-3">
            <p className="text-sm font-medium">Route stops ({routeStops.length})</p>
            {routeStops.length ? (
              <ol className="mt-2 max-h-40 list-decimal space-y-1 overflow-y-auto pl-5 text-sm text-[var(--color-muted)]">
                {routeStops
                  .slice()
                  .sort((a, b) => a.sequence - b.sequence)
                  .map((s) => (
                    <li key={s._id || `${s.sequence}-${s.name}`}>{s.name}</li>
                  ))}
              </ol>
            ) : (
              <p className="mt-2 text-sm text-[var(--color-muted)]">Loading stops…</p>
            )}
          </div>
        ) : null}
      </form>
      {createdQr ? (
        <div className="inline-flex flex-col items-center gap-2 rounded-xl border bg-white p-4">
          <p className="text-sm font-medium">Trip QR (also on driver portal)</p>
          <QRCodeSVG value={buildTripQrPayload(createdQr)} size={180} level="M" includeMargin />
          <code className="max-w-xs break-all text-xs">{buildTripQrPayload(createdQr)}</code>
        </div>
      ) : null}
      {loading ? <Spinner /> : (
        <DataTable
          rows={trips}
          getRowId={(t) => t._id}
          columns={[
            { key: 'code', header: 'Code', render: (t) => <Link className="text-[var(--color-primary)] underline" to={`/trips/${t._id}`}>{t.code}</Link> },
            { key: 'route', header: 'Route', render: (t) => t.routeId?.code || '—' },
            { key: 'bus', header: 'Bus', render: (t) => t.busId?.registrationNumber || t.busId?.code || '—' },
            { key: 'dep', header: 'Departure', render: (t) => new Date(t.scheduledDepartureAt).toLocaleString() },
            { key: 'state', header: 'State', render: (t) => <StatusBadge label={t.state} tone={t.state === 'IN_PROGRESS' ? 'info' : t.state === 'COMPLETED' ? 'success' : t.state === 'CANCELLED' ? 'danger' : 'neutral'} /> },
            {
              key: 'actions',
              header: 'Actions',
              render: (t) => (
                <div className="flex flex-wrap gap-2">
                  {t.state === 'SCHEDULED' ? (
                    <Button variant="danger" onClick={() => setCancelId(t._id)}>Cancel</Button>
                  ) : null}
                  {t.state === 'IN_PROGRESS' ? (
                    <span className="text-xs text-[var(--color-muted)]">
                      Driver started · auto-ends after 6h
                      {t.liveEndsAt ? ` (${new Date(t.liveEndsAt).toLocaleString()})` : ''}
                    </span>
                  ) : null}
                  {t.state === 'COMPLETED' ? (
                    <span className="text-xs text-[var(--color-muted)]">Ended (kept in history)</span>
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
