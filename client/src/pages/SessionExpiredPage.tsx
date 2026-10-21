import { Link } from 'react-router-dom';
import { Button } from '../components/ui/Button';

export function SessionExpiredPage() {
  return (
    <div className="rounded-2xl border border-[var(--color-border)] bg-white p-8 text-center">
      <h2 className="text-3xl">Session expired</h2>
      <p className="mt-2 text-[var(--color-muted)]">
        Your signed-in session is no longer valid. Sign in again to continue.
      </p>
      <div className="mt-5">
        <Link to="/login">
          <Button>Sign in</Button>
        </Link>
      </div>
    </div>
  );
}
