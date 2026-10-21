import { useState } from 'react';
import { Button } from '../components/ui/Button';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { DataTable } from '../components/ui/DataTable';
import { Notification } from '../components/ui/Notification';
import { Pagination } from '../components/ui/Pagination';
import { StatusBadge } from '../components/ui/StatusBadge';

const sampleRows = [
  { id: '1', name: 'Route A', status: 'Planned' },
  { id: '2', name: 'Route B', status: 'Unavailable' },
];

export function UiKitPage() {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [page, setPage] = useState(1);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-3xl">UI foundation</h2>
        <p className="mt-2 text-[var(--color-muted)]">
          Reusable primitives for later transport modules. Sample rows are placeholders, not live
          operational data.
        </p>
      </div>

      <section className="rounded-xl border border-[var(--color-border)] bg-white p-5 space-y-4">
        <h3 className="text-xl">Actions and status</h3>
        <div className="flex flex-wrap gap-2">
          <Button>Primary</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="danger" onClick={() => setConfirmOpen(true)}>
            Open confirm
          </Button>
        </div>
        <div className="flex flex-wrap gap-2">
          <StatusBadge label="On time" tone="success" />
          <StatusBadge label="Delayed" tone="warning" />
          <StatusBadge label="Cancelled" tone="danger" />
          <StatusBadge label="Info" tone="info" />
        </div>
      </section>

      <Notification
        tone="success"
        title="Form feedback pattern"
        message="Success, error, and info notifications share one component for consistent messaging."
      />

      <DataTable
        rows={sampleRows}
        getRowId={(row) => row.id}
        emptyMessage="No sample rows."
        columns={[
          { key: 'name', header: 'Name', render: (row) => row.name },
          {
            key: 'status',
            header: 'Status',
            render: (row) => <StatusBadge label={row.status} tone="neutral" />,
          },
        ]}
      />

      <Pagination page={page} pageSize={10} total={24} onPageChange={setPage} />

      <ConfirmDialog
        open={confirmOpen}
        title="Confirm action"
        message="This dialog is a reusable confirmation pattern for later destructive actions."
        confirmLabel="Understood"
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => setConfirmOpen(false)}
      />
    </div>
  );
}
