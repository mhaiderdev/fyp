import { DeviationIncident } from '../models/DeviationIncident.js';
import { Trip } from '../models/Trip.js';
import { getSystemSettings } from './settingsService.js';
import { isLocationStale } from './trackingService.js';

export type AnalyticsFilters = {
  from?: Date;
  to?: Date;
  routeId?: string;
  busId?: string;
  driverUserId?: string;
  state?: string;
};

function match(filters: AnalyticsFilters) {
  const query: Record<string, unknown> = {};
  if (filters.routeId) query.routeId = filters.routeId;
  if (filters.busId) query.busId = filters.busId;
  if (filters.driverUserId) query.driverUserId = filters.driverUserId;
  if (filters.state) query.state = filters.state;
  if (filters.from || filters.to) {
    query.scheduledDepartureAt = {};
    if (filters.from) (query.scheduledDepartureAt as Record<string, Date>).$gte = filters.from;
    if (filters.to) (query.scheduledDepartureAt as Record<string, Date>).$lte = filters.to;
  }
  return query;
}

export async function getAnalyticsDashboard(filters: AnalyticsFilters) {
  const settings = await getSystemSettings();
  const query = match(filters);
  const trips = await Trip.find(query).lean();

  const scheduled = trips.filter((t) => t.state === 'SCHEDULED').length;
  const inProgress = trips.filter((t) => t.state === 'IN_PROGRESS').length;
  const completed = trips.filter((t) => t.state === 'COMPLETED');
  const cancelled = trips.filter((t) => t.state === 'CANCELLED').length;

  const delaySamples = completed
    .filter((t) => t.actualArrivalAt && t.scheduledArrivalAt)
    .map((t) => {
      const delayMs =
        new Date(t.actualArrivalAt!).getTime() - new Date(t.scheduledArrivalAt).getTime();
      return delayMs / 60_000;
    });

  const avgDelay =
    delaySamples.length === 0
      ? null
      : delaySamples.reduce((a, b) => a + b, 0) / delaySamples.length;

  const sorted = [...delaySamples].sort((a, b) => a - b);
  const medianDelay =
    sorted.length === 0
      ? null
      : sorted.length % 2 === 1
        ? sorted[(sorted.length - 1) / 2]
        : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2;

  const onTime = delaySamples.filter((d) => Math.abs(d) <= settings.onTimeToleranceMinutes).length;
  const early = delaySamples.filter((d) => d < -settings.onTimeToleranceMinutes).length;
  const late = delaySamples.filter((d) => d > settings.onTimeToleranceMinutes).length;
  const onTimePct =
    delaySamples.length === 0 ? null : Math.round((onTime / delaySamples.length) * 1000) / 10;

  const incidentQuery: Record<string, unknown> = {};
  if (filters.from || filters.to) {
    incidentQuery.detectedAt = {};
    if (filters.from) (incidentQuery.detectedAt as Record<string, Date>).$gte = filters.from;
    if (filters.to) (incidentQuery.detectedAt as Record<string, Date>).$lte = filters.to;
  }
  if (filters.routeId) incidentQuery.routeId = filters.routeId;
  if (filters.busId) incidentQuery.busId = filters.busId;
  const incidents = await DeviationIncident.countDocuments(incidentQuery);

  const activeTrips = await Trip.find({ state: 'IN_PROGRESS' });
  const staleBuses = activeTrips.filter((t) =>
    isLocationStale(t.lastLocation?.receivedAt, settings.staleLocationSeconds),
  ).length;

  const byRoute = new Map<
    string,
    { routeId: string; trips: number; completed: number; avgDelay: number | null; delays: number[] }
  >();
  for (const trip of trips) {
    const key = String(trip.routeId);
    const entry = byRoute.get(key) || {
      routeId: key,
      trips: 0,
      completed: 0,
      avgDelay: null,
      delays: [] as number[],
    };
    entry.trips += 1;
    if (trip.state === 'COMPLETED' && trip.actualArrivalAt) {
      entry.completed += 1;
      entry.delays.push(
        (new Date(trip.actualArrivalAt).getTime() - new Date(trip.scheduledArrivalAt).getTime()) /
          60_000,
      );
    }
    byRoute.set(key, entry);
  }

  const routePerformance = [...byRoute.values()].map((r) => ({
    routeId: r.routeId,
    tripVolume: r.trips,
    completed: r.completed,
    averageDelayMinutes:
      r.delays.length === 0 ? null : r.delays.reduce((a, b) => a + b, 0) / r.delays.length,
    insufficientData: r.delays.length < 3,
  }));

  return {
    definitions: {
      averageDelay:
        'Mean of (actualArrivalAt - scheduledArrivalAt) in minutes for COMPLETED trips with both timestamps. Cancelled/incomplete trips excluded.',
      onTimePercentage: `Share of completed arrival observations within ±${settings.onTimeToleranceMinutes} minutes of schedule.`,
      staleGps: `IN_PROGRESS trips with no accepted location within ${settings.staleLocationSeconds} seconds.`,
    },
    kpis: {
      scheduled,
      completed: completed.length,
      cancelled,
      inProgress,
      averageDelayMinutes: avgDelay === null ? null : Math.round(avgDelay * 10) / 10,
      medianDelayMinutes: medianDelay === null ? null : Math.round(medianDelay * 10) / 10,
      onTimePercentage: onTimePct,
      earlyCount: early,
      onTimeCount: onTime,
      lateCount: late,
      deviationIncidents: incidents,
      staleGpsBuses: staleBuses,
      etaModelMaeMinutes: null as number | null,
    },
    routePerformance,
    trips: trips.map((t) => ({
      id: String(t._id),
      code: t.code,
      state: t.state,
      routeId: String(t.routeId),
      busId: String(t.busId),
      scheduledDepartureAt: t.scheduledDepartureAt,
      scheduledArrivalAt: t.scheduledArrivalAt,
      actualArrivalAt: t.actualArrivalAt ?? null,
      delayMinutes:
        t.actualArrivalAt && t.scheduledArrivalAt
          ? Math.round(
              ((new Date(t.actualArrivalAt).getTime() -
                new Date(t.scheduledArrivalAt).getTime()) /
                60_000) *
                10,
            ) / 10
          : null,
    })),
  };
}
