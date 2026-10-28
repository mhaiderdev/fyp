/**
 * Real-ish Lahore landmark coordinates for LGU bus stops.
 * Matched by normalized stop name; unknown names fall back to nearby landmarks / LGU.
 */

export type LatLng = { latitude: number; longitude: number };

/** Lahore Garrison University campus (DHA / Bedian side) — project default. */
export const LGU_CAMPUS: LatLng = { latitude: 31.466352, longitude: 74.443526 };

/** Known landmarks (approx OpenStreetMap / public listings). */
const LANDMARKS: Record<string, LatLng> = {
  lgu: LGU_CAMPUS,
  'lahore garrison university': LGU_CAMPUS,
  'lgu girls hostel askari-10': { latitude: 31.4825, longitude: 74.4012 },
  'kalma chowk': { latitude: 31.5047, longitude: 74.3315 },
  harbanspura: { latitude: 31.5545, longitude: 74.3908 },
  uet: { latitude: 31.5785, longitude: 74.3572 },
  'university of engineering': { latitude: 31.5785, longitude: 74.3572 },
  'firdous market': { latitude: 31.5102, longitude: 74.3451 },
  'cavalry ground': { latitude: 31.4998, longitude: 74.3612 },
  'railway station': { latitude: 31.5772, longitude: 74.3235 },
  'lahore railway station': { latitude: 31.5772, longitude: 74.3235 },
  'wahdat road': { latitude: 31.4921, longitude: 74.3128 },
  'muslim town': { latitude: 31.5125, longitude: 74.3215 },
  'bata shop muslim town': { latitude: 31.5128, longitude: 74.322 },
  'packages mall': { latitude: 31.4718, longitude: 74.3555 },
  'bhatta chowk': { latitude: 31.4955, longitude: 74.4025 },
  'bedian road': { latitude: 31.472, longitude: 74.418 },
  'airport road': { latitude: 31.521, longitude: 74.403 },
  'allama iqbal international': { latitude: 31.5216, longitude: 74.4036 },
  'jallo park': { latitude: 31.575, longitude: 74.445 },
  'shalamar': { latitude: 31.5885, longitude: 74.3805 },
  'shalamar chowk': { latitude: 31.5885, longitude: 74.3805 },
  mughalpura: { latitude: 31.563, longitude: 74.366 },
  cmh: { latitude: 31.5455, longitude: 74.3865 },
  'ra bazar': { latitude: 31.538, longitude: 74.368 },
  'r.a bazar': { latitude: 31.538, longitude: 74.368 },
  'r.a. bazar': { latitude: 31.538, longitude: 74.368 },
  'nishat colony': { latitude: 31.515, longitude: 74.372 },
  'tariq road': { latitude: 31.505, longitude: 74.35 },
  'askari-10': { latitude: 31.4825, longitude: 74.4012 },
  'askari 10': { latitude: 31.4825, longitude: 74.4012 },
  'askari-9': { latitude: 31.505, longitude: 74.385 },
  'askari 9': { latitude: 31.505, longitude: 74.385 },
  'askari-11': { latitude: 31.49, longitude: 74.41 },
  'askari 11': { latitude: 31.49, longitude: 74.41 },
  'askari-i': { latitude: 31.52, longitude: 74.375 },
  'askari-1': { latitude: 31.52, longitude: 74.375 },
  'askari-3': { latitude: 31.525, longitude: 74.38 },
  sadar: { latitude: 31.54, longitude: 74.375 },
  saddar: { latitude: 31.54, longitude: 74.375 },
  'garhi shahu': { latitude: 31.558, longitude: 74.345 },
  dharmpura: { latitude: 31.555, longitude: 74.355 },
  'fateh garh': { latitude: 31.545, longitude: 74.385 },
  'walton road': { latitude: 31.49, longitude: 74.355 },
  'walton road seven street': { latitude: 31.492, longitude: 74.356 },
  'defence mor': { latitude: 31.475, longitude: 74.41 },
  'dha': { latitude: 31.47, longitude: 74.41 },
  'h-market dha': { latitude: 31.475, longitude: 74.395 },
  'lalik jan chowk': { latitude: 31.47, longitude: 74.42 },
  'netsol signal': { latitude: 31.468, longitude: 74.43 },
  'ms garrison chowk': { latitude: 31.485, longitude: 74.42 },
  'ms garrison': { latitude: 31.485, longitude: 74.42 },
  'ms garrison roundabout': { latitude: 31.485, longitude: 74.42 },
  'ring road': { latitude: 31.48, longitude: 74.43 },
  '7up bridge': { latitude: 31.505, longitude: 74.35 },
  'pilot school': { latitude: 31.495, longitude: 74.318 },
  'naqsha stop': { latitude: 31.5, longitude: 74.32 },
  'shaheen chowk': { latitude: 31.475, longitude: 74.365 },
  'adil hospital main boulevard dha': { latitude: 31.472, longitude: 74.405 },
  'qurban school': { latitude: 31.488, longitude: 74.36 },
  'sharif market': { latitude: 31.495, longitude: 74.358 },
  'shah taj colony': { latitude: 31.49, longitude: 74.36 },
  'pakistan railway academy': { latitude: 31.48, longitude: 74.36 },
  'walton no. 27 stop': { latitude: 31.485, longitude: 74.355 },
  'begum pura': { latitude: 31.57, longitude: 74.36 },
  baghbanpura: { latitude: 31.58, longitude: 74.375 },
  'ali hospital': { latitude: 31.565, longitude: 74.37 },
  'dubai chowk sadar': { latitude: 31.545, longitude: 74.375 },
  'kachehri check post': { latitude: 31.55, longitude: 74.38 },
  'rahat bakery': { latitude: 31.5, longitude: 74.42 },
  'vip store': { latitude: 31.53, longitude: 74.38 },
  'vip signal saddar': { latitude: 31.535, longitude: 74.378 },
  'ranger hq': { latitude: 31.51, longitude: 74.39 },
  'joray pull': { latitude: 31.505, longitude: 74.395 },
  'jorey pul': { latitude: 31.505, longitude: 74.395 },
  'morgi khana': { latitude: 31.51, longitude: 74.388 },
  'murghi khana': { latitude: 31.51, longitude: 74.388 },
  'old officer colony': { latitude: 31.515, longitude: 74.385 },
  'paf officer colony': { latitude: 31.515, longitude: 74.385 },
  'chungi dogage': { latitude: 31.5, longitude: 74.405 },
  'guldasht town': { latitude: 31.495, longitude: 74.41 },
  'chungi mor': { latitude: 31.49, longitude: 74.415 },
  'paragon city': { latitude: 31.52, longitude: 74.43 },
  'green city': { latitude: 31.525, longitude: 74.435 },
  'bayo wala': { latitude: 31.5, longitude: 74.425 },
  'askari-i': { latitude: 31.52, longitude: 74.375 },
  'ghousia colony': { latitude: 31.53, longitude: 74.38 },
  'bahar shah road': { latitude: 31.55, longitude: 74.4 },
  'sutar mill': { latitude: 31.54, longitude: 74.405 },
  'jawad cheema chowk': { latitude: 31.5, longitude: 74.41 },
  'sector-f': { latitude: 31.48, longitude: 74.415 },
  'chitral line': { latitude: 31.53, longitude: 74.37 },
  'akram line': { latitude: 31.532, longitude: 74.372 },
  'girja chowk': { latitude: 31.535, longitude: 74.375 },
  'shami road': { latitude: 31.54, longitude: 74.37 },
  'fouji foundation': { latitude: 31.528, longitude: 74.385 },
  'ali view park via airport road': { latitude: 31.5, longitude: 74.41 },
  'ali view garden': { latitude: 31.485, longitude: 74.42 },
  'gohawa mor': { latitude: 31.475, longitude: 74.425 },
  'gulshan colony': { latitude: 31.49, longitude: 74.405 },
  'chaman milk shop': { latitude: 31.485, longitude: 74.41 },
  nadirabad: { latitude: 31.48, longitude: 74.415 },
  arifabad: { latitude: 31.488, longitude: 74.408 },
  'farooq abad': { latitude: 31.49, longitude: 74.405 },
  'butt sweet': { latitude: 31.478, longitude: 74.418 },
  'rizwan garden': { latitude: 31.56, longitude: 74.42 },
  'rehman garden': { latitude: 31.555, longitude: 74.41 },
  'dial house': { latitude: 31.55, longitude: 74.405 },
  'sahafi colony': { latitude: 31.548, longitude: 74.4 },
  'medical housing scheme': { latitude: 31.552, longitude: 74.395 },
  'hajveri housing scheme': { latitude: 31.553, longitude: 74.392 },
  'naya pull': { latitude: 31.54, longitude: 74.388 },
  tajbag: { latitude: 31.535, longitude: 74.39 },
  'sally town': { latitude: 31.53, longitude: 74.4 },
  'ashfaq chowk via zarar shaheed road': { latitude: 31.52, longitude: 74.41 },
  'cup store': { latitude: 31.575, longitude: 74.35 },
  'crown marriage hall': { latitude: 31.572, longitude: 74.365 },
  'angori cinema link roda': { latitude: 31.585, longitude: 74.378 },
  'popi charghaa': { latitude: 31.57, longitude: 74.372 },
  'adda majjan wala': { latitude: 31.56, longitude: 74.368 },
  'adda plot': { latitude: 31.48, longitude: 74.435 },
};

function normalize(name: string) {
  return String(name || '')
    .toLowerCase()
    .replace(/[./]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function resolveStopCoordinates(
  stopName: string,
  fallback?: { routeNumber?: number; sequence?: number; total?: number },
): LatLng {
  const key = normalize(stopName);
  if (LANDMARKS[key]) return { ...LANDMARKS[key] };

  // Partial / contains match (e.g. "Kalma Chowk Flyover")
  for (const [k, coords] of Object.entries(LANDMARKS)) {
    if (key.includes(k) || k.includes(key)) return { ...coords };
  }

  // Token match on important landmarks
  const tokens = ['kalma', 'harbans', 'uet', 'firdous', 'cavalry', 'packages', 'lgu', 'railway', 'airport'];
  for (const t of tokens) {
    if (key.includes(t)) {
      const hit = Object.entries(LANDMARKS).find(([k]) => k.includes(t));
      if (hit) return { ...hit[1] };
    }
  }

  // Last resort: interpolate toward LGU so route geometry still spreads on map.
  const routeNumber = fallback?.routeNumber || 1;
  const sequence = fallback?.sequence ?? 0;
  const total = Math.max(fallback?.total || 2, 2);
  const t = sequence / (total - 1);
  const baseLat = LGU_CAMPUS.latitude + (routeNumber - 1) * 0.0012;
  const baseLng = LGU_CAMPUS.longitude - (routeNumber - 1) * 0.0008;
  return {
    latitude: Number((baseLat + t * 0.035).toFixed(6)),
    longitude: Number((baseLng - t * 0.06).toFixed(6)),
  };
}
