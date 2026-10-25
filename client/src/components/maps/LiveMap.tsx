import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

export type MapMarker = {
  id: string;
  lat: number;
  lng: number;
  label: string;
  stale?: boolean;
};

const busIcon = (stale?: boolean) =>
  L.divIcon({
    className: '',
    html: `<div style="
      width:28px;height:28px;border-radius:999px;
      background:${stale ? '#b45309' : '#1f4e79'};
      border:3px solid white;box-shadow:0 2px 8px rgba(0,0,0,.35);
      display:flex;align-items:center;justify-content:center;
      color:white;font:700 11px/1 sans-serif;">B</div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  });

export function LiveMap({
  markers,
  path,
}: {
  markers: MapMarker[];
  path?: Array<{ lat: number; lng: number }>;
  apiKey?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersRef = useRef<Map<string, L.Marker>>(new Map());
  const routeRef = useRef<L.Polyline | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const center =
      markers[0]
        ? ([markers[0].lat, markers[0].lng] as L.LatLngExpression)
        : path?.[0]
          ? ([path[0].lat, path[0].lng] as L.LatLngExpression)
          : ([31.466352, 74.443526] as L.LatLngExpression);

    const map = L.map(containerRef.current, {
      center,
      zoom: 13,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      markersRef.current.clear();
      routeRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (routeRef.current) {
      map.removeLayer(routeRef.current);
      routeRef.current = null;
    }

    if (path && path.length > 1) {
      routeRef.current = L.polyline(
        path.map((p) => [p.lat, p.lng] as L.LatLngExpression),
        { color: '#1f4e79', weight: 5, opacity: 0.85 },
      ).addTo(map);
    }
  }, [path]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const seen = new Set<string>();

    for (const m of markers) {
      seen.add(m.id);
      const existing = markersRef.current.get(m.id);
      if (existing) {
        existing.setLatLng([m.lat, m.lng]);
        existing.setIcon(busIcon(m.stale));
        existing.setPopupContent(
          `<strong>${m.label}</strong><br/>${m.stale ? 'STALE' : 'LIVE'}<br/>${m.lat.toFixed(5)}, ${m.lng.toFixed(5)}`,
        );
      } else {
        const marker = L.marker([m.lat, m.lng], { icon: busIcon(m.stale) })
          .addTo(map)
          .bindPopup(
            `<strong>${m.label}</strong><br/>${m.stale ? 'STALE' : 'LIVE'}<br/>${m.lat.toFixed(5)}, ${m.lng.toFixed(5)}`,
          );
        markersRef.current.set(m.id, marker);
      }
    }

    for (const [id, marker] of markersRef.current.entries()) {
      if (!seen.has(id)) {
        map.removeLayer(marker);
        markersRef.current.delete(id);
      }
    }

    if (markers.length === 1) {
      map.panTo([markers[0].lat, markers[0].lng], { animate: true });
    } else if (markers.length > 1) {
      const bounds = L.latLngBounds(markers.map((m) => [m.lat, m.lng] as L.LatLngTuple));
      if (path && path.length > 1) {
        path.forEach((p) => bounds.extend([p.lat, p.lng]));
      }
      map.fitBounds(bounds.pad(0.2));
    } else if (path && path.length > 1) {
      map.fitBounds(
        L.latLngBounds(path.map((p) => [p.lat, p.lng] as L.LatLngTuple)).pad(0.2),
      );
    }
  }, [markers, path]);

  return (
    <div className="overflow-hidden rounded-xl border border-[var(--color-border)] bg-white shadow-sm">
      <div ref={containerRef} className="h-[420px] w-full" />
      <p className="border-t border-[var(--color-border)] px-3 py-2 text-xs text-[var(--color-muted)]">
        Live map (OpenStreetMap). Bus marker moves as the driver sends GPS updates.
      </p>
    </div>
  );
}
