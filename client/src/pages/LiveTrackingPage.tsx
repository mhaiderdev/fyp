import { useEffect, useMemo, useState } from 'react';
import { io } from 'socket.io-client';
import { LiveMap } from '../components/maps/LiveMap';
import { Notification } from '../components/ui/Notification';
import { Spinner } from '../components/ui/Spinner';
import { StatusBadge } from '../components/ui/StatusBadge';
import { ApiError } from '../services/apiClient';
import { transportApi } from '../services/transportApi';

export function LiveTrackingPage() {
  const [trips, setTrips] = useState<any[]>([]);
  const [staleThreshold, setStaleThreshold] = useState(90);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [socketState, setSocketState] = useState('connecting');
  const [lastPush, setLastPush] = useState<string | null>(null);

  async function load() {
    try {
      const data = await transportApi.live();
      setTrips(data.trips);
      setStaleThreshold(data.staleThresholdSeconds);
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

  const mapMarkers = useMemo(
    () =>
      trips
        .filter(
          (t) =>
            typeof t.lastLocation?.latitude === 'number' &&
            typeof t.lastLocation?.longitude === 'number',
        )
        .map((t) => ({
          id: t.id,
          lat: t.lastLocation.latitude as number,
          lng: t.lastLocation.longitude as number,
          label: t.code,
          stale: Boolean(t.stale),
        })),
    [trips],
  );

  const routePath = useMemo(() => {
    const withGeometry = trips.find((t) => Array.isArray(t.route?.geometry) && t.route.geometry.length > 1);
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
          Watch active buses move in real time. Socket: <strong>{socketState}</strong>
          {lastPush ? ` · last push ${lastPush}` : ''}. Stale after {staleThreshold}s with no updates.
        </p>
      </div>

      <LiveMap markers={mapMarkers} path={routePath} />

      {error ? <Notification tone="error" title="Error" message={error} /> : null}
      {loading ? <Spinner label="Loading live trips…" /> : null}
      {!loading && trips.length === 0 ? (
        <Notification
          tone="info"
          title="No active trips"
          message="Ask the driver to open My trips → Start trip and allow GPS."
        />
      ) : null}

      <div className="grid gap-4 md:grid-cols-2">
        {trips.map((trip) => (
          <article key={trip.id} className="rounded-xl border bg-white p-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xl">{trip.code}</h3>
              <StatusBadge
                label={trip.live ? 'LIVE' : 'STALE'}
                tone={trip.live ? 'success' : 'warning'}
              />
            </div>
            <p className="mt-2 text-sm text-[var(--color-muted)]">
              Bus {trip.bus?.code || '—'} · Route {trip.route?.code || trip.route?.name || '—'} ·
              Passengers {trip.passengerCount}
            </p>
            <p className="mt-3 text-sm">
              <span className="text-[var(--color-muted)]">Scheduled</span>
              <br />
              Depart{' '}
              {trip.scheduledDepartureAt
                ? new Date(trip.scheduledDepartureAt).toLocaleString()
                : '—'}
              <br />
              Arrive{' '}
              {trip.scheduledArrivalAt
                ? new Date(trip.scheduledArrivalAt).toLocaleString()
                : '—'}
            </p>
            {trip.eta ? (
              <p className="mt-3 text-sm">
                <span className="text-[var(--color-muted)]">
                  Live ETA to {trip.eta.stopName}
                </span>
                <br />
                <strong>~{trip.eta.predictedRemainingMinutes} min</strong>
                {trip.eta.predictedArrivalAt
                  ? ` · ~${new Date(trip.eta.predictedArrivalAt).toLocaleTimeString()}`
                  : ''}
                <span className="text-[var(--color-muted)]"> · {trip.eta.source}</span>
              </p>
            ) : (
              <p className="mt-3 text-sm text-[var(--color-muted)]">ETA unavailable yet.</p>
            )}
            {typeof trip.lastLocation?.latitude === 'number' &&
            typeof trip.lastLocation?.longitude === 'number' ? (
              <p className="mt-3 text-sm text-[var(--color-muted)]">
                GPS {trip.lastLocation.latitude.toFixed(5)},{' '}
                {trip.lastLocation.longitude.toFixed(5)}
                <br />
                Updated{' '}
                {trip.lastLocation.receivedAt
                  ? new Date(trip.lastLocation.receivedAt).toLocaleString()
                  : '—'}
              </p>
            ) : (
              <p className="mt-3 text-sm text-[var(--color-muted)]">No GPS fix yet.</p>
            )}
          </article>
        ))}
      </div>
    </div>
  );
}
