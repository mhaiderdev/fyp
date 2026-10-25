import { useEffect, useRef, useState } from 'react';
import { Button } from '../components/ui/Button';
import { Notification } from '../components/ui/Notification';
import { Spinner } from '../components/ui/Spinner';
import { StatusBadge } from '../components/ui/StatusBadge';
import { ApiError } from '../services/apiClient';
import { transportApi } from '../services/transportApi';

type LatLng = { lat: number; lng: number };

function interpolate(a: LatLng, b: LatLng, t: number): LatLng {
  return {
    lat: a.lat + (b.lat - a.lat) * t,
    lng: a.lng + (b.lng - a.lng) * t,
  };
}

/** Build denser points along route geometry for a smooth “moving bus” demo. */
function densifyPath(path: LatLng[], stepsPerSegment = 8): LatLng[] {
  if (path.length < 2) return path;
  const out: LatLng[] = [];
  for (let i = 0; i < path.length - 1; i += 1) {
    for (let s = 0; s < stepsPerSegment; s += 1) {
      out.push(interpolate(path[i], path[i + 1], s / stepsPerSegment));
    }
  }
  out.push(path[path.length - 1]);
  return out;
}

export function DriverTripPage() {
  const [trips, setTrips] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [gpsStatus, setGpsStatus] = useState('idle');
  const [lastSent, setLastSent] = useState<string | null>(null);
  const [simulating, setSimulating] = useState(false);
  const watchRef = useRef<number | null>(null);
  const simRef = useRef<number | null>(null);
  const activeTripId = trips.find((t) => t.state === 'IN_PROGRESS')?._id as string | undefined;

  async function load() {
    try {
      setTrips((await transportApi.trips()).trips);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load assigned trips');
    }
  }

  useEffect(() => {
    void load();
  }, []);

  useEffect(() => {
    if (!activeTripId || simulating) {
      if (watchRef.current != null) {
        navigator.geolocation.clearWatch(watchRef.current);
        watchRef.current = null;
      }
      if (!activeTripId) setGpsStatus('idle');
      return;
    }

    if (!navigator.geolocation) {
      setGpsStatus('unsupported');
      return;
    }

    setGpsStatus('requesting');
    watchRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        setGpsStatus('tracking');
        void transportApi
          .postLocation({
            tripId: activeTripId,
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracy: pos.coords.accuracy,
            speed: pos.coords.speed ?? undefined,
            heading: pos.coords.heading ?? undefined,
            capturedAt: new Date(pos.timestamp).toISOString(),
          })
          .then(() => setLastSent(new Date().toLocaleTimeString()))
          .catch((err) => setError(err instanceof ApiError ? err.message : 'Location upload failed'));
      },
      (err) => {
        setGpsStatus('denied');
        setError(
          `${err.message || 'Location permission denied'}. Phone GPS needs HTTPS (or localhost). Open the app via an HTTPS tunnel or deployed URL, then Allow location.`,
        );
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 },
    );

    return () => {
      if (watchRef.current != null) navigator.geolocation.clearWatch(watchRef.current);
    };
  }, [activeTripId, simulating]);

  useEffect(() => {
    return () => {
      if (simRef.current != null) window.clearInterval(simRef.current);
    };
  }, []);

  async function startSimulation(tripId: string) {
    try {
      setError(null);
      const detail = await transportApi.trip(tripId);
      const geometry: LatLng[] = (detail.trip.routeId?.geometry || []).map(
        (p: { lat: number; lng: number }) => ({ lat: p.lat, lng: p.lng }),
      );

      const fallback: LatLng[] = [
        { lat: 31.466352, lng: 74.443526 },
        { lat: 31.469434, lng: 74.447457 },
        { lat: 31.475728, lng: 74.445884 },
        { lat: 31.469877, lng: 74.437684 },
      ];

      const path = densifyPath(geometry.length >= 2 ? geometry : fallback, 10);
      let index = 0;
      setSimulating(true);
      setGpsStatus('simulating');

      if (simRef.current != null) window.clearInterval(simRef.current);

      // Backend throttles uploads (~5s). Send a bit slower than that for reliable LIVE updates.
      simRef.current = window.setInterval(() => {
        const point = path[index % path.length];
        index += 1;
        void transportApi
          .postLocation({
            tripId,
            latitude: point.lat,
            longitude: point.lng,
            accuracy: 12,
            speed: 8,
            capturedAt: new Date().toISOString(),
          })
          .then(() => setLastSent(new Date().toLocaleTimeString()))
          .catch((err) =>
            setError(err instanceof ApiError ? err.message : 'Simulation upload failed'),
          );
      }, 6000);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not start simulation');
      setSimulating(false);
    }
  }

  function stopSimulation() {
    if (simRef.current != null) {
      window.clearInterval(simRef.current);
      simRef.current = null;
    }
    setSimulating(false);
    setGpsStatus(activeTripId ? 'idle' : 'idle');
  }

  if (!trips) return <Spinner />;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-3xl">My assigned trips</h2>
        <p className="mt-2 text-[var(--color-muted)]">
          Start a trip, then use <strong>Simulate movement</strong> to move the bus on the Live map
          (best for PC testing). Real GPS also works if you allow location. Status: {gpsStatus}
          {lastSent ? ` · last sent ${lastSent}` : ''}
        </p>
      </div>

      <Notification
        tone="info"
        title="How to demo live tracking"
        message="1) Start trip here  2) Click Simulate movement  3) In another browser/incognito open Live map as student/manager and watch the bus marker move."
      />

      {error ? <Notification tone="error" title="Notice" message={error} /> : null}

      <div className="space-y-4">
        {trips.map((trip) => (
          <article key={trip._id} className="rounded-xl border bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-xl">{trip.code}</h3>
                <p className="text-sm text-[var(--color-muted)]">
                  {trip.routeId?.name || 'Route'} · Bus {trip.busId?.code || '—'}
                </p>
              </div>
              <StatusBadge label={trip.state} tone="info" />
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {trip.state === 'SCHEDULED' ? (
                <Button
                  onClick={() =>
                    void transportApi.startTrip(trip._id).then(load).catch((e) => setError(e.message))
                  }
                >
                  Start trip
                </Button>
              ) : null}

              {trip.state === 'IN_PROGRESS' && !simulating ? (
                <Button onClick={() => void startSimulation(trip._id)}>Simulate movement</Button>
              ) : null}

              {trip.state === 'IN_PROGRESS' && simulating ? (
                <Button variant="secondary" onClick={stopSimulation}>
                  Stop simulation
                </Button>
              ) : null}

              {trip.state === 'IN_PROGRESS' ? (
                <Button
                  variant="secondary"
                  onClick={() => {
                    stopSimulation();
                    void transportApi
                      .completeTrip(trip._id)
                      .then(load)
                      .catch((e) => setError(e.message));
                  }}
                >
                  Complete trip
                </Button>
              ) : null}

              {trip.state === 'IN_PROGRESS' ? (
                <Button
                  variant="ghost"
                  onClick={() =>
                    void transportApi
                      .checklist(trip._id, {
                        passengerCountReviewed: true,
                        safetyChecksCompleted: true,
                        departureAuthorized: true,
                      })
                      .then(load)
                      .catch((e) => setError(e.message))
                  }
                >
                  Confirm departure checklist
                </Button>
              ) : null}
            </div>
          </article>
        ))}
        {trips.length === 0 ? (
          <Notification tone="info" title="No assignments" message="You have no trips assigned yet." />
        ) : null}
      </div>
    </div>
  );
}
