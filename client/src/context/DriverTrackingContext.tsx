import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { ApiError } from '../services/apiClient';
import { transportApi } from '../services/transportApi';

type TrackingStatus = 'idle' | 'requesting' | 'tracking' | 'simulating' | 'denied' | 'unsupported';

type DriverTrackingContextValue = {
  activeTripId: string | null;
  status: TrackingStatus;
  lastSent: string | null;
  error: string | null;
  simulating: boolean;
  startRealGps: (tripId: string) => void;
  startSimulationFromCurrentLocation: (tripId: string) => Promise<void>;
  stopTracking: () => void;
  clearError: () => void;
};

const DriverTrackingContext = createContext<DriverTrackingContextValue | null>(null);

function getCurrentPosition(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Geolocation is not supported on this device'));
      return;
    }
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true,
      timeout: 15000,
      maximumAge: 5000,
    });
  });
}

export function DriverTrackingProvider({ children }: { children: ReactNode }) {
  const [activeTripId, setActiveTripId] = useState<string | null>(null);
  const [status, setStatus] = useState<TrackingStatus>('idle');
  const [lastSent, setLastSent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [simulating, setSimulating] = useState(false);
  const watchRef = useRef<number | null>(null);
  const simRef = useRef<number | null>(null);

  const clearTimers = useCallback(() => {
    if (watchRef.current != null) {
      navigator.geolocation.clearWatch(watchRef.current);
      watchRef.current = null;
    }
    if (simRef.current != null) {
      window.clearInterval(simRef.current);
      simRef.current = null;
    }
  }, []);

  const postPoint = useCallback(async (tripId: string, latitude: number, longitude: number, extras?: {
    accuracy?: number;
    speed?: number;
    heading?: number;
  }) => {
    await transportApi.postLocation({
      tripId,
      latitude,
      longitude,
      accuracy: extras?.accuracy,
      speed: extras?.speed,
      heading: extras?.heading,
      capturedAt: new Date().toISOString(),
    });
    setLastSent(new Date().toLocaleTimeString());
  }, []);

  const stopTracking = useCallback(() => {
    clearTimers();
    setSimulating(false);
    setActiveTripId(null);
    setStatus('idle');
  }, [clearTimers]);

  const startRealGps = useCallback(
    (tripId: string) => {
      clearTimers();
      setActiveTripId(tripId);
      setSimulating(false);
      setError(null);

      if (!navigator.geolocation) {
        setStatus('unsupported');
        setError('Geolocation is not supported. Use HTTPS or allow location on this device.');
        return;
      }

      setStatus('requesting');
      watchRef.current = navigator.geolocation.watchPosition(
        (pos) => {
          setStatus('tracking');
          void postPoint(tripId, pos.coords.latitude, pos.coords.longitude, {
            accuracy: pos.coords.accuracy,
            speed: pos.coords.speed ?? undefined,
            heading: pos.coords.heading ?? undefined,
          }).catch((err) => {
            const msg = err instanceof ApiError ? err.message : 'Location upload failed';
            const code = err instanceof ApiError ? err.code : undefined;
            setError(msg);
            if (code === 'TRIP_EXPIRED' || code === 'TRIP_NOT_ACTIVE') {
              clearTimers();
              setSimulating(false);
              setActiveTripId(null);
              setStatus('idle');
            }
          });
        },
        (err) => {
          setStatus('denied');
          setError(
            `${err.message || 'Location permission denied'}. Allow location, or use Simulate from current location.`,
          );
        },
        { enableHighAccuracy: true, maximumAge: 3000, timeout: 20000 },
      );
    },
    [clearTimers, postPoint],
  );

  const startSimulationFromCurrentLocation = useCallback(
    async (tripId: string) => {
      clearTimers();
      setActiveTripId(tripId);
      setError(null);
      setSimulating(true);
      setStatus('simulating');

      let origin = { lat: 31.5204, lng: 74.3587 };
      try {
        const pos = await getCurrentPosition();
        origin = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      } catch {
        setError('Could not read current GPS. Simulation will move near your last known area.');
      }

      // Small walk around the driver's real current position so Live map follows them.
      const path = Array.from({ length: 40 }, (_, i) => {
        const angle = (i / 40) * Math.PI * 2;
        return {
          lat: origin.lat + Math.cos(angle) * 0.0012,
          lng: origin.lng + Math.sin(angle) * 0.0012,
        };
      });

      let index = 0;
      await postPoint(tripId, origin.lat, origin.lng, { accuracy: 10, speed: 5 }).catch(() => undefined);
      simRef.current = window.setInterval(() => {
        const point = path[index % path.length];
        index += 1;
        void postPoint(tripId, point.lat, point.lng, { accuracy: 12, speed: 6 }).catch((err) => {
          const msg = err instanceof ApiError ? err.message : 'Simulation upload failed';
          const code = err instanceof ApiError ? err.code : undefined;
          setError(msg);
          if (code === 'TRIP_EXPIRED' || code === 'TRIP_NOT_ACTIVE') {
            clearTimers();
            setSimulating(false);
            setActiveTripId(null);
            setStatus('idle');
          }
        });
      }, 5000);
    },
    [clearTimers, postPoint],
  );

  const value = useMemo(
    () => ({
      activeTripId,
      status,
      lastSent,
      error,
      simulating,
      startRealGps,
      startSimulationFromCurrentLocation,
      stopTracking,
      clearError: () => setError(null),
    }),
    [
      activeTripId,
      status,
      lastSent,
      error,
      simulating,
      startRealGps,
      startSimulationFromCurrentLocation,
      stopTracking,
    ],
  );

  return <DriverTrackingContext.Provider value={value}>{children}</DriverTrackingContext.Provider>;
}

export function useDriverTracking() {
  const ctx = useContext(DriverTrackingContext);
  if (!ctx) throw new Error('useDriverTracking must be used within DriverTrackingProvider');
  return ctx;
}
