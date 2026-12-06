import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { CnicInput } from '../components/ui/CnicInput';
import { Notification } from '../components/ui/Notification';
import { Spinner } from '../components/ui/Spinner';
import { useAuth } from '../context/AuthContext';
import { ApiError, apiRequest } from '../services/apiClient';
import { isValidCnic } from '../utils/cnic';

export function LoginPage() {
  const auth = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const locState = location.state as { from?: string; registered?: string; loginHint?: string } | null;
  const from = locState?.from || '/';

  const [mode, setMode] = useState<'login' | 'reset'>('login');
  const [email, setEmail] = useState(locState?.loginHint || '');
  const [password, setPassword] = useState('');
  const [cnic, setCnic] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (auth.status === 'loading') {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Spinner label="Loading…" />
      </div>
    );
  }

  if (auth.status === 'authenticated') {
    return <Navigate to={from} replace />;
  }

  async function onLogin(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    setSubmitting(true);
    try {
      await auth.login(email.trim(), password);
      navigate(from, { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Unable to sign in. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function onReset(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    if (!isValidCnic(cnic)) {
      setError('CNIC must be in format 35201-8337506-3.');
      return;
    }
    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New password and confirm password must match.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiRequest<{ ok: boolean; message: string }>('/auth/reset-password', {
        method: 'POST',
        body: {
          email: email.trim(),
          cnic,
          password: newPassword,
          confirmPassword,
        },
      });
      setSuccess(res.message || 'Password updated. Sign in with your new password.');
      setPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setCnic('');
      setMode('login');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Password reset failed');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-md animate-fade-up rounded-3xl border border-[var(--color-border)] bg-white p-7 shadow-[0_20px_50px_rgba(16,42,43,0.08)]">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--color-accent)]">
          Lahore Garrison University
        </p>
        <h1 className="mt-2 text-3xl text-[var(--color-primary)]">
          {mode === 'login' ? 'Sign in' : 'Reset password'}
        </h1>
        {mode === 'reset' ? (
          <p className="mt-2 text-sm text-[var(--color-muted)]">
            For students and drivers only. Verify with email + CNIC, then set a new password. Admin
            accounts cannot use this form.
          </p>
        ) : null}
        {locState?.registered === 'student' ? (
          <div className="mt-3">
            <Notification
              tone="success"
              title="Account created"
              message="Sign in with your email and password."
            />
          </div>
        ) : null}
        {success ? (
          <div className="mt-3">
            <Notification tone="success" title="Password reset" message={success} />
          </div>
        ) : null}

        {mode === 'login' ? (
          <form className="form-card mt-6 space-y-4" onSubmit={onLogin}>
            <label className="block text-sm">
              <span className="mb-1 block font-medium">Email</span>
              <input
                type="email"
                autoComplete="username"
                required
                placeholder="name@lgu.edu.pk"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-md border border-[var(--color-border)] px-3 py-2"
              />
            </label>

            <label className="block text-sm">
              <span className="mb-1 block font-medium">Password</span>
              <input
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-md border border-[var(--color-border)] px-3 py-2"
              />
            </label>

            {error ? <Notification tone="error" title="Sign-in failed" message={error} /> : null}

            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? 'Signing in…' : 'Sign in'}
            </Button>
            <Button
              type="button"
              variant="secondary"
              className="w-full"
              onClick={() => {
                setMode('reset');
                setError(null);
                setSuccess(null);
              }}
            >
              Reset password (Student / Driver)
            </Button>
            <p className="text-center text-sm text-[var(--color-muted)]">
              New here?{' '}
              <Link className="text-[var(--color-primary)] underline" to="/register">
                Create an account
              </Link>
            </p>
          </form>
        ) : (
          <form className="form-card mt-6 space-y-4" onSubmit={onReset}>
            <label className="block text-sm">
              <span className="mb-1 block font-medium">Email</span>
              <input
                type="email"
                required
                placeholder="student or driver email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-md border border-[var(--color-border)] px-3 py-2"
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium">CNIC / National ID</span>
              <CnicInput required value={cnic} onChange={setCnic} />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium">New password</span>
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full rounded-md border border-[var(--color-border)] px-3 py-2"
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium">Confirm new password</span>
              <input
                type="password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full rounded-md border border-[var(--color-border)] px-3 py-2"
              />
            </label>

            {error ? <Notification tone="error" title="Reset failed" message={error} /> : null}

            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? 'Updating…' : 'Update password'}
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="w-full"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
            >
              Back to sign in
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}
