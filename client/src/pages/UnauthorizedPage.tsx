import { Link } from 'react-router-dom';
import { Button } from '../components/ui/Button';

export function UnauthorizedPage() {
  return (
    <div className="rounded-2xl border border-[var(--color-border)] bg-white p-8 text-center">
      <h2 className="text-3xl">Unauthorized</h2>
      <p className="mt-2 text-[var(--color-muted)]">
        Your account does not have permission to view this page. Backend authorization remains
        authoritative even if a link is visible.
      </p>
      <div className="mt-5">
        <Link to="/">
          <Button>Back to overview</Button>
        </Link>
      </div>
    </div>
  );
}
