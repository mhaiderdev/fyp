import { StatusBadge } from '../components/ui/StatusBadge';
import { useAuth } from '../context/AuthContext';

export function ProfilePage() {
  const { user } = useAuth();

  if (!user) return null;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-3xl">Profile</h2>
        <p className="mt-2 text-[var(--color-muted)]">
          Your authenticated account details.
        </p>
      </div>

      <section className="rounded-xl border border-[var(--color-border)] bg-white p-5 space-y-3">
        <div className="flex flex-wrap gap-2">
          <StatusBadge label={user.role} tone="info" />
          <StatusBadge label={user.status} tone={user.status === 'ACTIVE' ? 'success' : 'warning'} />
        </div>
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-[var(--color-muted)]">Name</dt>
            <dd className="font-medium">{user.name}</dd>
          </div>
          <div>
            <dt className="text-[var(--color-muted)]">Email</dt>
            <dd className="font-medium">{user.email}</dd>
          </div>
          {user.role === 'DRIVER' ? (
            <>
              <div>
                <dt className="text-[var(--color-muted)]">Phone number</dt>
                <dd className="font-medium">{user.phone || '—'}</dd>
              </div>
              <div>
                <dt className="text-[var(--color-muted)]">License number</dt>
                <dd className="font-medium">{user.licenseNumber || '—'}</dd>
              </div>
              <div>
                <dt className="text-[var(--color-muted)]">Bus plate number</dt>
                <dd className="font-medium">{user.busPlateNumber || '—'}</dd>
              </div>
              <div>
                <dt className="text-[var(--color-muted)]">Bus name</dt>
                <dd className="font-medium">{user.busName || '—'}</dd>
              </div>
              <div>
                <dt className="text-[var(--color-muted)]">Seat capacity</dt>
                <dd className="font-medium">{user.seatCapacity ?? '—'}</dd>
              </div>
            </>
          ) : (
            <div>
              <dt className="text-[var(--color-muted)]">University ID</dt>
              <dd className="font-medium">{user.universityId || '—'}</dd>
            </div>
          )}
          <div>
            <dt className="text-[var(--color-muted)]">Last login</dt>
            <dd className="font-medium">
              {user.lastLoginAt ? new Date(user.lastLoginAt).toLocaleString() : '—'}
            </dd>
          </div>
        </dl>
      </section>
    </div>
  );
}
