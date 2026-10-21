import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '../components/ui/Button';
import { DataTable } from '../components/ui/DataTable';
import { Notification } from '../components/ui/Notification';
import { Spinner } from '../components/ui/Spinner';
import { StatusBadge } from '../components/ui/StatusBadge';
import { ApiError } from '../services/apiClient';
import { transportApi } from '../services/transportApi';

export function RoutesPage() {
  const [routes, setRoutes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    code: '',
    name: '',
    description: '',
    geometryText: '31.5204,74.3587\n31.5250,74.3500\n31.5300,74.3400',
    stopsText: 'LGU Gate,31.5204,74.3587,0\nDHA Stop,31.5250,74.3500,1\nMall Road,31.5300,74.3400,2',
  });

  async function load() {
    setLoading(true);
    try {
      setRoutes((await transportApi.routes()).routes);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load routes');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    try {
      const geometry = form.geometryText
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
        .map((l) => {
          const [lat, lng] = l.split(',').map(Number);
          return { lat, lng };
        });
      const stops = form.stopsText
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
        .map((l) => {
          const [name, lat, lng, sequence] = l.split(',');
          return {
            name: name.trim(),
            latitude: Number(lat),
            longitude: Number(lng),
            sequence: Number(sequence),
          };
        });
      await transportApi.createRoute({
        code: form.code,
        name: form.name,
        description: form.description,
        geometry,
        stops,
      });
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Create failed');
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-3xl">Routes</h2>
        <p className="mt-2 text-[var(--color-muted)]">
          Define route geometry (lat,lng per line) and ordered stops (name,lat,lng,sequence).
        </p>
      </div>
      {error ? <Notification tone="error" title="Error" message={error} /> : null}
      <form onSubmit={onCreate} className="grid gap-3 rounded-xl border bg-white p-5 md:grid-cols-2">
        <input className="rounded-md border px-3 py-2" placeholder="Code" required value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} />
        <input className="rounded-md border px-3 py-2" placeholder="Name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <input className="md:col-span-2 rounded-md border px-3 py-2" placeholder="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        <textarea className="min-h-28 rounded-md border px-3 py-2 font-mono text-xs" value={form.geometryText} onChange={(e) => setForm({ ...form, geometryText: e.target.value })} />
        <textarea className="min-h-28 rounded-md border px-3 py-2 font-mono text-xs" value={form.stopsText} onChange={(e) => setForm({ ...form, stopsText: e.target.value })} />
        <Button type="submit">Create route</Button>
      </form>
      {loading ? <Spinner /> : (
        <DataTable
          rows={routes}
          getRowId={(r) => r._id}
          columns={[
            { key: 'code', header: 'Code', render: (r) => r.code },
            { key: 'name', header: 'Name', render: (r) => r.name },
            { key: 'points', header: 'Geometry pts', render: (r) => r.geometry?.length ?? 0 },
            { key: 'active', header: 'Status', render: (r) => <StatusBadge label={r.active ? 'ACTIVE' : 'INACTIVE'} tone={r.active ? 'success' : 'warning'} /> },
          ]}
        />
      )}
    </div>
  );
}
