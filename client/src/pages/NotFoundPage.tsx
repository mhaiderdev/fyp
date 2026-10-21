import { Link } from 'react-router-dom';
import { Button } from '../components/ui/Button';

export function NotFoundPage() {
  return (
    <div className="rounded-2xl border border-[var(--color-border)] bg-white p-8 text-center">
      <h2 className="text-3xl">Page not found</h2>
      <p className="mt-2 text-[var(--color-muted)]">
        This route is not part of the Phase 1 foundation.
      </p>
      <div className="mt-5">
        <Link to="/">
          <Button>Back to overview</Button>
        </Link>
      </div>
    </div>
  );
}
