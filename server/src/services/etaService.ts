import type { EnvConfig } from '../config/env.js';
import { Route } from '../models/Route.js';
import { Stop } from '../models/Stop.js';
import { Trip } from '../models/Trip.js';
import { AppError } from '../utils/errors.js';
import { remainingDistanceAlongRoute } from '../utils/geo.js';

export function createEtaService(env: EnvConfig) {
  async function predictForTripStop(tripId: string, stopId: string) {
    const trip = await Trip.findById(tripId);
    if (!trip) throw new AppError('Trip not found', 404, 'NOT_FOUND');
    const stop = await Stop.findById(stopId);
    if (!stop || String(stop.routeId) !== String(trip.routeId)) {
      throw new AppError('Stop not found on this trip route', 400, 'INVALID_STOP');
    }
    const route = await Route.findById(trip.routeId);
    if (!route) throw new AppError('Route not found', 404, 'NOT_FOUND');

    const referenceTime = new Date();
    const current = trip.lastLocation
      ? { lat: trip.lastLocation.latitude, lng: trip.lastLocation.longitude }
      : route.geometry[0]
        ? { lat: route.geometry[0].lat, lng: route.geometry[0].lng }
        : { lat: stop.latitude, lng: stop.longitude };

    const remainingDistanceM = remainingDistanceAlongRoute(current, route.geometry.map((p) => ({ lat: p.lat, lng: p.lng })), {
      lat: stop.latitude,
      lng: stop.longitude,
    });

    const recentSpeed = trip.lastLocation?.speed && trip.lastLocation.speed > 0.5
      ? trip.lastLocation.speed
      : null;

    const features = {
      remaining_distance_m: remainingDistanceM,
      recent_speed_mps: recentSpeed,
      route_id: String(route._id),
      hour_of_day: referenceTime.getUTCHours(),
      day_of_week: referenceTime.getUTCDay(),
      historical_segment_avg_s: null as number | null,
    };

    try {
      const response = await fetch(`${env.ML_SERVICE_URL}/predict-eta`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...features,
          reference_time: referenceTime.toISOString(),
          target_stop_id: String(stop._id),
        }),
        signal: AbortSignal.timeout(4000),
      });

      if (response.ok) {
        const data = (await response.json()) as Record<string, unknown>;
        return {
          tripId: String(trip._id),
          stopId: String(stop._id),
          ...data,
          source: 'model',
        };
      }
    } catch {
      // fall through to fallback
    }

    // Documented fallback: remaining distance / assumed urban speed 8 m/s (~29 km/h)
    if (!Number.isFinite(remainingDistanceM)) {
      throw new AppError('ETA unavailable: insufficient location/route data', 503, 'ETA_UNAVAILABLE');
    }
    const assumedSpeed = 8;
    const remainingSeconds = Math.max(60, Math.round(remainingDistanceM / assumedSpeed));
    return {
      tripId: String(trip._id),
      stopId: String(stop._id),
      target_stop_id: String(stop._id),
      predicted_remaining_seconds: remainingSeconds,
      predicted_arrival_at: new Date(referenceTime.getTime() + remainingSeconds * 1000).toISOString(),
      model_id: 'fallback-distance-speed',
      generated_at: new Date().toISOString(),
      status: 'fallback',
      warning: 'ML service unavailable or not ready; using distance/speed fallback.',
      source: 'fallback',
    };
  }

  return { predictForTripStop };
}
