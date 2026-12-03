import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { DataTable } from '../components/ui/DataTable';
import { Notification } from '../components/ui/Notification';
import { Spinner } from '../components/ui/Spinner';
import { StatusBadge } from '../components/ui/StatusBadge';
import { ApiError } from '../services/apiClient';
import { transportApi } from '../services/transportApi';

const REASONS = [
  { value: 'ACCIDENT', label: 'Accident' },
  { value: 'TYRE_PUNCTURE', label: 'Tyre puncture' },
  { value: 'BREAKDOWN', label: 'Breakdown' },
  { value: 'MEDICAL', label: 'Medical' },
  { value: 'OTHER', label: 'Other' },
] as const;

const DEFAULT_ALERT =
  'Emergency Alert! Your regular bus is unavailable. A backup bus is on the way. Kindly wait at your designated stop. You can track the backup bus live. Thank you for your patience.';

function toneFor(state: string) {
  if (state === 'ACTIVE' || state === 'APPROVED' || state === 'ACKNOWLEDGED') return 'success';
  if (state === 'READY' || state === 'OPEN') return 'warning';
  if (state === 'CANCELLED') return 'danger';
  return 'neutral';
}

function locText(loc?: { latitude?: number; longitude?: number } | null) {
  if (loc?.latitude == null || loc?.longitude == null) return 'Not available';
  return `${loc.latitude.toFixed(5)}, ${loc.longitude.toFixed(5)}`;
}

export function EmergencyPage() {
  const [emergencies, setEmergencies] = useState<any[]>([]);
  const [buses, setBuses] = useState<any[]>([]);
  const [routes, setRoutes] = useState<any[]>([]);
  const [drivers, setDrivers] = useState<any[]>([]);
  const [trips, setTrips] = useState<any[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<{ emergency: any; students: any[]; studentCount: number } | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [createForm, setCreateForm] = useState({
    reason: 'BREAKDOWN',
    reasonNotes: '',
    routeId: '',
    affectedBusId: '',
    affectedTripId: '',
  });
  const [backupForm, setBackupForm] = useState({
    backupBusId: '',
    backupDriverProfileId: '',
  });
  const [alertMessage, setAlertMessage] = useState(DEFAULT_ALERT);

  const selected = detail?.emergency;

  const routeTrips = useMemo(
    () =>
      trips.filter(
        (t) =>
          String(t.routeId?._id || t.routeId) === createForm.routeId &&
          (t.state === 'SCHEDULED' || t.state === 'IN_PROGRESS'),
      ),
    [trips, createForm.routeId],
  );

  async function loadList() {
    const [e, b, r, d, t] = await Promise.all([
      transportApi.emergencies(),
      transportApi.buses(),
      transportApi.routes(),
      transportApi.drivers(),
      transportApi.trips(),
    ]);
    setEmergencies(e.emergencies || []);
    setBuses(b.buses || []);
    setRoutes((r.routes || []).filter((x: any) => x.active !== false));
    setDrivers(d.drivers || []);
    setTrips(t.trips || []);
  }

  async function loadDetail(id: string) {
    const data = await transportApi.emergency(id);
    setDetail(data);
    setSelectedId(id);
    if (data.emergency?.studentAlertMessage) {
      setAlertMessage(data.emergency.studentAlertMessage);
    }
    if (data.emergency?.backupBusId) {
      setBackupForm({
        backupBusId: String(data.emergency.backupBusId._id || data.emergency.backupBusId),
        backupDriverProfileId: String(
          data.emergency.backupDriverProfileId?._id || data.emergency.backupDriverProfileId || '',
        ),
      });
    }
  }

  async function refresh() {
    setLoading(true);
    setError(null);
    try {
      await loadList();
      if (selectedId) await loadDetail(selectedId);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load emergencies');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await transportApi.createEmergency({
        reason: createForm.reason,
        reasonNotes: createForm.reasonNotes || undefined,
        routeId: createForm.routeId,
        affectedBusId: createForm.affectedBusId,
        affectedTripId: createForm.affectedTripId || undefined,
      });
      setMessage(`Emergency ${res.emergency.code} created.`);
      setCreateForm({
        reason: 'BREAKDOWN',
        reasonNotes: '',
        routeId: '',
        affectedBusId: '',
        affectedTripId: '',
      });
      await loadList();
      await loadDetail(String(res.emergency._id));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to create emergency');
    } finally {
      setBusy(false);
    }
  }

  async function runAction(label: string, fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await fn();
      setMessage(label);
      await refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : label.replace('…', ' failed'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-3xl">Emergency</h2>
        <p className="mt-2 text-sm text-[var(--color-muted)]">
          Create accident/breakdown requests, assign a backup bus & driver, approve alerts, and
          monitor the emergency trip until students are dropped safely.
        </p>
      </div>

      {error ? <Notification tone="error" title="Error" message={error} /> : null}
      {message ? <Notification tone="success" title="Done" message={message} /> : null}

      <form
        onSubmit={onCreate}
        className="form-card grid gap-3 rounded-xl border bg-white p-5 md:grid-cols-2"
      >
        <h3 className="md:col-span-2 text-xl">1. Create emergency request</h3>
        <select
          className="rounded-md border px-3 py-2"
          required
          value={createForm.reason}
          onChange={(e) => setCreateForm({ ...createForm, reason: e.target.value })}
        >
          {REASONS.map((r) => (
            <option key={r.value} value={r.value}>
              {r.label}
            </option>
          ))}
        </select>
        <input
          className="rounded-md border px-3 py-2"
          placeholder="Notes (optional)"
          value={createForm.reasonNotes}
          onChange={(e) => setCreateForm({ ...createForm, reasonNotes: e.target.value })}
        />
        <select
          className="rounded-md border px-3 py-2"
          required
          value={createForm.routeId}
          onChange={(e) =>
            setCreateForm({ ...createForm, routeId: e.target.value, affectedTripId: '' })
          }
        >
          <option value="">Affected route</option>
          {routes.map((r) => (
            <option key={r._id} value={r._id}>
              {r.code} — {r.name}
            </option>
          ))}
        </select>
        <select
          className="rounded-md border px-3 py-2"
          required
          value={createForm.affectedBusId}
          onChange={(e) => setCreateForm({ ...createForm, affectedBusId: e.target.value })}
        >
          <option value="">Affected bus</option>
          {buses.map((b) => (
            <option key={b._id} value={b._id}>
              {b.code} · {b.registrationNumber} · {b.status}
            </option>
          ))}
        </select>
        <select
          className="rounded-md border px-3 py-2 md:col-span-2"
          value={createForm.affectedTripId}
          onChange={(e) => setCreateForm({ ...createForm, affectedTripId: e.target.value })}
        >
          <option value="">Affected trip (optional — auto-detect if empty)</option>
          {routeTrips.map((t) => (
            <option key={t._id} value={t._id}>
              {t.code} · {t.state} · bus {t.busId?.registrationNumber || t.busId?.code || '—'}
            </option>
          ))}
        </select>
        <div className="md:col-span-2">
          <Button type="submit" disabled={busy}>
            {busy ? 'Saving…' : 'Create emergency'}
          </Button>
        </div>
      </form>

      {loading ? <Spinner label="Loading emergencies…" /> : null}

      <DataTable
        rows={emergencies}
        getRowId={(row) => row._id}
        emptyMessage="No emergency requests yet."
        columns={[
          { key: 'code', header: 'Code', render: (r) => r.code },
          {
            key: 'reason',
            header: 'Reason',
            render: (r) => String(r.reason || '').replaceAll('_', ' '),
          },
          {
            key: 'route',
            header: 'Route',
            render: (r) => r.routeId?.code || '—',
          },
          {
            key: 'bus',
            header: 'Affected bus',
            render: (r) => r.affectedBusId?.registrationNumber || r.affectedBusId?.code || '—',
          },
          {
            key: 'state',
            header: 'State',
            render: (r) => <StatusBadge label={r.state} tone={toneFor(r.state)} />,
          },
          {
            key: 'open',
            header: '',
            render: (r) => (
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => void loadDetail(String(r._id)).catch((err) => setError(err.message))}
              >
                Manage
              </Button>
            ),
          },
        ]}
      />

      {selected ? (
        <div className="space-y-4 rounded-xl border bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-2xl">{selected.code}</h3>
              <p className="text-sm text-[var(--color-muted)]">
                {String(selected.reason).replaceAll('_', ' ')} ·{' '}
                <StatusBadge label={selected.state} tone={toneFor(selected.state)} />
              </p>
            </div>
            <Button variant="ghost" onClick={() => void refresh()}>
              Refresh
            </Button>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <section className="rounded-lg border bg-slate-50 p-4 text-sm">
              <h4 className="mb-2 font-semibold">Affected bus details</h4>
              <p>Bus: {selected.affectedBusId?.code} · {selected.affectedBusId?.registrationNumber}</p>
              <p>
                Driver:{' '}
                {selected.affectedDriverProfileId?.userId?.name || '—'} ·{' '}
                {selected.affectedDriverProfileId?.phone || 'no phone'}
              </p>
              <p>
                Route: {selected.routeId?.code} — {selected.routeId?.name}
              </p>
              <p>
                Trip: {selected.affectedTripId?.code || '—'} ({selected.affectedTripId?.state || 'n/a'})
              </p>
              <p>
                Location:{' '}
                {locText(selected.affectedLocation || selected.affectedTripId?.lastLocation)}
              </p>
              <p className="mt-2">Students on route: {detail?.studentCount ?? 0}</p>
            </section>

            <section className="rounded-lg border bg-slate-50 p-4 text-sm">
              <h4 className="mb-2 font-semibold">Backup assignment</h4>
              <p>
                Backup bus:{' '}
                {selected.backupBusId
                  ? `${selected.backupBusId.code} · ${selected.backupBusId.registrationNumber}`
                  : 'Not assigned'}
              </p>
              <p>
                Backup driver: {selected.backupDriverProfileId?.userId?.name || '—'} ·{' '}
                {selected.backupDriverProfileId?.phone || '—'}
              </p>
              <p>
                Backup trip: {selected.backupTripId?.code || '—'} (
                {selected.backupTripId?.state || 'n/a'})
              </p>
              {selected.backupTripId?._id ? (
                <p className="mt-2">
                  <Link className="underline" to="/live">
                    Open live map
                  </Link>{' '}
                  ·{' '}
                  <Link className="underline" to={`/trips/${selected.backupTripId._id}`}>
                    Trip detail / ETA
                  </Link>
                </p>
              ) : null}
            </section>
          </div>

          {(selected.state === 'OPEN' || selected.state === 'READY') && (
            <form
              className="grid gap-3 rounded-lg border p-4 md:grid-cols-3"
              onSubmit={(e) => {
                e.preventDefault();
                void runAction('Backup assigned.', async () => {
                  await transportApi.assignEmergencyBackup(String(selected._id), backupForm);
                });
              }}
            >
              <h4 className="md:col-span-3 font-semibold">2. Assign backup bus & driver</h4>
              <select
                className="rounded-md border px-3 py-2"
                required
                value={backupForm.backupBusId}
                onChange={(e) => setBackupForm({ ...backupForm, backupBusId: e.target.value })}
              >
                <option value="">Backup bus</option>
                {buses
                  .filter((b) => b.status === 'ACTIVE' && String(b._id) !== String(selected.affectedBusId?._id || selected.affectedBusId))
                  .map((b) => (
                    <option key={b._id} value={b._id}>
                      {b.code} · {b.registrationNumber}
                    </option>
                  ))}
              </select>
              <select
                className="rounded-md border px-3 py-2"
                required
                value={backupForm.backupDriverProfileId}
                onChange={(e) =>
                  setBackupForm({ ...backupForm, backupDriverProfileId: e.target.value })
                }
              >
                <option value="">Backup driver</option>
                {drivers
                  .filter(
                    (d) =>
                      String(d._id) !==
                      String(selected.affectedDriverProfileId?._id || selected.affectedDriverProfileId),
                  )
                  .map((d) => (
                    <option key={d._id} value={d._id}>
                      {d.userId?.name || 'Driver'} · {d.phone || 'no phone'} ·{' '}
                      {d.assignedRouteId?.code || 'unassigned'}
                    </option>
                  ))}
              </select>
              <Button type="submit" disabled={busy}>
                Save backup
              </Button>
            </form>
          )}

          {selected.state === 'READY' ? (
            <div className="space-y-3 rounded-lg border p-4">
              <h4 className="font-semibold">3. Approve & alert students + backup driver</h4>
              <textarea
                className="min-h-24 w-full rounded-md border px-3 py-2 text-sm"
                value={alertMessage}
                onChange={(e) => setAlertMessage(e.target.value)}
              />
              <Button
                disabled={busy}
                onClick={() =>
                  void runAction('Approved. Driver and students notified.', async () => {
                    await transportApi.approveEmergency(String(selected._id), {
                      studentAlertMessage: alertMessage,
                    });
                  })
                }
              >
                Approve emergency
              </Button>
            </div>
          ) : null}

          <div className="flex flex-wrap gap-2">
            {['APPROVED', 'ACKNOWLEDGED', 'ACTIVE'].includes(selected.state) ? (
              <Button
                disabled={busy}
                onClick={() =>
                  void runAction('Emergency completed.', async () => {
                    await transportApi.completeEmergency(String(selected._id));
                  })
                }
              >
                Mark completed (safe drop)
              </Button>
            ) : null}
            {!['COMPLETED', 'CANCELLED'].includes(selected.state) ? (
              <Button
                variant="danger"
                disabled={busy}
                onClick={() => {
                  const reason = window.prompt('Cancellation reason?');
                  if (!reason || reason.trim().length < 3) return;
                  void runAction('Emergency cancelled.', async () => {
                    await transportApi.cancelEmergency(String(selected._id), reason.trim());
                  });
                }}
              >
                Cancel
              </Button>
            ) : null}
          </div>

          <section>
            <h4 className="mb-2 font-semibold">Students on this route ({detail?.studentCount ?? 0})</h4>
            <DataTable
              rows={detail?.students || []}
              getRowId={(s) => s.userId}
              emptyMessage="No students registered on this route."
              columns={[
                { key: 'name', header: 'Name', render: (s) => s.name },
                { key: 'roll', header: 'Roll', render: (s) => s.rollNumber },
                { key: 'stop', header: 'Stop', render: (s) => s.stop },
                { key: 'phone', header: 'Phone', render: (s) => s.phone },
                { key: 'status', header: 'Account', render: (s) => s.status },
              ]}
            />
          </section>
        </div>
      ) : null}
    </div>
  );
}
