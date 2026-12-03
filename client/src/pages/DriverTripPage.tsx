import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { io } from 'socket.io-client';
import { QRCodeSVG } from 'qrcode.react';
import { Button } from '../components/ui/Button';
import { Notification } from '../components/ui/Notification';
import { Spinner } from '../components/ui/Spinner';
import { StatusBadge } from '../components/ui/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { useDriverTracking } from '../context/DriverTrackingContext';
import { ApiError } from '../services/apiClient';
import { transportApi } from '../services/transportApi';
import { buildTripQrPayload } from '../utils/qrToken';

type ScanAlert = {
  id: string;
  text: string;
  at: string;
};

function alertsKey(userId?: string) {
  return `lgu_driver_scan_alerts:${userId || 'anon'}`;
}

function loadStoredAlerts(userId?: string): ScanAlert[] {
  try {
    const raw = sessionStorage.getItem(alertsKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ScanAlert[];
    return Array.isArray(parsed) ? parsed.slice(0, 20) : [];
  } catch {
    return [];
  }
}

function saveStoredAlerts(userId: string | undefined, alerts: ScanAlert[]) {
  try {
    sessionStorage.setItem(alertsKey(userId), JSON.stringify(alerts.slice(0, 20)));
  } catch {
    // ignore
  }
}

export function DriverTripPage() {
  const auth = useAuth();
  const tracking = useDriverTracking();
  const [trips, setTrips] = useState<any[]>([]);
  const [emergencies, setEmergencies] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [boardings, setBoardings] = useState<any[]>([]);
  const [scanAlerts, setScanAlerts] = useState<ScanAlert[]>([]);
  const [starting, setStarting] = useState(false);
  const [emergencyBusy, setEmergencyBusy] = useState(false);
  const myTripIds = useRef(new Set<string>());

  useEffect(() => {
    setScanAlerts(loadStoredAlerts(auth.user?.id));
  }, [auth.user?.id]);

  async function load() {
    try {
      const [data, emg] = await Promise.all([
        transportApi.trips(),
        transportApi.emergencies().catch(() => ({ emergencies: [] })),
      ]);
      setTrips(data.trips);
      setEmergencies(emg.emergencies || []);
      const mine = new Set<string>();
      for (const t of data.trips) {
        if (t.state === 'SCHEDULED' || t.state === 'IN_PROGRESS') mine.add(String(t._id));
      }
      myTripIds.current = mine;
      // Only boardings for THIS driver's live/scheduled trip — never another bus on same route.
      const live =
        data.trips.find((t: any) => t.state === 'IN_PROGRESS') ||
        data.trips.find((t: any) => t.state === 'SCHEDULED');
      if (live?._id) {
        try {
          setBoardings((await transportApi.boardingTrip(live._id)).records);
        } catch {
          setBoardings([]);
        }
      } else {
        setBoardings([]);
      }
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load assigned trips');
    }
  }

  function pushAlert(text: string) {
    const next: ScanAlert = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      text,
      at: new Date().toLocaleTimeString(),
    };
    setScanAlerts((prev) => {
      const merged = [next, ...prev].slice(0, 20);
      saveStoredAlerts(auth.user?.id, merged);
      return merged;
    });
  }

  useEffect(() => {
    void load();
    const poll = window.setInterval(() => void load(), 4000);
    const socketUrl = import.meta.env.VITE_SOCKET_URL || window.location.origin;
    const socket = io(socketUrl, { withCredentials: true, path: '/socket.io' });

    socket.on('connect', () => {
      // Re-subscribe to each assigned trip after reconnect.
      void transportApi.trips().then((data) => {
        for (const t of data.trips) {
          if (t.state === 'SCHEDULED' || t.state === 'IN_PROGRESS') {
            socket.emit('subscribe:trip', t._id);
          }
        }
      });
    });

    socket.on(
      'boarding:accepted',
      (payload: {
        tripId?: string;
        studentName?: string;
        rollNumber?: string;
        alreadyBoarded?: boolean;
        scanCount?: number;
        lastScanAt?: string;
      }) => {
        // Ignore scans for other drivers' trips (same route / shared browser).
        if (payload.tripId && myTripIds.current.size && !myTripIds.current.has(String(payload.tripId))) {
          return;
        }
        const when = payload.lastScanAt
          ? new Date(payload.lastScanAt).toLocaleTimeString()
          : new Date().toLocaleTimeString();
        const who = `${payload.studentName || 'A student'}${
          payload.rollNumber ? ` (${payload.rollNumber})` : ''
        }`;
        const text = payload.alreadyBoarded
          ? `${who} re-scanned QR · check-in #${payload.scanCount || '?'} · ${when}`
          : `${who} boarded · ${when}`;
        pushAlert(text);
        void load();
      },
    );
    socket.on('trip:completed', (payload: { tripId?: string; reason?: string }) => {
      if (payload.reason === 'auto_6h') {
        setError('Trip auto-ended after 6 hours. Location sharing stopped.');
      }
      tracking.stopTracking();
      void load();
    });
    return () => {
      window.clearInterval(poll);
      socket.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function startTripFlow(tripId?: string) {
    setStarting(true);
    setError(null);
    tracking.clearError();
    try {
      let liveId = tripId;
      if (tripId) {
        const started = await transportApi.startTrip(tripId);
        liveId = (started as { trip?: { _id?: string } })?.trip?._id || tripId;
      } else {
        const started = await transportApi.startDriverSession();
        liveId = (started as { trip?: { _id?: string }; _id?: string })?.trip?._id
          || (started as { _id?: string })?._id;
      }
      await load();
      const active = liveId || trips.find((t) => t.state === 'IN_PROGRESS')?._id;
      const refreshed = await transportApi.trips();
      const inProgress = refreshed.trips.find((t: any) => t.state === 'IN_PROGRESS');
      const id = String(active || inProgress?._id || '');
      if (!id) {
        setError('Trip did not start. Ask Admin to schedule a trip for your bus first.');
        return;
      }
      tracking.startRealGps(id);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not start trip');
    } finally {
      setStarting(false);
    }
  }

  if (!trips) return <Spinner />;

  const displayError = error || tracking.error;
  const latestAlert = scanAlerts[0];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-3xl">My assigned trips</h2>
        <p className="mt-2 text-[var(--color-muted)]">
          You start the trip (admin only creates it). GPS shares for up to <strong>6 hours</strong>, then the trip auto-ends.
          Status: {tracking.status}
          {tracking.lastSent ? ` · last sent ${tracking.lastSent}` : ''}
        </p>
      </div>

      {auth.user?.status === 'PENDING' ? (
        <Notification
          tone="info"
          title="Waiting for route assignment"
          message="Admin has not assigned a route/trip yet. Start trip works after Admin schedules a trip for your bus."
        />
      ) : null}

      {emergencies.length ? (
        <div className="space-y-3 rounded-xl border border-amber-300 bg-amber-50 p-4">
          <h3 className="text-xl text-amber-900">Emergency backup assignments</h3>
          {emergencies.map((em) => (
            <div key={em._id} className="rounded-lg border bg-white p-3 text-sm">
              <p className="font-medium">
                {em.code} · {String(em.reason || '').replaceAll('_', ' ')} · {em.state}
              </p>
              <p className="text-[var(--color-muted)]">
                Route {em.routeId?.code || '—'} · backup bus{' '}
                {em.backupBusId?.registrationNumber || em.backupBusId?.code || '—'} · trip{' '}
                {em.backupTripId?.code || '—'}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {em.state === 'APPROVED' ? (
                  <Button
                    variant="secondary"
                    disabled={emergencyBusy}
                    onClick={() => {
                      setEmergencyBusy(true);
                      void transportApi
                        .acknowledgeEmergency(String(em._id))
                        .then(load)
                        .catch((err) =>
                          setError(err instanceof ApiError ? err.message : 'Confirm failed'),
                        )
                        .finally(() => setEmergencyBusy(false));
                    }}
                  >
                    Confirm backup duty
                  </Button>
                ) : null}
                {em.state === 'APPROVED' || em.state === 'ACKNOWLEDGED' ? (
                  <Button
                    disabled={emergencyBusy || starting}
                    onClick={() => {
                      setEmergencyBusy(true);
                      void transportApi
                        .startEmergency(String(em._id))
                        .then(async (res) => {
                          await load();
                          const id = String(res.trip?._id || em.backupTripId?._id || '');
                          if (id) tracking.startRealGps(id);
                        })
                        .catch((err) =>
                          setError(err instanceof ApiError ? err.message : 'Start failed'),
                        )
                        .finally(() => setEmergencyBusy(false));
                    }}
                  >
                    Start backup service
                  </Button>
                ) : null}
                <Link to="/live">
                  <Button variant="ghost">Live map</Button>
                </Link>
              </div>
            </div>
          ))}
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <Button disabled={starting} onClick={() => void startTripFlow()}>
          {starting ? 'Starting…' : 'Start trip'}
        </Button>
        <Link to="/live">
          <Button variant="secondary">Open live map</Button>
        </Link>
        {tracking.activeTripId ? (
          <Button variant="secondary" onClick={() => tracking.stopTracking()}>
            Stop GPS sharing
          </Button>
        ) : null}
      </div>

      <Notification
        tone="info"
        title="How live tracking works"
        message="1) Admin creates your trip  2) You tap Start trip (real GPS)  3) Students scan QR (first + re-scan both notify you)  4) Trip auto-ends after 6 hours."
      />

      {latestAlert ? (
        <Notification tone="success" title="Latest student scan" message={latestAlert.text} />
      ) : null}
      {displayError ? <Notification tone="error" title="Notice" message={displayError} /> : null}

      {scanAlerts.length > 1 ? (
        <div className="rounded-xl border bg-white p-4">
          <h3 className="text-sm font-semibold">Recent scan alerts (kept on refresh)</h3>
          <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto text-sm text-[var(--color-muted)]">
            {scanAlerts.map((a) => (
              <li key={a.id}>
                <span className="font-medium text-[var(--color-ink)]">{a.at}</span> — {a.text}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="space-y-4">
        {trips.map((trip) => (
          <article key={trip._id} className="rounded-xl border bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-xl">{trip.code}</h3>
                <p className="text-sm text-[var(--color-muted)]">
                  {trip.routeId?.name || 'Route'} · Bus {trip.busId?.registrationNumber || trip.busId?.code || '—'}
                </p>
              </div>
              <StatusBadge label={trip.state} tone="info" />
            </div>
            <p className="mt-3 text-sm">
              Pick: {new Date(trip.scheduledDepartureAt).toLocaleString()}
              <br />
              Drop-off: {new Date(trip.dropoffDepartureAt || trip.scheduledArrivalAt).toLocaleString()}
              {trip.liveEndsAt ? (
                <>
                  <br />
                  Live session ends: {new Date(trip.liveEndsAt).toLocaleString()} (6-hour limit)
                </>
              ) : null}
            </p>
            {trip.boardingQrToken ? (
              <div className="mt-3 inline-flex flex-col items-center gap-2 rounded-lg border p-3">
                <QRCodeSVG value={buildTripQrPayload(trip.boardingQrToken)} size={160} level="M" includeMargin />
                <span className="text-xs text-[var(--color-muted)]">Students scan this QR to board (same QR every time)</span>
                <code className="max-w-xs break-all text-[10px] text-[var(--color-muted)]">
                  {buildTripQrPayload(trip.boardingQrToken)}
                </code>
              </div>
            ) : null}
            <div className="mt-4 flex flex-wrap gap-2">
              {trip.state === 'SCHEDULED' ? (
                <Button disabled={starting} onClick={() => void startTripFlow(trip._id)}>
                  Start this trip
                </Button>
              ) : null}

              {trip.state === 'IN_PROGRESS' && !tracking.simulating ? (
                <>
                  <Button onClick={() => tracking.startRealGps(trip._id)}>Share current GPS</Button>
                  <Button
                    variant="secondary"
                    onClick={() => void tracking.startSimulationFromCurrentLocation(trip._id)}
                  >
                    Simulate near my location
                  </Button>
                </>
              ) : null}

              {trip.state === 'IN_PROGRESS' && tracking.simulating ? (
                <Button
                  variant="secondary"
                  onClick={() => {
                    tracking.stopTracking();
                    tracking.startRealGps(trip._id);
                  }}
                >
                  Stop simulation · use GPS
                </Button>
              ) : null}

              {trip.state === 'IN_PROGRESS' && trip.liveEndsAt ? (
                <p className="w-full text-sm text-[var(--color-muted)]">
                  Auto-ends at {new Date(trip.liveEndsAt).toLocaleString()} (no manual end)
                </p>
              ) : null}
              {trip.state === 'COMPLETED' ? (
                <p className="w-full text-sm text-emerald-700">Trip ended automatically — still visible for history.</p>
              ) : null}
            </div>
            {(trip.state === 'IN_PROGRESS' || trip.state === 'SCHEDULED') && boardings.length ? (
              <ul className="mt-4 space-y-2 text-sm">
                {boardings.map((b) => (
                  <li key={b._id} className="rounded-md border bg-slate-50 px-3 py-2">
                    <span className="font-medium">
                      {b.passengerUserId?.name || b.passengerUserId}
                    </span>{' '}
                    <StatusBadge label={b.status} tone={b.status === 'ACCEPTED' ? 'success' : 'neutral'} />
                    <span className="mt-1 block text-xs text-[var(--color-muted)]">
                      First onboard: {b.boardedAt ? new Date(b.boardedAt).toLocaleString() : '—'}
                      {' · '}
                      Last scan: {b.lastScanAt ? new Date(b.lastScanAt).toLocaleString() : (b.boardedAt ? new Date(b.boardedAt).toLocaleString() : '—')}
                      {' · '}
                      Scans: {b.scanCount || 1}
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
          </article>
        ))}
        {trips.length === 0 ? (
          <Notification
            tone="info"
            title="No assignments"
            message="Ask Admin to schedule a trip for your registered bus plate, then tap Start trip."
          />
        ) : null}
      </div>
    </div>
  );
}
