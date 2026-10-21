import { Link } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { Notification } from '../components/ui/Notification';
import { StatusBadge } from '../components/ui/StatusBadge';
import { useAuth } from '../context/AuthContext';

export function OverviewPage() {
  const auth = useAuth();

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-[var(--color-border)] bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          <StatusBadge label="Full system" tone="success" />
          <StatusBadge label="Auth + transport + tracking + ETA + fees" tone="info" />
        </div>
        <h2 className="mt-4 text-3xl text-[var(--color-ink)]">LGU Smart AI Bus</h2>
        <p className="mt-3 max-w-3xl text-[var(--color-muted)]">
          End-to-end university transport operations: provisioning, schedules, live browser GPS,
          route deviation, ETA estimates, analytics, fees, boarding verification, notifications, and
          FAQ assistant.
        </p>
        {auth.status !== 'authenticated' ? (
          <div className="mt-5">
            <Link to="/login">
              <Button>Sign in to continue</Button>
            </Link>
          </div>
        ) : (
          <p className="mt-4 text-sm text-[var(--color-muted)]">
            Signed in as {auth.user?.name} ({auth.user?.role}). Use the navigation for role-specific
            tools. Backend authorization remains authoritative.
          </p>
        )}
      </section>

      <Notification
        tone="info"
        title="Demo data"
        message="Run npm run seed:demo -w server for sample users, a Lahore-area demo route, bus, trip, and paid student fee. Demo geometry is synthetic, not official LGU GIS."
      />

      {auth.hasRole('TRANSPORT_MANAGER', 'SYSTEM_ADMIN') ? (
        <div className="flex flex-wrap gap-2">
          <Link to="/trips"><Button>Manage trips</Button></Link>
          <Link to="/live"><Button variant="secondary">Live fleet</Button></Link>
          <Link to="/analytics"><Button variant="secondary">Analytics</Button></Link>
        </div>
      ) : null}
      {auth.hasRole('DRIVER') ? (
        <div className="flex flex-wrap gap-2">
          <Link to="/my-trips"><Button>Open my trips</Button></Link>
          <Link to="/scan"><Button variant="secondary">Verify boarding</Button></Link>
        </div>
      ) : null}
      {auth.hasRole('STUDENT_STAFF') ? (
        <div className="flex flex-wrap gap-2">
          <Link to="/live"><Button>Track buses</Button></Link>
          <Link to="/boarding"><Button variant="secondary">Boarding pass</Button></Link>
          <Link to="/my-fees"><Button variant="secondary">My fees</Button></Link>
        </div>
      ) : null}
    </div>
  );
}
