import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '../components/ui/Button';
import { DataTable } from '../components/ui/DataTable';
import { Notification } from '../components/ui/Notification';
import { Spinner } from '../components/ui/Spinner';
import { StatusBadge } from '../components/ui/StatusBadge';
import { ApiError } from '../services/apiClient';
import { transportApi } from '../services/transportApi';

export function BusesPage() {
  const [buses, setBuses] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    code: '',
    registrationNumber: '',
    displayName: '',
    capacity: 40,
    model: '',
  });

  async function load() {
    setLoading(true);
    try {
      const data = await transportApi.buses();
      setBuses(data.buses);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load buses');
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
      await transportApi.createBus(form);
      setForm({ code: '', registrationNumber: '', displayName: '', capacity: 40, model: '' });
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Create failed');
    }
  }

  async function deactivate(id: string) {
    try {
      await transportApi.updateBus(id, { status: 'INACTIVE' });
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Update failed');
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-3xl">Buses</h2>
        <p className="mt-2 text-[var(--color-muted)]">Fleet register for LGU transport operations.</p>
      </div>
      {error ? <Notification tone="error" title="Error" message={error} /> : null}
      <form onSubmit={onCreate} className="grid gap-3 rounded-xl border bg-white p-5 md:grid-cols-3">
        <input className="rounded-md border px-3 py-2" placeholder="Code" required value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} />
        <input className="rounded-md border px-3 py-2" placeholder="Registration" required value={form.registrationNumber} onChange={(e) => setForm({ ...form, registrationNumber: e.target.value })} />
        <input className="rounded-md border px-3 py-2" placeholder="Display name" required value={form.displayName} onChange={(e) => setForm({ ...form, displayName: e.target.value })} />
        <input className="rounded-md border px-3 py-2" type="number" min={1} placeholder="Capacity" required value={form.capacity} onChange={(e) => setForm({ ...form, capacity: Number(e.target.value) })} />
        <input className="rounded-md border px-3 py-2" placeholder="Model" value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} />
        <Button type="submit">Add bus</Button>
      </form>
      {loading ? <Spinner /> : (
        <DataTable
          rows={buses}
          getRowId={(b) => b._id}
          columns={[
            { key: 'code', header: 'Code', render: (b) => b.code },
            { key: 'name', header: 'Name', render: (b) => b.displayName },
            { key: 'reg', header: 'Registration', render: (b) => b.registrationNumber },
            { key: 'cap', header: 'Capacity', render: (b) => b.capacity },
            { key: 'status', header: 'Status', render: (b) => <StatusBadge label={b.status} tone={b.status === 'ACTIVE' ? 'success' : 'warning'} /> },
            { key: 'a', header: '', render: (b) => b.status === 'ACTIVE' ? <Button variant="secondary" onClick={() => void deactivate(b._id)}>Deactivate</Button> : null },
          ]}
        />
      )}
    </div>
  );
}
