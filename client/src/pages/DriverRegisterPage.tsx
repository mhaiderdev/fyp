import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { CnicInput } from '../components/ui/CnicInput';
import { Notification } from '../components/ui/Notification';
import { useAuth } from '../context/AuthContext';
import { ApiError, apiRequest } from '../services/apiClient';
import type { AuthResponse } from '../types/auth';
import { isValidCnic } from '../utils/cnic';
import { isAlphabetName, joinFullName, sanitizeAlphabetInput } from '../utils/name';
import { isValidPkPhone, phoneHint, sanitizePhoneInput } from '../utils/phone';
import { isValidPunjabPlate, plateHint, sanitizePunjabPlateInput } from '../utils/plate';

export function DriverRegisterPage() {
  const navigate = useNavigate();
  const auth = useAuth();
  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    cnic: '',
    phone: '',
    busName: '',
    busPlateNumber: '',
    seatCapacity: '',
    password: '',
    confirmPassword: '',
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
    if (Object.values(form).some((v) => !v.trim())) {
      setError('Please fill every required field.');
      return;
    }
    if (!isAlphabetName(form.firstName) || !isAlphabetName(form.lastName)) {
      setError('First and last name may only contain letters (A–Z / a–z).');
      return;
    }
    const email = form.email.trim().toLowerCase();
    if (!email.endsWith('@lgu.edu.pk')) {
      setError('Email must end with @lgu.edu.pk');
      return;
    }
    if (!isValidPkPhone(form.phone)) {
      setError(`Phone invalid. ${phoneHint()}`);
      return;
    }
    if (!isValidCnic(form.cnic)) {
      setError('CNIC must be in format 35201-8337506-3.');
      return;
    }
    if (!isValidPunjabPlate(form.busPlateNumber)) {
      setError(`Bus plate invalid. ${plateHint()}`);
      return;
    }
    const seatCapacity = Number(form.seatCapacity);
    if (!Number.isInteger(seatCapacity) || seatCapacity < 1 || seatCapacity > 120) {
      setError('Seat capacity must be a whole number between 1 and 120.');
      return;
    }
    if (form.password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (form.password !== form.confirmPassword) {
      setError('Password and confirm password must match.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await apiRequest<AuthResponse>('/auth/register/driver', {
        method: 'POST',
        body: {
          name: joinFullName(form.firstName, form.lastName),
          email,
          cnic: form.cnic,
          phone: form.phone,
          busName: form.busName,
          busPlateNumber: form.busPlateNumber,
          seatCapacity,
          password: form.password,
          confirmPassword: form.confirmPassword,
        },
      });
      auth.applySession(res);
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Registration failed');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-10">
      <form onSubmit={onSubmit} className="form-card w-full max-w-md animate-fade-up rounded-2xl border bg-white p-6 shadow-sm">
        <h1 className="text-3xl text-[var(--color-primary)]">Driver registration</h1>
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
        <label className="mt-3 block text-sm">
          Email
          <input
            className="mt-1 w-full rounded-md border px-3 py-2"
            type="email"
            required
            placeholder="name@lgu.edu.pk"
            value={form.email}
            onChange={(e) => set('email', e.target.value)}
          />
        </label>
        <label className="mt-3 block text-sm">
          CNIC / National ID
          <CnicInput required value={form.cnic} onChange={(value) => set('cnic', value)} />
        </label>
        <label className="mt-3 block text-sm">
          Phone Number
          <input
            className="mt-1 w-full rounded-md border px-3 py-2"
            required
            inputMode="numeric"
            pattern="(0\d{10}|92\d{10})"
            title={phoneHint()}
            placeholder="03084456467 or 923084456467"
            value={form.phone}
            onChange={(e) => set('phone', sanitizePhoneInput(e.target.value))}
          />
        </label>
        <label className="mt-3 block text-sm">Bus Name<input className="mt-1 w-full rounded-md border px-3 py-2" required value={form.busName} onChange={(e) => set('busName', e.target.value)} /></label>
        <label className="mt-3 block text-sm">
          Bus License Plate Number
          <input
            className="mt-1 w-full rounded-md border px-3 py-2 uppercase tracking-wide"
            required
            autoComplete="off"
            spellCheck={false}
            maxLength={11}
            pattern="[A-Z]{3}-\d{2}-\d{4}"
            title={plateHint()}
            placeholder="LEA-22-1234"
            value={form.busPlateNumber}
            onChange={(e) => set('busPlateNumber', sanitizePunjabPlateInput(e.target.value))}
          />
          <span className="mt-1 block text-xs text-[var(--color-muted)]">{plateHint()}</span>
        </label>
        <label className="mt-3 block text-sm">Maximum Available Seat Capacity<input className="mt-1 w-full rounded-md border px-3 py-2" type="number" min={1} max={120} required value={form.seatCapacity} onChange={(e) => set('seatCapacity', e.target.value)} /></label>
        <label className="mt-3 block text-sm">Password<input className="mt-1 w-full rounded-md border px-3 py-2" type="password" required minLength={8} value={form.password} onChange={(e) => set('password', e.target.value)} /></label>
        <label className="mt-3 block text-sm">Confirm Password<input className="mt-1 w-full rounded-md border px-3 py-2" type="password" required minLength={8} value={form.confirmPassword} onChange={(e) => set('confirmPassword', e.target.value)} /></label>
        <Button type="submit" className="mt-5 w-full" disabled={submitting}>{submitting ? 'Submitting…' : 'Register driver'}</Button>
        <p className="mt-4 text-sm text-[var(--color-muted)]">
          <Link className="underline" to="/register">Back</Link> · <Link className="underline" to="/login">Sign in</Link>
        </p>
      </form>
    </div>
  );
}
