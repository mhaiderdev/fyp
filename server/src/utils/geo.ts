export type LatLng = { lat: number; lng: number };

const EARTH_RADIUS_M = 6371000;

export function haversineMeters(a: LatLng, b: LatLng): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

function projectPointOntoSegment(p: LatLng, a: LatLng, b: LatLng): LatLng {
  const ax = a.lng;
  const ay = a.lat;
  const bx = b.lng;
  const by = b.lat;
  const px = p.lng;
  const py = p.lat;
  const dx = bx - ax;
  const dy = by - ay;
  if (dx === 0 && dy === 0) return a;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return { lat: ay + t * dy, lng: ax + t * dx };
}

/** Approximate point-to-polyline distance in meters (planar projection suitable for short urban routes). */
export function distanceToPolylineMeters(point: LatLng, polyline: LatLng[]): number {
  if (polyline.length === 0) return Number.POSITIVE_INFINITY;
  if (polyline.length === 1) return haversineMeters(point, polyline[0]);

  let min = Number.POSITIVE_INFINITY;
  for (let i = 0; i < polyline.length - 1; i += 1) {
    const projected = projectPointOntoSegment(point, polyline[i], polyline[i + 1]);
    min = Math.min(min, haversineMeters(point, projected));
  }
  return min;
}

export function polylineLengthMeters(polyline: LatLng[]): number {
  let total = 0;
  for (let i = 0; i < polyline.length - 1; i += 1) {
    total += haversineMeters(polyline[i], polyline[i + 1]);
  }
  return total;
}

export function remainingDistanceAlongRoute(
  current: LatLng,
  polyline: LatLng[],
  target: LatLng,
): number {
  if (polyline.length < 2) return haversineMeters(current, target);
  // Approximate: distance from nearest point on route to target along polyline + offset to polyline
  let nearestIdx = 0;
  let nearestDist = Number.POSITIVE_INFINITY;
  for (let i = 0; i < polyline.length; i += 1) {
    const d = haversineMeters(current, polyline[i]);
    if (d < nearestDist) {
      nearestDist = d;
      nearestIdx = i;
    }
  }

  let targetIdx = polyline.length - 1;
  let targetDist = Number.POSITIVE_INFINITY;
  for (let i = 0; i < polyline.length; i += 1) {
    const d = haversineMeters(target, polyline[i]);
    if (d < targetDist) {
      targetDist = d;
      targetIdx = i;
    }
  }

  if (targetIdx <= nearestIdx) return haversineMeters(current, target);

  let along = 0;
  for (let i = nearestIdx; i < targetIdx; i += 1) {
    along += haversineMeters(polyline[i], polyline[i + 1]);
  }
  return along + nearestDist;
}
