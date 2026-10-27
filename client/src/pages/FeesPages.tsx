import { useEffect, useState, type FormEvent } from 'react';
import { useParams } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { Button } from '../components/ui/Button';
import { DataTable } from '../components/ui/DataTable';
import { Notification } from '../components/ui/Notification';
import { Spinner } from '../components/ui/Spinner';
import { StatusBadge } from '../components/ui/StatusBadge';
import { ApiError, apiRequest } from '../services/apiClient';
import { transportApi } from '../services/transportApi';

export function MyFeesPage() {
  const [fees, setFees] = useState<any[]>([]);
  const [gateway, setGateway] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void transportApi
      .myFees()
      .then((d) => {
        setFees(d.fees);
        setGateway(d.paymentGatewayConfigured);
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Failed'));
  }, []);

  return (
    <div className="space-y-6">
      <h2 className="text-3xl">My fees</h2>
      {!gateway ? (
        <Notification tone="info" title="Manual fee management" message="Online payment gateway is not configured. Status changes are applied by authorized staff." />
      ) : null}
      {error ? <Notification tone="error" title="Error" message={error} /> : null}
      <DataTable
        rows={fees}
        getRowId={(f) => f._id}
        emptyMessage="No fee records for your account."
        columns={[
          { key: 'period', header: 'Period', render: (f) => f.period },
          { key: 'amount', header: 'Amount', render: (f) => `${f.amount} ${f.currency}` },
          { key: 'status', header: 'Status', render: (f) => <StatusBadge label={f.status} tone={f.status === 'PAID' || f.status === 'WAIVED' ? 'success' : 'warning'} /> },
        ]}
      />
    </div>
  );
}

export function FeesManagePage() {
  const [fees, setFees] = useState<any[]>([]);
  const [passengers, setPassengers] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ userId: '', period: 'FALL-2026', amount: 15000, status: 'PENDING' });

  async function load() {
    try {
      const [feeData, users] = await Promise.all([
        transportApi.fees(),
        apiRequest<{ users: any[] }>('/auth/users'),
      ]);
      setFees(feeData.fees);
      setPassengers(users.users.filter((u) => u.role === 'STUDENT_STAFF'));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed');
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    try {
      await transportApi.createFee(form);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed');
    }
  }

  return (
    <div className="space-y-6">
      <h2 className="text-3xl">Fee management</h2>
      <Notification tone="info" title="Manual records" message="Online payment gateway is not configured. Status changes are audited and marked as manually managed." />
      {error ? <Notification tone="error" title="Error" message={error} /> : null}
      <form onSubmit={onCreate} className="grid gap-3 rounded-xl border bg-white p-5 md:grid-cols-4">
        <select className="rounded-md border px-3 py-2" required value={form.userId} onChange={(e) => setForm({ ...form, userId: e.target.value })}>
          <option value="">Passenger</option>
          {passengers.map((u) => (
            <option key={u.id} value={u.id}>{u.name} ({u.email})</option>
          ))}
        </select>
        <input className="rounded-md border px-3 py-2" placeholder="Period" required value={form.period} onChange={(e) => setForm({ ...form, period: e.target.value })} />
        <input className="rounded-md border px-3 py-2" type="number" value={form.amount} onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })} />
        <Button type="submit">Upsert fee</Button>
      </form>
      <DataTable
        rows={fees}
        getRowId={(f) => f._id}
        columns={[
          { key: 'user', header: 'Passenger', render: (f) => f.userId?.name || f.userId },
          { key: 'period', header: 'Period', render: (f) => f.period },
          { key: 'amount', header: 'Amount', render: (f) => `${f.amount} ${f.currency}` },
          { key: 'status', header: 'Status', render: (f) => <StatusBadge label={f.status} tone="info" /> },
          {
            key: 'a',
            header: '',
            render: (f) => (
              <Button variant="secondary" onClick={() => void transportApi.feeStatus(f._id, { status: 'PAID', paymentReference: 'MANUAL' }).then(load)}>
                Mark paid
              </Button>
            ),
          },
        ]}
      />
    </div>
  );
}

export function BoardingPage() {
  const [trips, setTrips] = useState<any[]>([]);
  const [tripId, setTripId] = useState('');
  const [token, setToken] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    void transportApi.trips().then((d) => {
      const boardable = d.trips.filter((t: any) => t.state === 'SCHEDULED' || t.state === 'IN_PROGRESS');
      setTrips(boardable);
      if (boardable[0]) setTripId(boardable[0]._id);
    });
  }, []);

  async function issue() {
    setLoading(true);
    try {
      const res = await transportApi.boardingToken(tripId);
      setToken(res.token);
      setError(null);
    } catch (err) {
      setToken(null);
      setError(err instanceof ApiError ? err.message : 'Failed to generate boarding token');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <h2 className="text-3xl">Boarding pass</h2>
      <p className="text-[var(--color-muted)]">Generates a short-lived token. Fee amounts are never embedded in the QR payload. Show the QR or paste the token for the driver to verify.</p>
      {error ? <Notification tone="error" title="Error" message={error} /> : null}
      <div className="flex flex-wrap gap-3">
        <select className="rounded-md border px-3 py-2" value={tripId} onChange={(e) => setTripId(e.target.value)}>
          <option value="">Select trip</option>
          {trips.map((t) => <option key={t._id} value={t._id}>{t.code} ({t.state})</option>)}
        </select>
        <Button disabled={!tripId || loading} onClick={() => void issue()}>
          {loading ? 'Generating…' : 'Generate token'}
        </Button>
      </div>
      {token ? (
        <div className="rounded-xl border bg-white p-5 inline-flex flex-col items-center gap-3">
          <QRCodeSVG value={token.token} size={180} />
          <code className="text-xs break-all max-w-sm select-all">{token.token}</code>
          <p className="text-sm text-[var(--color-muted)]">Expires {new Date(token.expiresAt).toLocaleString()}</p>
        </div>
      ) : null}
    </div>
  );
}

export function DriverScanPage() {
  const [trips, setTrips] = useState<any[]>([]);
  const [tripId, setTripId] = useState('');
  const [token, setToken] = useState('');
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void transportApi.trips().then((d) => {
      const boardable = d.trips.filter((t: any) => t.state === 'SCHEDULED' || t.state === 'IN_PROGRESS');
      setTrips(boardable);
      const active = boardable.find((t: any) => t.state === 'IN_PROGRESS') || boardable[0];
      if (active) setTripId(active._id);
    });
  }, []);

  async function verify() {
    try {
      const res = await transportApi.verifyBoarding({ tripId, token: token.trim() });
      setResult(res);
      setError(null);
      setToken('');
    } catch (err) {
      setResult(null);
      setError(err instanceof ApiError ? err.message : 'Verification failed');
    }
  }

  return (
    <div className="space-y-6">
      <h2 className="text-3xl">Verify boarding</h2>
      <Notification tone="info" title="Manual fallback" message="Paste the boarding token if camera scanning is unavailable. Capacity and eligibility are enforced by the server." />
      {error ? <Notification tone="error" title="Rejected" message={error} /> : null}
      {result ? (
        <Notification
          tone="success"
          title="Accepted"
          message={`Passenger count ${result.passengerCount}/${result.capacity}`}
        />
      ) : null}
      <div className="grid gap-3 max-w-xl">
        <select className="rounded-md border px-3 py-2" value={tripId} onChange={(e) => setTripId(e.target.value)}>
          <option value="">Trip</option>
          {trips.map((t) => <option key={t._id} value={t._id}>{t.code} ({t.state})</option>)}
        </select>
        <textarea className="rounded-md border px-3 py-2" rows={3} placeholder="Boarding token" value={token} onChange={(e) => setToken(e.target.value)} />
        <Button disabled={!tripId || !token.trim()} onClick={() => void verify()}>Verify</Button>
      </div>
    </div>
  );
}

export function ChatbotPage() {
  const [message, setMessage] = useState('How does boarding QR work?');
  const [answer, setAnswer] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  async function ask() {
    setLoading(true);
    try {
      setAnswer(await transportApi.chat(message));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <h2 className="text-3xl">Transport assistant</h2>
      <Notification tone="info" title="FAQ + live retrieval" message="External LLM RAG is not configured. Answers use approved FAQ content and authenticated live lookups where permitted." />
      <div className="space-y-3 rounded-xl border bg-white p-5">
        <textarea className="w-full rounded-md border px-3 py-2" rows={3} value={message} onChange={(e) => setMessage(e.target.value)} />
        <Button onClick={() => void ask()} disabled={loading}>{loading ? 'Thinking…' : 'Ask'}</Button>
        {answer ? (
          <div className="space-y-2 text-sm">
            <p>{answer.answer}</p>
            {answer.sources?.length ? (
              <ul className="text-[var(--color-muted)]">
                {answer.sources.map((s: any, i: number) => (
                  <li key={i}>Source: {s.title}</li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function NotificationsPage() {
  const [items, setItems] = useState<any[]>([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    try {
      const data = await transportApi.notifications();
      setItems(data.notifications);
      setUnread(data.unreadCount);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load notifications');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-3xl">Notifications ({unread} unread)</h2>
        <Button variant="secondary" disabled={loading || items.length === 0} onClick={() => void transportApi.readAllNotifications().then(load)}>
          Mark all read
        </Button>
      </div>
      {error ? <Notification tone="error" title="Error" message={error} /> : null}
      <div className="space-y-3">
        {loading ? <Spinner label="Loading alerts…" /> : null}
        {!loading
          ? items.map((n) => (
              <article key={n._id} className="rounded-xl border bg-white p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-medium">{n.title}</h3>
                    <p className="mt-1 text-sm text-[var(--color-muted)]">{n.message}</p>
                    <p className="mt-2 text-xs text-[var(--color-muted)]">{new Date(n.createdAt).toLocaleString()}</p>
                  </div>
                  {!n.readAt ? (
                    <Button variant="ghost" onClick={() => void transportApi.readNotification(n._id).then(load)}>
                      Mark read
                    </Button>
                  ) : (
                    <StatusBadge label="Read" tone="neutral" />
                  )}
                </div>
              </article>
            ))
          : null}
        {!loading && items.length === 0 ? (
          <Notification tone="info" title="No alerts yet" message="Trip, boarding, fee, and deviation events will appear here for your account." />
        ) : null}
      </div>
    </div>
  );
}

export function IncidentsPage() {
  const [incidents, setIncidents] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    try {
      setIncidents((await transportApi.incidents()).incidents);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed');
    }
  }

  useEffect(() => {
    void load();
  }, []);

  return (
    <div className="space-y-6">
      <h2 className="text-3xl">Route deviations</h2>
      {error ? <Notification tone="error" title="Error" message={error} /> : null}
      <DataTable
        rows={incidents}
        getRowId={(i) => i._id}
        emptyMessage="No deviation incidents."
        columns={[
          { key: 'trip', header: 'Trip', render: (i) => String(i.tripId) },
          { key: 'dist', header: 'Distance (m)', render: (i) => i.distanceMeters },
          { key: 'status', header: 'Status', render: (i) => <StatusBadge label={i.status} tone={i.status === 'OPEN' ? 'warning' : 'success'} /> },
          {
            key: 'a',
            header: '',
            render: (i) =>
              i.status === 'OPEN' ? (
                <Button variant="secondary" onClick={() => void transportApi.resolveIncident(i._id, 'Manager reviewed').then(load)}>
                  Resolve
                </Button>
              ) : null,
          },
        ]}
      />
    </div>
  );
}

export function SettingsPage() {
  const [settings, setSettings] = useState<any>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    void transportApi.settings().then((d) => setSettings(d.settings));
  }, []);

  if (!settings) return <Spinner />;

  return (
    <div className="space-y-6">
      <h2 className="text-3xl">System settings</h2>
      {message ? <Notification tone="success" title="Saved" message={message} /> : null}
      <div className="grid gap-3 rounded-xl border bg-white p-5 md:grid-cols-2">
        {(
          [
            ['staleLocationSeconds', 'Stale GPS seconds'],
            ['deviationThresholdMeters', 'Deviation threshold (m)'],
            ['deviationConsecutiveUpdates', 'Consecutive off-route updates'],
            ['onTimeToleranceMinutes', 'On-time tolerance (min)'],
            ['boardingTokenTtlMinutes', 'Boarding token TTL (min)'],
            ['locationMinIntervalSeconds', 'Min location interval (s)'],
          ] as const
        ).map(([key, label]) => (
          <label key={key} className="text-sm">
            <span className="mb-1 block">{label}</span>
            <input
              className="w-full rounded-md border px-3 py-2"
              type="number"
              value={settings[key]}
              onChange={(e) => setSettings({ ...settings, [key]: Number(e.target.value) })}
            />
          </label>
        ))}
        <Button
          onClick={() =>
            void transportApi.updateSettings(settings).then((d: { settings: any }) => {
              setSettings(d.settings);
              setMessage('Settings updated');
            })
          }
        >
          Save settings
        </Button>
      </div>
    </div>
  );
}

export function DriversPage() {
  const [drivers, setDrivers] = useState<any[]>([]);
  const [driverUsers, setDriverUsers] = useState<any[]>([]);
  const [form, setForm] = useState({ userId: '', licenseNumber: '', phone: '' });
  const [error, setError] = useState<string | null>(null);

  async function load() {
    const [d, users] = await Promise.all([
      transportApi.drivers(),
      apiRequest<{ users: any[] }>('/auth/users'),
    ]);
    setDrivers(d.drivers);
    setDriverUsers(users.users.filter((u) => u.role === 'DRIVER'));
  }

  useEffect(() => {
    void load().catch((err) => setError(err instanceof ApiError ? err.message : 'Failed'));
  }, []);

  return (
    <div className="space-y-6">
      <h2 className="text-3xl">Drivers</h2>
      {error ? <Notification tone="error" title="Error" message={error} /> : null}
      <form
        className="grid gap-3 rounded-xl border bg-white p-5 md:grid-cols-3"
        onSubmit={(e) => {
          e.preventDefault();
          void transportApi
            .createDriver(form)
            .then(load)
            .catch((err) => setError(err instanceof ApiError ? err.message : 'Failed'));
        }}
      >
        <select
          className="rounded-md border px-3 py-2"
          required
          value={form.userId}
          onChange={(e) => setForm({ ...form, userId: e.target.value })}
        >
          <option value="">Driver user account</option>
          {driverUsers.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name} ({u.email})
            </option>
          ))}
        </select>
        <input
          className="rounded-md border px-3 py-2"
          placeholder="License number"
          required
          value={form.licenseNumber}
          onChange={(e) => setForm({ ...form, licenseNumber: e.target.value })}
        />
        <input
          className="rounded-md border px-3 py-2"
          placeholder="Phone"
          value={form.phone}
          onChange={(e) => setForm({ ...form, phone: e.target.value })}
        />
        <Button type="submit">Link driver profile</Button>
      </form>
      <DataTable
        rows={drivers}
        getRowId={(d) => d._id}
        emptyMessage="No driver profiles yet. Create a DRIVER user, then link a profile."
        columns={[
          { key: 'name', header: 'Name', render: (d) => d.userId?.name || '—' },
          { key: 'email', header: 'Email', render: (d) => d.userId?.email || '—' },
          { key: 'license', header: 'License', render: (d) => d.licenseNumber },
          { key: 'status', header: 'Account', render: (d) => <StatusBadge label={d.userId?.status || '—'} tone="info" /> },
        ]}
      />
    </div>
  );
}

export function TripDetailPage() {
  const { id = '' } = useParams();
  const [trip, setTrip] = useState<any>(null);
  const [stops, setStops] = useState<any[]>([]);
  const [eta, setEta] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    void transportApi
      .trip(id)
      .then(async (d) => {
        setTrip(d.trip);
        setStops(d.stops);
        if (d.stops[0]) {
          try {
            setEta((await transportApi.eta(id, d.stops[0]._id)).eta);
          } catch {
            // ignore
          }
        }
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Failed'));
  }, [id]);

  if (error) return <Notification tone="error" title="Error" message={error} />;
  if (!trip) return <Spinner />;

  return (
    <div className="space-y-6">
      <h2 className="text-3xl">Trip {trip.code}</h2>
      <StatusBadge label={trip.state} tone="info" />
      <p className="text-[var(--color-muted)]">
        Scheduled {new Date(trip.scheduledDepartureAt).toLocaleString()} → {new Date(trip.scheduledArrivalAt).toLocaleString()}
      </p>
      {eta ? (
        <Notification
          tone={eta.source === 'fallback' ? 'info' : 'success'}
          title={`ETA to ${stops[0]?.name || 'next stop'}`}
          message={`${Math.round(eta.predicted_remaining_seconds / 60)} min · ${eta.status || eta.source} · model ${eta.model_id}${eta.warning ? ` · ${eta.warning}` : ''}`}
        />
      ) : null}
      <ul className="space-y-2 text-sm">
        {stops.map((s) => (
          <li key={s._id}>
            {s.sequence}. {s.name} ({s.latitude}, {s.longitude})
          </li>
        ))}
      </ul>
    </div>
  );
}
