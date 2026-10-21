import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '../components/ui/Button';
import { DataTable } from '../components/ui/DataTable';
import { Notification } from '../components/ui/Notification';
import { Spinner } from '../components/ui/Spinner';
import { StatusBadge } from '../components/ui/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { ApiError, apiRequest } from '../services/apiClient';
import type { AuthUser, Role } from '../types/auth';

type UserRow = AuthUser;

const roleOptionsForManager: Role[] = ['DRIVER', 'STUDENT_STAFF'];
const roleOptionsForAdmin: Role[] = [
  'SYSTEM_ADMIN',
  'TRANSPORT_MANAGER',
  'DRIVER',
  'STUDENT_STAFF',
];

export function UsersPage() {
  const auth = useAuth();
  const [users, setUsers] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<Role>('STUDENT_STAFF');
  const [universityId, setUniversityId] = useState('');
  const [licenseNumber, setLicenseNumber] = useState('');

  const creatableRoles = auth.hasRole('SYSTEM_ADMIN') ? roleOptionsForAdmin : roleOptionsForManager;

  async function loadUsers() {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<{ users: UserRow[] }>('/auth/users');
      setUsers(data.users);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load users');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadUsers();
  }, []);

  async function onCreate(event: FormEvent) {
    event.preventDefault();
    setMessage(null);
    setError(null);
    try {
      await apiRequest('/auth/users', {
        method: 'POST',
        body: {
          name,
          email,
          password,
          role,
          universityId: universityId || undefined,
          profile:
            role === 'DRIVER'
              ? { licenseNumber }
              : role === 'STUDENT_STAFF'
                ? {}
                : undefined,
        },
      });
      setMessage('Account created.');
      setName('');
      setEmail('');
      setPassword('');
      setUniversityId('');
      setLicenseNumber('');
      await loadUsers();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to create user');
    }
  }

  async function toggleStatus(user: UserRow) {
    setError(null);
    setMessage(null);
    try {
      await apiRequest(`/auth/users/${user.id}/status`, {
        method: 'PATCH',
        body: { status: user.status === 'ACTIVE' ? 'DISABLED' : 'ACTIVE' },
      });
      setMessage('Account status updated.');
      await loadUsers();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update status');
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-3xl">User provisioning</h2>
        <p className="mt-2 text-[var(--color-muted)]">
          Authorized staff can create accounts. Public visitors cannot register as admins or
          managers.
        </p>
      </div>

      {error ? <Notification tone="error" title="Error" message={error} /> : null}
      {message ? <Notification tone="success" title="Done" message={message} /> : null}

      <form
        onSubmit={onCreate}
        className="grid gap-3 rounded-xl border border-[var(--color-border)] bg-white p-5 md:grid-cols-2"
      >
        <h3 className="md:col-span-2 text-xl">Create account</h3>
        <input
          className="rounded-md border border-[var(--color-border)] px-3 py-2"
          placeholder="Full name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />
        <input
          className="rounded-md border border-[var(--color-border)] px-3 py-2"
          placeholder="Email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <input
          className="rounded-md border border-[var(--color-border)] px-3 py-2"
          placeholder="Temporary password (min 10)"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          minLength={10}
        />
        <select
          className="rounded-md border border-[var(--color-border)] px-3 py-2"
          value={role}
          onChange={(e) => setRole(e.target.value as Role)}
        >
          {creatableRoles.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
        {(role === 'STUDENT_STAFF' || role === 'DRIVER') && (
          <input
            className="rounded-md border border-[var(--color-border)] px-3 py-2"
            placeholder={role === 'STUDENT_STAFF' ? 'University ID' : 'Optional university ID'}
            value={universityId}
            onChange={(e) => setUniversityId(e.target.value)}
            required={role === 'STUDENT_STAFF'}
          />
        )}
        {role === 'DRIVER' && (
          <input
            className="rounded-md border border-[var(--color-border)] px-3 py-2"
            placeholder="Driver license number"
            value={licenseNumber}
            onChange={(e) => setLicenseNumber(e.target.value)}
            required
          />
        )}
        <div className="md:col-span-2">
          <Button type="submit">Create user</Button>
        </div>
      </form>

      {loading ? (
        <Spinner label="Loading users…" />
      ) : (
        <DataTable
          rows={users}
          getRowId={(row) => row.id}
          emptyMessage="No users found."
          columns={[
            { key: 'name', header: 'Name', render: (row) => row.name },
            { key: 'email', header: 'Email', render: (row) => row.email },
            {
              key: 'role',
              header: 'Role',
              render: (row) => <StatusBadge label={row.role} tone="info" />,
            },
            {
              key: 'status',
              header: 'Status',
              render: (row) => (
                <StatusBadge
                  label={row.status}
                  tone={row.status === 'ACTIVE' ? 'success' : 'warning'}
                />
              ),
            },
            {
              key: 'actions',
              header: 'Actions',
              render: (row) => (
                <Button variant="secondary" onClick={() => void toggleStatus(row)}>
                  {row.status === 'ACTIVE' ? 'Disable' : 'Activate'}
                </Button>
              ),
            },
          ]}
        />
      )}
    </div>
  );
}
