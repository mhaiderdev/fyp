import { Link } from 'react-router-dom';

export function RoleSelectPage() {
  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-3xl animate-fade-up">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--color-accent)]">
          Lahore Garrison University
        </p>
        <h1 className="mt-2 text-4xl text-[var(--color-primary)]">Create an account</h1>
        <div className="mt-8 grid gap-4 md:grid-cols-2">
          <Link
            to="/register/student"
            className="role-card rounded-3xl border border-[var(--color-border)] bg-white p-6 shadow-sm"
          >
            <h2 className="text-2xl">Student</h2>
            <p className="mt-2 text-sm text-[var(--color-muted)]">
              Register, apply for a boarding card, pay challan, and scan the bus QR to board.
            </p>
          </Link>
          <Link
            to="/register/driver"
            className="role-card rounded-3xl border border-[var(--color-border)] bg-white p-6 shadow-sm"
          >
            <h2 className="text-2xl">Driver</h2>
            <p className="mt-2 text-sm text-[var(--color-muted)]">
              Register your CNIC and bus plate. Admin assigns a route, then you can start trips.
            </p>
          </Link>
        </div>
        <p className="mt-6 text-sm text-[var(--color-muted)]">
          Already registered?{' '}
          <Link className="text-[var(--color-primary)] underline" to="/login">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
