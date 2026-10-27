import { useEffect, useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { useAuth } from '../context/AuthContext';
import { transportApi } from '../services/transportApi';
import type { Role } from '../types/auth';
import { cn } from '../utils/cn';

type NavItem = {
  to: string;
  label: string;
  end?: boolean;
  roles?: Role[];
  public?: boolean;
};

const navItems: NavItem[] = [
  { to: '/', label: 'Overview', end: true, public: true },
  { to: '/live', label: 'Live map', roles: ['SYSTEM_ADMIN', 'TRANSPORT_MANAGER', 'DRIVER', 'STUDENT_STAFF'] },
  { to: '/trips', label: 'Trips', roles: ['SYSTEM_ADMIN', 'TRANSPORT_MANAGER'] },
  { to: '/buses', label: 'Buses', roles: ['SYSTEM_ADMIN', 'TRANSPORT_MANAGER'] },
  { to: '/routes', label: 'Routes', roles: ['SYSTEM_ADMIN', 'TRANSPORT_MANAGER'] },
  { to: '/drivers', label: 'Drivers', roles: ['SYSTEM_ADMIN', 'TRANSPORT_MANAGER'] },
  { to: '/analytics', label: 'Analytics', roles: ['SYSTEM_ADMIN', 'TRANSPORT_MANAGER'] },
  { to: '/incidents', label: 'Deviations', roles: ['SYSTEM_ADMIN', 'TRANSPORT_MANAGER'] },
  { to: '/fees', label: 'Fees', roles: ['SYSTEM_ADMIN', 'TRANSPORT_MANAGER'] },
  { to: '/users', label: 'Users', roles: ['SYSTEM_ADMIN', 'TRANSPORT_MANAGER'] },
  { to: '/my-trips', label: 'My trips', roles: ['DRIVER'] },
  { to: '/scan', label: 'Scan boarding', roles: ['DRIVER', 'TRANSPORT_MANAGER', 'SYSTEM_ADMIN'] },
  { to: '/my-fees', label: 'My fees', roles: ['STUDENT_STAFF'] },
  { to: '/boarding', label: 'Boarding pass', roles: ['STUDENT_STAFF'] },
  { to: '/notifications', label: 'Alerts', roles: ['SYSTEM_ADMIN', 'TRANSPORT_MANAGER', 'DRIVER', 'STUDENT_STAFF'] },
  { to: '/chat', label: 'Assistant', roles: ['SYSTEM_ADMIN', 'TRANSPORT_MANAGER', 'STUDENT_STAFF'] },
  { to: '/settings', label: 'Settings', roles: ['SYSTEM_ADMIN'] },
  { to: '/profile', label: 'Profile', roles: ['SYSTEM_ADMIN', 'TRANSPORT_MANAGER', 'DRIVER', 'STUDENT_STAFF'] },
  { to: '/system-status', label: 'Status', public: true },
];

export function AppLayout() {
  const auth = useAuth();
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    if (auth.status !== 'authenticated') {
      setUnread(0);
      return;
    }

    let cancelled = false;
    async function refreshUnread() {
      try {
        const data = await transportApi.notifications();
        if (!cancelled) setUnread(data.unreadCount);
      } catch {
        if (!cancelled) setUnread(0);
      }
    }

    void refreshUnread();
    const timer = window.setInterval(() => void refreshUnread(), 15000);
    const onFocus = () => void refreshUnread();
    window.addEventListener('focus', onFocus);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [auth.status]);

  const deduped = navItems.filter((item) => {
    if (item.public) return true;
    if (auth.status !== 'authenticated' || !auth.user) return false;
    if (item.roles && !item.roles.includes(auth.user.role)) return false;
    return true;
  });

  return (
    <div className="min-h-screen">
      <header className="border-b border-[var(--color-border)] bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--color-accent)]">
                Lahore Garrison University
              </p>
              <h1 className="text-2xl text-[var(--color-primary)]">
                {import.meta.env.VITE_APP_NAME || 'LGU Smart AI Bus'}
              </h1>
            </div>
            <div className="flex items-center gap-2 text-sm">
              {auth.status === 'authenticated' && auth.user ? (
                <>
                  <span className="text-[var(--color-muted)]">
                    {auth.user.name} · {auth.user.role}
                    {unread ? ` · ${unread} alerts` : ''}
                  </span>
                  <Button variant="secondary" onClick={() => void auth.logout()}>
                    Log out
                  </Button>
                </>
              ) : auth.status === 'loading' ? (
                <span className="text-[var(--color-muted)]">Checking session…</span>
              ) : (
                <NavLink to="/login">
                  <Button variant="secondary">Sign in</Button>
                </NavLink>
              )}
            </div>
          </div>
          <nav className="flex flex-wrap gap-2" aria-label="Primary">
            {deduped.map((item) => (
              <NavLink
                key={`${item.to}-${item.label}`}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    'rounded-md px-3 py-2 text-sm font-medium transition',
                    isActive
                      ? 'bg-[var(--color-primary)] text-white'
                      : 'text-[var(--color-muted)] hover:bg-slate-100 hover:text-[var(--color-ink)]',
                  )
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8">
        <Outlet />
      </main>
    </div>
  );
}
