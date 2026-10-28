import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

export type MapMarker = {
  id: string;
  lat: number;
  lng: number;
  label: string;
  stale?: boolean;
  kind?: 'bus' | 'stop' | 'student' | 'pin';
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

const stopIcon = () =>
  L.divIcon({
    className: '',
    html: `<div style="
      width:26px;height:26px;border-radius:8px;
      background:#0b5d3b;
      border:3px solid white;box-shadow:0 2px 8px rgba(0,0,0,.35);
      display:flex;align-items:center;justify-content:center;
      color:white;font:700 10px/1 sans-serif;">S</div>`,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
  });

const studentIcon = (stale?: boolean) =>
  L.divIcon({
    className: '',
    html: `<div style="
      width:26px;height:26px;border-radius:999px;
      background:${stale ? '#b45309' : '#c2410c'};
      border:3px solid white;box-shadow:0 2px 8px rgba(0,0,0,.35);
      display:flex;align-items:center;justify-content:center;
      color:white;font:700 10px/1 sans-serif;">U</div>`,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
  });

function iconFor(m: MapMarker) {
  if (m.kind === 'student') return studentIcon(m.stale);
  if (m.kind === 'stop' || m.kind === 'pin') return stopIcon();
  return busIcon(m.stale);
}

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
  const stopLayerRef = useRef<L.LayerGroup | null>(null);
  /** After user pans/zooms, never auto fitBounds again — only move markers. */
  const userMovedRef = useRef(false);
  const didInitialFitRef = useRef(false);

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

    const markUserMoved = () => {
      userMovedRef.current = true;
    };
    map.on('zoomstart', markUserMoved);
    map.on('dragstart', markUserMoved);

    mapRef.current = map;

    return () => {
      map.off('zoomstart', markUserMoved);
      map.off('dragstart', markUserMoved);
      map.remove();
      mapRef.current = null;
      markersRef.current.clear();
      routeRef.current = null;
      didInitialFitRef.current = false;
      userMovedRef.current = false;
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

    if (stopLayerRef.current) {
      map.removeLayer(stopLayerRef.current);
      stopLayerRef.current = null;
    }
    if (path && path.length) {
      const group = L.layerGroup();
      path.forEach((p, i) => {
        const isLast = i === path.length - 1;
        L.circleMarker([p.lat, p.lng], {
          radius: 6,
          color: '#fff',
          weight: 2,
          fillColor: isLast ? '#0b5d3b' : '#94a3b8',
          fillOpacity: 0.9,
        })
          .bindTooltip(`Stop ${i + 1}`, { direction: 'top', offset: [0, -8] })
          .addTo(group);
      });
      group.addTo(map);
      stopLayerRef.current = group;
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
        existing.setIcon(iconFor(m));
        const status =
          m.kind === 'stop' ? 'Registered stop' : m.kind === 'student' ? (m.stale ? 'Student STALE' : 'Student LIVE') : m.stale ? 'STALE' : 'LIVE';
        existing.setPopupContent(
          `<strong>${m.label}</strong><br/>${status}<br/>${m.lat.toFixed(5)}, ${m.lng.toFixed(5)}`,
        );
      } else {
        const status =
          m.kind === 'stop' ? 'Registered stop' : m.kind === 'student' ? (m.stale ? 'Student STALE' : 'Student LIVE') : m.stale ? 'STALE' : 'LIVE';
        const marker = L.marker([m.lat, m.lng], { icon: iconFor(m) })
          .addTo(map)
          .bindPopup(
            `<strong>${m.label}</strong><br/>${status}<br/>${m.lat.toFixed(5)}, ${m.lng.toFixed(5)}`,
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

    // Fit once on first useful data. Never re-fit after the user zooms/pans —
    // live GPS updates must only move the bus marker.
    if (!userMovedRef.current && !didInitialFitRef.current) {
      const bounds = L.latLngBounds([]);
      markers.forEach((m) => bounds.extend([m.lat, m.lng]));
      if (path && path.length > 1) {
        path.forEach((p) => bounds.extend([p.lat, p.lng]));
      }
      if (bounds.isValid()) {
        map.fitBounds(bounds.pad(0.35));
        didInitialFitRef.current = true;
      }
    }
  }, [markers, path]);

  return (
    <div className="overflow-hidden rounded-xl border border-[var(--color-border)] bg-white shadow-sm">
      <div ref={containerRef} className="h-[420px] w-full" />
      <p className="border-t border-[var(--color-border)] px-3 py-2 text-xs text-[var(--color-muted)]">
        Live map (OpenStreetMap). Zoom stays where you leave it — bus marker still updates as the driver moves.
      </p>
    </div>
  );
}
