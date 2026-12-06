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
  { to: '/live', label: 'Live map', roles: ['SYSTEM_ADMIN', 'DRIVER', 'STUDENT_STAFF'] },
  { to: '/trips', label: 'Trips', roles: ['SYSTEM_ADMIN'] },
  { to: '/emergency', label: 'Emergency', roles: ['SYSTEM_ADMIN'] },
  { to: '/buses', label: 'Buses', roles: ['SYSTEM_ADMIN'] },
  { to: '/routes', label: 'Routes', roles: ['SYSTEM_ADMIN'] },
  { to: '/drivers', label: 'Drivers', roles: ['SYSTEM_ADMIN'] },
  { to: '/analytics', label: 'Analytics', roles: ['SYSTEM_ADMIN'] },
  { to: '/fees', label: 'Fees', roles: ['SYSTEM_ADMIN'] },
  { to: '/users', label: 'Users', roles: ['SYSTEM_ADMIN'] },
  { to: '/my-trips', label: 'My trips', roles: ['DRIVER'] },
  { to: '/my-fees', label: 'My fees', roles: ['STUDENT_STAFF'] },
  { to: '/boarding', label: 'Boarding', roles: ['STUDENT_STAFF'] },
  { to: '/notifications', label: 'Alerts', roles: ['SYSTEM_ADMIN', 'DRIVER', 'STUDENT_STAFF'] },
  { to: '/chat', label: 'Assistant', roles: ['SYSTEM_ADMIN', 'STUDENT_STAFF'] },
  { to: '/settings', label: 'Settings', roles: ['SYSTEM_ADMIN'] },
  { to: '/profile', label: 'Profile', roles: ['SYSTEM_ADMIN', 'DRIVER', 'STUDENT_STAFF'] },
  { to: '/system-status', label: 'Status', roles: ['SYSTEM_ADMIN'] },
];

function roleLabel(role: string) {
  if (role === 'SYSTEM_ADMIN') return 'Admin';
  if (role === 'STUDENT_STAFF') return 'Student';
  if (role === 'DRIVER') return 'Driver';
  return role;
}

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
    <div className="min-h-screen lg:grid lg:grid-cols-[272px_minmax(0,1fr)]">
      <aside className="bg-[var(--color-sidebar)] text-white lg:sticky lg:top-0 lg:h-screen lg:overflow-y-auto">
        <div className="px-5 pb-4 pt-6">
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[var(--color-accent)]">
            Lahore Garrison University
          </p>
          <h1 className="mt-2 font-[family-name:var(--font-display)] text-[1.65rem] leading-tight text-white">
            {import.meta.env.VITE_APP_NAME || 'LGU Smart AI Bus'}
          </h1>
        </div>
        <nav className="flex gap-2 overflow-x-auto px-3 pb-4 lg:block lg:space-y-1 lg:overflow-visible lg:px-3" aria-label="Primary">
          {deduped.map((item) => (
            <NavLink
              key={`${item.to}-${item.label}`}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  'block shrink-0 rounded-xl px-3 py-2.5 text-sm font-semibold transition',
                  isActive
                    ? 'bg-[var(--color-accent)] text-white shadow-sm'
                    : 'text-white/75 hover:bg-white/10 hover:text-white',
                )
              }
            >
              {item.label}
              {item.to === '/notifications' && unread > 0 ? ` (${unread})` : ''}
            </NavLink>
          ))}
        </nav>
      </aside>

      <div className="min-w-0">
        <header className="sticky top-0 z-20 border-b border-[var(--color-border)] bg-[var(--color-bg)]/85 backdrop-blur">
          <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <p className="text-sm text-[var(--color-muted)]">Campus transport desk</p>
            <div className="flex items-center gap-2 text-sm">
              {auth.status === 'authenticated' && auth.user ? (
                <>
                  <span className="hidden rounded-full bg-white px-3 py-1.5 font-semibold text-[var(--color-ink)] shadow-sm sm:inline">
                    {auth.user.name}
                    <span className="ml-2 text-[var(--color-accent)]">{roleLabel(auth.user.role)}</span>
                  </span>
                  <Button variant="secondary" onClick={() => void auth.logout()}>
                    Log out
                  </Button>
                </>
              ) : auth.status === 'loading' ? (
                <span className="text-[var(--color-muted)]">Checking session…</span>
              ) : (
                <NavLink to="/login">
                  <Button>Sign in</Button>
                </NavLink>
              )}
            </div>
          </div>
        </header>
        <main className="mx-auto w-full min-w-0 max-w-6xl overflow-x-hidden px-4 py-8 sm:px-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
