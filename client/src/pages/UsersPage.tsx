import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '../components/ui/Button';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { DataTable } from '../components/ui/DataTable';
import { Modal } from '../components/ui/Modal';
import { Notification } from '../components/ui/Notification';
import { Spinner } from '../components/ui/Spinner';
import { StatusBadge } from '../components/ui/StatusBadge';
import { ApiError, apiRequest } from '../services/apiClient';
import type { AuthUser, Role } from '../types/auth';
import {
  isAlphabetFullName,
  isAlphabetWords,
  sanitizeAlphabetWords,
} from '../utils/name';
import {
  formatLocalPkPhoneInput,
  isValidPkPhone,
  phoneHint,
} from '../utils/phone';
import {
  isValidPunjabPlate,
  plateHint,
  sanitizePunjabPlateInput,
} from '../utils/plate';
import {
  isValidRollNumber,
  rollNumberHint,
  sanitizeRollInput,
} from '../utils/rollNumber';

type UserRow = AuthUser;
type CreateRole = Extract<Role, 'DRIVER' | 'STUDENT_STAFF'>;

const emptyDriverForm = {
  fullName: '',
  email: '',
  phone: '',
  licenseNumber: '',
  busPlateNumber: '',
  busName: '',
  seatCapacity: '',
  password: '',
};

const emptyStudentForm = {
  fullName: '',
  email: '',
  universityId: '',
  password: '',
};

function isLguEmail(email: string) {
  return email.trim().toLowerCase().endsWith('@lgu.edu.pk');
}

export function UsersPage() {
  const [users, setUsers] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [createRole, setCreateRole] = useState<CreateRole>('STUDENT_STAFF');
  const [driverForm, setDriverForm] = useState(emptyDriverForm);
  const [studentForm, setStudentForm] = useState(emptyStudentForm);

  const [deleteTarget, setDeleteTarget] = useState<UserRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  async function loadUsers() {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<{ users: UserRow[] }>('/auth/users');
      setUsers(data.users.filter((u) => u.role !== 'SYSTEM_ADMIN'));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load users');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadUsers();
  }, []);

  function openCreate(role: CreateRole) {
    setCreateRole(role);
    setDriverForm(emptyDriverForm);
    setStudentForm(emptyStudentForm);
    setError(null);
    setCreateOpen(true);
  }

  async function onCreate(event: FormEvent) {
    event.preventDefault();
    setMessage(null);
    setError(null);

    if (createRole === 'STUDENT_STAFF') {
      if (!isAlphabetFullName(studentForm.fullName)) {
        setError('Full name must be letters only (first and last name).');
        return;
      }
      if (!isLguEmail(studentForm.email)) {
        setError('Email must end with @lgu.edu.pk');
        return;
      }
      if (!isValidRollNumber(studentForm.universityId)) {
        setError(`University roll number invalid. ${rollNumberHint()}`);
        return;
      }
      if (studentForm.password.length < 10) {
        setError('Temporary password must be at least 10 characters.');
        return;
      }
    } else {
      if (!isAlphabetFullName(driverForm.fullName)) {
        setError('Full name must be letters only (first and last name).');
        return;
      }
      if (!isLguEmail(driverForm.email)) {
        setError('Email must end with @lgu.edu.pk');
        return;
      }
      if (!isValidPkPhone(driverForm.phone)) {
        setError(`Phone invalid. ${phoneHint()}`);
        return;
      }
      if (!driverForm.licenseNumber.trim()) {
        setError('License number is required.');
        return;
      }
      if (!isValidPunjabPlate(driverForm.busPlateNumber)) {
        setError(`Bus plate invalid. ${plateHint()}`);
        return;
      }
      if (!isAlphabetWords(driverForm.busName)) {
        setError('Bus name may only contain letters (A–Z / a–z).');
        return;
      }
      const seats = Number(driverForm.seatCapacity);
      if (!Number.isInteger(seats) || seats < 1 || seats > 120) {
        setError('Seat capacity must be a whole number between 1 and 120.');
        return;
      }
      if (driverForm.password.length < 10) {
        setError('Temporary password must be at least 10 characters.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (createRole === 'STUDENT_STAFF') {
        await apiRequest('/auth/users', {
          method: 'POST',
          body: {
            name: studentForm.fullName.trim(),
            email: studentForm.email.trim().toLowerCase(),
            password: studentForm.password,
            role: 'STUDENT_STAFF',
            universityId: studentForm.universityId.trim().toUpperCase(),
          },
        });
      } else {
        await apiRequest('/auth/users', {
          method: 'POST',
          body: {
            name: driverForm.fullName.trim(),
            email: driverForm.email.trim().toLowerCase(),
            password: driverForm.password,
            role: 'DRIVER',
            profile: {
              phone: driverForm.phone.replace(/\D/g, ''),
              licenseNumber: driverForm.licenseNumber.trim(),
              busName: driverForm.busName.trim(),
              busPlateNumber: driverForm.busPlateNumber.trim().toUpperCase(),
              seatCapacity: Number(driverForm.seatCapacity),
            },
          },
        });
      }
      setMessage(
        createRole === 'STUDENT_STAFF'
          ? 'Student account created.'
          : 'Driver account created.',
      );
      setCreateOpen(false);
      setDriverForm(emptyDriverForm);
      setStudentForm(emptyStudentForm);
      await loadUsers();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to create user');
    } finally {
      setSubmitting(false);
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

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setError(null);
    setMessage(null);
    try {
      await apiRequest(`/auth/users/${deleteTarget.id}`, { method: 'DELETE' });
      setMessage(`Deleted ${deleteTarget.name} (${deleteTarget.email}).`);
      setDeleteTarget(null);
      await loadUsers();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to delete user');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-3xl">Users</h2>
          <p className="mt-2 text-[var(--color-muted)]">
            Create student or driver accounts, disable access, or delete profiles permanently.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => openCreate('STUDENT_STAFF')}>
            Create student
          </Button>
          <Button onClick={() => openCreate('DRIVER')}>Create driver</Button>
        </div>
      </div>

      {error ? <Notification tone="error" title="Error" message={error} /> : null}
      {message ? <Notification tone="success" title="Done" message={message} /> : null}

      {loading ? (
        <Spinner label="Loading users…" />
      ) : (
        <DataTable
          rows={users}
          getRowId={(row) => row.id}
          emptyMessage="No student or driver users found."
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
                <div className="flex flex-wrap gap-2">
                  <Button variant="secondary" onClick={() => void toggleStatus(row)}>
                    {row.status === 'ACTIVE' ? 'Disable' : 'Activate'}
                  </Button>
                  <Button variant="danger" onClick={() => setDeleteTarget(row)}>
                    Delete
                  </Button>
                </div>
              ),
            },
          ]}
        />
      )}

      <Modal
        open={createOpen}
        title={createRole === 'STUDENT_STAFF' ? 'Create student account' : 'Create driver account'}
        onClose={() => setCreateOpen(false)}
        showActions={false}
        panelClassName="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-xl bg-white p-5 shadow-xl"
      >
        <form onSubmit={onCreate} className="mt-2 grid gap-3 md:grid-cols-2">
          {createRole === 'STUDENT_STAFF' ? (
            <>
              <label className="md:col-span-2 block text-sm text-[var(--color-ink)]">
                Full name (letters only)
                <input
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] px-3 py-2"
                  required
                  placeholder="Ali Khan"
                  value={studentForm.fullName}
                  onChange={(e) =>
                    setStudentForm({
                      ...studentForm,
                      fullName: sanitizeAlphabetWords(e.target.value),
                    })
                  }
                />
              </label>
              <label className="md:col-span-2 block text-sm text-[var(--color-ink)]">
                Email (@lgu.edu.pk)
                <input
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] px-3 py-2"
                  type="email"
                  required
                  placeholder="name@lgu.edu.pk"
                  value={studentForm.email}
                  onChange={(e) =>
                    setStudentForm({ ...studentForm, email: e.target.value })
                  }
                />
              </label>
              <label className="md:col-span-2 block text-sm text-[var(--color-ink)]">
                University roll number
                <input
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] px-3 py-2 uppercase"
                  required
                  placeholder="SP-23/BSCS/070"
                  title={rollNumberHint()}
                  value={studentForm.universityId}
                  onChange={(e) =>
                    setStudentForm({
                      ...studentForm,
                      universityId: sanitizeRollInput(e.target.value),
                    })
                  }
                />
                <span className="mt-1 block text-xs text-[var(--color-muted)]">
                  {rollNumberHint()}
                </span>
              </label>
              <label className="md:col-span-2 block text-sm text-[var(--color-ink)]">
                Temporary password
                <input
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] px-3 py-2"
                  type="password"
                  required
                  minLength={10}
                  placeholder="Min 10 characters"
                  value={studentForm.password}
                  onChange={(e) =>
                    setStudentForm({ ...studentForm, password: e.target.value })
                  }
                />
              </label>
            </>
          ) : (
            <>
              <label className="md:col-span-2 block text-sm text-[var(--color-ink)]">
                Full name (letters only)
                <input
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] px-3 py-2"
                  required
                  placeholder="Ali Khan"
                  value={driverForm.fullName}
                  onChange={(e) =>
                    setDriverForm({
                      ...driverForm,
                      fullName: sanitizeAlphabetWords(e.target.value),
                    })
                  }
                />
              </label>
              <label className="md:col-span-2 block text-sm text-[var(--color-ink)]">
                Email (@lgu.edu.pk)
                <input
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] px-3 py-2"
                  type="email"
                  required
                  placeholder="driver@lgu.edu.pk"
                  value={driverForm.email}
                  onChange={(e) =>
                    setDriverForm({ ...driverForm, email: e.target.value })
                  }
                />
              </label>
              <label className="block text-sm text-[var(--color-ink)]">
                Phone number
                <input
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] px-3 py-2"
                  required
                  inputMode="numeric"
                  placeholder="0300-0000000"
                  title={phoneHint()}
                  value={driverForm.phone}
                  onChange={(e) =>
                    setDriverForm({
                      ...driverForm,
                      phone: formatLocalPkPhoneInput(e.target.value),
                    })
                  }
                />
              </label>
              <label className="block text-sm text-[var(--color-ink)]">
                License number
                <input
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] px-3 py-2"
                  required
                  placeholder="License number"
                  value={driverForm.licenseNumber}
                  onChange={(e) =>
                    setDriverForm({ ...driverForm, licenseNumber: e.target.value })
                  }
                />
              </label>
              <label className="block text-sm text-[var(--color-ink)]">
                Bus plate number
                <input
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] px-3 py-2 uppercase tracking-wide"
                  required
                  maxLength={11}
                  placeholder="LEA-22-1234"
                  title={plateHint()}
                  value={driverForm.busPlateNumber}
                  onChange={(e) =>
                    setDriverForm({
                      ...driverForm,
                      busPlateNumber: sanitizePunjabPlateInput(e.target.value),
                    })
                  }
                />
                <span className="mt-1 block text-xs text-[var(--color-muted)]">
                  {plateHint()}
                </span>
              </label>
              <label className="block text-sm text-[var(--color-ink)]">
                Bus name (letters only)
                <input
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] px-3 py-2"
                  required
                  placeholder="Campus Express"
                  value={driverForm.busName}
                  onChange={(e) =>
                    setDriverForm({
                      ...driverForm,
                      busName: sanitizeAlphabetWords(e.target.value),
                    })
                  }
                />
              </label>
              <label className="block text-sm text-[var(--color-ink)]">
                Seat capacity
                <input
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] px-3 py-2"
                  type="number"
                  min={1}
                  max={120}
                  required
                  value={driverForm.seatCapacity}
                  onChange={(e) =>
                    setDriverForm({ ...driverForm, seatCapacity: e.target.value })
                  }
                />
              </label>
              <label className="block text-sm text-[var(--color-ink)]">
                Temporary password
                <input
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] px-3 py-2"
                  type="password"
                  required
                  minLength={10}
                  placeholder="Min 10 characters"
                  value={driverForm.password}
                  onChange={(e) =>
                    setDriverForm({ ...driverForm, password: e.target.value })
                  }
                />
              </label>
            </>
          )}
          <div className="md:col-span-2 mt-2 flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setCreateOpen(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Creating…' : 'Create account'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Confirm deletion"
        message={
          deleteTarget
            ? `Permanently delete ${deleteTarget.name} (${deleteTarget.email})? This removes the account and linked student/driver profile. This cannot be undone.`
            : ''
        }
        confirmLabel={deleting ? 'Deleting…' : 'Delete permanently'}
        danger
        onCancel={() => {
          if (!deleting) setDeleteTarget(null);
        }}
        onConfirm={() => {
          if (!deleting) void confirmDelete();
        }}
      />
    </div>
  );
}
