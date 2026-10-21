import { StatusBadge } from '../components/ui/StatusBadge';
import { useAuth } from '../context/AuthContext';

export function ProfilePage() {
  const { user, permissions } = useAuth();

  if (!user) return null;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-3xl">Profile</h2>
        <p className="mt-2 text-[var(--color-muted)]">
          Your authenticated account details. Role and permissions come from the server session.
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
          <div>
            <dt className="text-[var(--color-muted)]">University ID</dt>
            <dd className="font-medium">{user.universityId || '—'}</dd>
          </div>
          <div>
            <dt className="text-[var(--color-muted)]">Last login</dt>
            <dd className="font-medium">
              {user.lastLoginAt ? new Date(user.lastLoginAt).toLocaleString() : '—'}
            </dd>
          </div>
        </dl>
      </section>

      <section className="rounded-xl border border-[var(--color-border)] bg-white p-5">
        <h3 className="text-xl">Permissions</h3>
        <ul className="mt-3 grid gap-2 text-sm text-[var(--color-muted)] sm:grid-cols-2">
          {permissions.map((permission) => (
            <li key={permission}>{permission}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}
