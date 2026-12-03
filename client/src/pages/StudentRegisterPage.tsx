import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { CnicInput } from '../components/ui/CnicInput';
import { Notification } from '../components/ui/Notification';
import { ApiError, apiRequest } from '../services/apiClient';
import { isValidCnic } from '../utils/cnic';
import { isAlphabetName, joinFullName, sanitizeAlphabetInput } from '../utils/name';

export function StudentRegisterPage() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    password: '',
    confirmPassword: '',
    cnic: '',
  });
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  function setAlphabet<K extends 'firstName' | 'lastName'>(key: K, value: string) {
    setForm((prev) => ({ ...prev, [key]: sanitizeAlphabetInput(value) }));
  }

  function set<K extends keyof typeof form>(key: K, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (
      !form.firstName.trim() ||
      !form.lastName.trim() ||
      !form.email.trim() ||
      !form.password ||
      !form.confirmPassword ||
      !form.cnic.trim()
    ) {
      setError('Please fill all required fields.');
      return;
    }
    if (!isAlphabetName(form.firstName) || !isAlphabetName(form.lastName)) {
      setError('First and last name may only contain letters (A–Z / a–z).');
      return;
    }
    if (!isValidCnic(form.cnic)) {
      setError('CNIC must be in format 35201-8337506-3.');
      return;
    }
    if (form.password !== form.confirmPassword) {
      setError('Password and confirm password must match.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await apiRequest('/auth/register/student', {
        method: 'POST',
        body: {
          name: joinFullName(form.firstName, form.lastName),
          email: form.email,
          password: form.password,
          confirmPassword: form.confirmPassword,
          cnic: form.cnic,
        },
      });
      navigate('/login', { state: { registered: 'student' } });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Registration failed');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-10">
      <form onSubmit={onSubmit} className="form-card w-full max-w-md animate-fade-up rounded-2xl border bg-white p-6 shadow-sm">
        <h1 className="text-3xl text-[var(--color-primary)]">Student registration</h1>
        {error ? <div className="mt-4"><Notification tone="error" title="Check the form" message={error} /></div> : null}
        <label className="mt-4 block text-sm">
          First Name
          <input
            className="mt-1 w-full rounded-md border px-3 py-2"
            required
            autoComplete="given-name"
            pattern="[A-Za-z]+"
            title="Letters only (A–Z / a–z)"
            value={form.firstName}
            onChange={(e) => setAlphabet('firstName', e.target.value)}
          />
        </label>
        <label className="mt-3 block text-sm">
          Last Name
          <input
            className="mt-1 w-full rounded-md border px-3 py-2"
            required
            autoComplete="family-name"
            pattern="[A-Za-z]+"
            title="Letters only (A–Z / a–z)"
            value={form.lastName}
            onChange={(e) => setAlphabet('lastName', e.target.value)}
          />
        </label>
        <label className="mt-3 block text-sm">Email Address<input type="email" className="mt-1 w-full rounded-md border px-3 py-2" required value={form.email} onChange={(e) => set('email', e.target.value)} /></label>
        <label className="mt-3 block text-sm">
          CNIC / National ID
          <CnicInput required value={form.cnic} onChange={(value) => set('cnic', value)} />
        </label>
        <label className="mt-3 block text-sm">New Password<input type="password" className="mt-1 w-full rounded-md border px-3 py-2" required minLength={8} value={form.password} onChange={(e) => set('password', e.target.value)} /></label>
        <label className="mt-3 block text-sm">Confirm Password<input type="password" className="mt-1 w-full rounded-md border px-3 py-2" required minLength={8} value={form.confirmPassword} onChange={(e) => set('confirmPassword', e.target.value)} /></label>
        <Button type="submit" className="mt-5 w-full" disabled={submitting}>{submitting ? 'Creating…' : 'Create student account'}</Button>
        <p className="mt-4 text-sm text-[var(--color-muted)]">
          <Link className="underline" to="/register">Back</Link> · <Link className="underline" to="/login">Sign in</Link>
        </p>
      </form>
    </div>
  );
}
