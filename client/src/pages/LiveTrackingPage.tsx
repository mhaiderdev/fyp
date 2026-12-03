import { useEffect, useMemo, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { LiveMap } from '../components/maps/LiveMap';
import { Notification } from '../components/ui/Notification';
import { Spinner } from '../components/ui/Spinner';
import { StatusBadge } from '../components/ui/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { ApiError } from '../services/apiClient';
import { transportApi } from '../services/transportApi';

type EtaInfo = {
  stopName?: string;
  predictedRemainingMinutes?: number;
  predictedArrivalAt?: string | null;
  source?: string;
};

type StudentPeer = {
  id: string;
  name: string;
  stopName?: string | null;
  lat: number;
  lng: number;
  stale?: boolean;
  isMe?: boolean;
};

export function LiveTrackingPage() {
  const auth = useAuth();
  const [trips, setTrips] = useState<any[]>([]);
  const [students, setStudents] = useState<StudentPeer[]>([]);
  const [myStop, setMyStop] = useState<{ id: string; name: string; lat: number; lng: number } | null>(
    null,
  );
  const [staleThreshold, setStaleThreshold] = useState(90);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [gpsHint, setGpsHint] = useState<string | null>(null);
  const [socketState, setSocketState] = useState('connecting');
  const [lastPush, setLastPush] = useState<string | null>(null);
  const [emergencies, setEmergencies] = useState<any[]>([]);
  const activeTripIdRef = useRef<string | null>(null);
  const watchRef = useRef<number | null>(null);

  const isStudent = auth.user?.role === 'STUDENT_STAFF';

  async function load() {
    try {
      const data = await transportApi.live();
      setTrips(data.trips);
      setStudents(Array.isArray(data.students) ? data.students : []);
      setMyStop(data.myStop || null);
      setStaleThreshold(data.staleThresholdSeconds);
      activeTripIdRef.current = data.trips[0]?.id || null;
      if (isStudent || auth.user?.role === 'SYSTEM_ADMIN') {
        try {
          const emg = await transportApi.emergencies();
          setEmergencies(emg.emergencies || []);
        } catch {
          setEmergencies([]);
        }
      }
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load live tracking');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    const id = window.setInterval(() => void load(), 5000);
    const socketUrl = import.meta.env.VITE_SOCKET_URL || window.location.origin;
    const socket = io(socketUrl, {
      withCredentials: true,
      path: '/socket.io',
    });
    socket.on('connect', () => {
      setSocketState('connected');
      socket.emit('subscribe:fleet');
      void transportApi.live().then((data) => {
        for (const t of data.trips || []) {
          if (t.id) socket.emit('subscribe:trip', t.id);
        }
      });
    });
    socket.on('disconnect', () => setSocketState('disconnected'));
    socket.on('connect_error', () => setSocketState('error'));
    socket.on('location:update', () => {
      setLastPush(new Date().toLocaleTimeString());
      void load();
    });
    return () => {
      window.clearInterval(id);
      socket.disconnect();
    };
  }, []);

  // Student: share live phone GPS so driver + student maps both show the student pin.
  useEffect(() => {
    if (!isStudent) return;
    if (!navigator.geolocation) {
      setGpsHint('This device cannot share GPS. Allow location on a phone/browser that supports it.');
      return;
    }
    setGpsHint('Sharing your live GPS with the driver map…');
    watchRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        setGpsHint(
          `Your live location: ${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)}`,
        );
        void transportApi
          .postStudentLocation({
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracy: pos.coords.accuracy,
            tripId: activeTripIdRef.current || undefined,
          })
          .then(() => void load())
          .catch((err) => {
            if (err instanceof ApiError) setGpsHint(err.message);
          });
      },
      (err) => {
        setGpsHint(
          `${err.message || 'Location permission denied'}. Allow location so the driver can see where you are.`,
        );
      },
      { enableHighAccuracy: true, maximumAge: 4000, timeout: 20000 },
    );
    return () => {
      if (watchRef.current != null) {
        navigator.geolocation.clearWatch(watchRef.current);
        watchRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isStudent]);

  const mapMarkers = useMemo(() => {
    const markers: Array<{
      id: string;
      lat: number;
      lng: number;
      label: string;
      stale?: boolean;
      kind: 'bus' | 'stop' | 'student';
    }> = [];

    for (const t of trips) {
      if (
        typeof t.lastLocation?.latitude === 'number' &&
        typeof t.lastLocation?.longitude === 'number'
      ) {
        markers.push({
          id: `bus-${t.id}`,
          lat: t.lastLocation.latitude,
          lng: t.lastLocation.longitude,
          label: `Bus ${t.code}`,
          stale: Boolean(t.stale),
          kind: 'bus',
        });
      }
    }

    for (const s of students) {
      markers.push({
        id: `student-${s.id}`,
        lat: s.lat,
        lng: s.lng,
        label: s.isMe
          ? `You (live)${s.stopName ? ` · stop ${s.stopName}` : ''}`
          : `${s.name}${s.stopName ? ` · ${s.stopName}` : ''}`,
        stale: Boolean(s.stale),
        kind: 'student',
      });
    }

    if (myStop && typeof myStop.lat === 'number' && typeof myStop.lng === 'number') {
      markers.push({
        id: `stop-${myStop.id}`,
        lat: myStop.lat,
        lng: myStop.lng,
        label: `Registered stop: ${myStop.name}`,
        stale: false,
        kind: 'stop',
      });
    }

    return markers;
  }, [trips, students, myStop]);

  const routePath = useMemo(() => {
    const withGeometry = trips.find(
      (t) => Array.isArray(t.route?.geometry) && t.route.geometry.length > 1,
    );
    const geometry = withGeometry?.route?.geometry;
    return Array.isArray(geometry)
      ? geometry.map((p: { lat: number; lng: number }) => ({ lat: p.lat, lng: p.lng }))
      : undefined;
  }, [trips]);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-3xl">Live tracking</h2>
        <p className="mt-2 text-[var(--color-muted)]">
          {isStudent
            ? 'Bus (B) + your live GPS (U) + registered stop (S). ETA is from the bus to your registered stop.'
            : 'Bus (B) + students sharing GPS (U). Zoom stays where you leave it.'}{' '}
          Socket: <strong>{socketState}</strong>
          {lastPush ? ` · last push ${lastPush}` : ''}. Stale after {staleThreshold}s.
        </p>
      </div>

      {emergencies
        .filter((e) => ['APPROVED', 'ACKNOWLEDGED', 'ACTIVE'].includes(e.state))
        .slice(0, 3)
        .map((e) => (
          <Notification
            key={e._id}
            tone="info"
            title={`Emergency ${e.code} · backup bus`}
            message={
              e.studentAlertMessage ||
              `Regular bus unavailable (${String(e.reason || '').replaceAll('_', ' ')}). Track the backup bus on this map.`
            }
          />
        ))}

      <LiveMap markers={mapMarkers} path={routePath} />

      {gpsHint ? <Notification tone="info" title="Student GPS" message={gpsHint} /> : null}
      {error ? <Notification tone="error" title="Error" message={error} /> : null}
      {loading ? <Spinner label="Loading live trips…" /> : null}
      {!loading && trips.length === 0 ? (
        <Notification
          tone="info"
          title="No active trips"
          message={
            isStudent
              ? 'No live bus on your registered route yet. Wait for your driver to start the trip, and keep this page open to share GPS.'
              : 'Ask the driver to open My trips → Start trip and allow GPS.'
          }
        />
      ) : null}

      <div className="grid gap-4 md:grid-cols-2">
        {trips.map((trip) => {
          const pickup = trip.pickupEta as EtaInfo | null | undefined;
          const dropoff = trip.dropoffEta as EtaInfo | null | undefined;
          const eta = (trip.eta as EtaInfo | null | undefined) || pickup || dropoff;
          return (
            <article key={trip.id} className="rounded-xl border bg-white p-5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xl">{trip.code}</h3>
                <StatusBadge label={trip.live ? 'LIVE' : 'STALE'} tone={trip.live ? 'success' : 'warning'} />
              </div>
              <p className="mt-2 text-sm text-[var(--color-muted)]">
                Bus {trip.bus?.registrationNumber || trip.bus?.code || '—'} · Route{' '}
                {trip.route?.code || trip.route?.name || '—'} · Passengers {trip.passengerCount}
              </p>
              {isStudent && myStop ? (
                <p className="mt-3 text-sm">
                  <span className="text-[var(--color-muted)]">Your registered stop (ETA target)</span>
                  <br />
                  <strong>{myStop.name}</strong>
                </p>
              ) : null}
              {pickup ? (
                <p className="mt-3 text-sm">
                  <span className="text-[var(--color-muted)]">
                    Live ETA — bus → {pickup.stopName || myStop?.name || 'registered stop'}
                  </span>
                  <br />
                  <strong>~{pickup.predictedRemainingMinutes} min</strong>
                  {pickup.predictedArrivalAt
                    ? ` · ~${new Date(pickup.predictedArrivalAt).toLocaleTimeString()}`
                    : ''}
                </p>
              ) : null}
              {dropoff ? (
                <p className="mt-3 text-sm">
                  <span className="text-[var(--color-muted)]">
                    Est. to route end ({dropoff.stopName})
                  </span>
                  <br />
                  <strong>~{dropoff.predictedRemainingMinutes} min</strong>
                  {dropoff.predictedArrivalAt
                    ? ` · ~${new Date(dropoff.predictedArrivalAt).toLocaleTimeString()}`
                    : ''}
                </p>
              ) : null}
              {!eta && !pickup && !dropoff ? (
                <p className="mt-3 text-sm text-[var(--color-muted)]">ETA unavailable yet (need driver GPS).</p>
              ) : null}
              {typeof trip.lastLocation?.latitude === 'number' &&
              typeof trip.lastLocation?.longitude === 'number' ? (
                <p className="mt-3 text-sm text-[var(--color-muted)]">
                  Driver GPS {trip.lastLocation.latitude.toFixed(5)},{' '}
                  {trip.lastLocation.longitude.toFixed(5)}
                  <br />
                  Updated{' '}
                  {trip.lastLocation.receivedAt
                    ? new Date(trip.lastLocation.receivedAt).toLocaleString()
                    : '—'}
                </p>
              ) : (
                <p className="mt-3 text-sm text-[var(--color-muted)]">No driver GPS fix yet.</p>
              )}
            </article>
          );
        })}
      </div>

      {!isStudent && students.length > 0 ? (
        <div className="rounded-xl border bg-white p-5">
          <h3 className="text-xl">Students sharing live GPS</h3>
          <ul className="mt-3 space-y-2 text-sm">
            {students.map((s) => (
              <li key={s.id} className="rounded-md border bg-slate-50 px-3 py-2">
                <strong>{s.name}</strong>
                {s.stopName ? ` · stop ${s.stopName}` : ''}
                <span className="mt-1 block text-xs text-[var(--color-muted)]">
                  {s.lat.toFixed(5)}, {s.lng.toFixed(5)}
                  {s.stale ? ' · STALE' : ' · LIVE'}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
