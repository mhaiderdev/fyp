import { useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { Button } from '../components/ui/Button';
import { DataTable } from '../components/ui/DataTable';
import { Notification } from '../components/ui/Notification';
import { Spinner } from '../components/ui/Spinner';
import { StatusBadge } from '../components/ui/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { ApiError, apiRequest } from '../services/apiClient';
import { transportApi } from '../services/transportApi';
import { formatCnic } from '../utils/cnic';
import { isAlphabetName, joinFullName, sanitizeAlphabetInput } from '../utils/name';
import { isValidPkPhone, phoneHint, sanitizePhoneInput } from '../utils/phone';
import { isValidRollNumber, rollNumberHint, sanitizeRollInput } from '../utils/rollNumber';
import { buildTripQrPayload } from '../utils/qrToken';

function formatDateTime(value?: string | Date | null) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-PK', { timeZone: 'Asia/Karachi' });
}

export function MyFeesPage() {
  const [fees, setFees] = useState<any[]>([]);
  const [gateway, setGateway] = useState(false);
  const [card, setCard] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [stopQuery, setStopQuery] = useState('');
  const [stopResults, setStopResults] = useState<any[]>([]);
  const [searchingStops, setSearchingStops] = useState(false);
  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    guardianFirstName: '',
    guardianLastName: '',
    guardianAddress: '',
    studentAddress: '',
    studentPhone: '',
    guardianPhone: '',
    rollNumber: '',
    routeId: '',
    selectedStopName: '',
  });

  async function load() {
    try {
      const [feeData, c] = await Promise.all([transportApi.myFees(), transportApi.boardingCard()]);
      setFees(feeData.fees);
      setGateway(feeData.paymentGatewayConfigured);
      setCard(c);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load fees');
    }
  }

  useEffect(() => {
    void load();
  }, []);

  useEffect(() => {
    const q = stopQuery.trim();
    if (q.length < 2) {
      setStopResults([]);
      return;
    }
    const timer = window.setTimeout(() => {
      setSearchingStops(true);
      void transportApi
        .searchStops(q)
        .then((data) => setStopResults(data.results || []))
        .catch(() => setStopResults([]))
        .finally(() => setSearchingStops(false));
    }, 250);
    return () => window.clearTimeout(timer);
  }, [stopQuery]);

  async function apply(e: FormEvent) {
    e.preventDefault();
    if (
      !isAlphabetName(form.firstName) ||
      !isAlphabetName(form.lastName) ||
      !isAlphabetName(form.guardianFirstName) ||
      !isAlphabetName(form.guardianLastName)
    ) {
      setError('First and last names may only contain letters (A–Z / a–z).');
      return;
    }
    if (!isValidPkPhone(form.studentPhone) || !isValidPkPhone(form.guardianPhone)) {
      setError(`Phone invalid. ${phoneHint()}`);
      return;
    }
    if (!isValidRollNumber(form.rollNumber)) {
      setError(`Roll number invalid. ${rollNumberHint()}`);
      return;
    }
    if (!form.routeId || !form.selectedStopName) {
      setError('Type your stop name, then select a matching route from the list.');
      return;
    }
    try {
      await transportApi.applyBoardingCard({
        fullName: joinFullName(form.firstName, form.lastName),
        guardianName: joinFullName(form.guardianFirstName, form.guardianLastName),
        guardianAddress: form.guardianAddress,
        studentAddress: form.studentAddress,
        studentPhone: form.studentPhone,
        guardianPhone: form.guardianPhone,
        rollNumber: form.rollNumber,
        routeId: form.routeId,
        selectedStopName: form.selectedStopName,
      });
      setMessage('Application submitted. Fee voucher + challan generated — print and pay at Accounts.');
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Application failed');
    }
  }

  async function generateNextChallan() {
    try {
      setError(null);
      const data = await transportApi.generateNextMonthChallan();
      setCard(data);
      setMessage(
        'Next month challan generated from your saved details. Pay it, then open Boarding to generate the renewed pass.',
      );
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not generate next month challan');
    }
  }

  function printChallan() {
    window.print();
  }

  const challan = card?.challan;
  const validity = card?.validity;
  const challanHistory: any[] = Array.isArray(card?.challanHistory) ? card.challanHistory : [];
  const canGenerate = Boolean(card?.canGenerate);
  const canGenerateNextChallan = Boolean(card?.canGenerateNextChallan);
  const hasApplication = Boolean(card?.fee);
  const pass = card?.pass;

  return (
    <div className="w-full min-w-0 space-y-6 animate-fade-up">
      <div className="print:hidden flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-3xl">My fees</h2>
          <p className="mt-1 text-sm text-[var(--color-muted)]">
            Transport fee voucher, challan, paid history. Boarding pass + QR scan live under Boarding.
          </p>
        </div>
        <Link to="/boarding">
          <Button variant="secondary">Open boarding pass / scan</Button>
        </Link>
      </div>

      {!gateway ? (
        <div className="print:hidden">
          <Notification
            tone="info"
            title="Manual fee management"
            message="Online payment gateway is not configured. Status changes are applied by authorized staff (Accounts)."
          />
        </div>
      ) : null}
      {error ? (
        <div className="print:hidden">
          <Notification tone="error" title="Error" message={error} />
        </div>
      ) : null}
      {message ? (
        <div className="print:hidden">
          <Notification tone="success" title="Updated" message={message} />
        </div>
      ) : null}
      {canGenerate ? (
        <div className="print:hidden">
          <Notification
            tone="info"
            title="Challan Paid — generate boarding pass"
            message="Open Boarding and tap Generate boarding pass to issue / renew your digital pass."
          />
        </div>
      ) : null}

      {!hasApplication ? (
        <form
          onSubmit={apply}
          className="form-card grid w-full min-w-0 gap-3 rounded-xl border bg-white p-5 md:grid-cols-2 print:hidden"
        >
          <h3 className="col-span-full text-xl">Apply for transport / boarding fee</h3>
          <input
            className="min-w-0 w-full rounded-md border px-3 py-2"
            placeholder="First name (letters only)"
            required
            pattern="[A-Za-z]+"
            title="Letters only (A–Z / a–z)"
            value={form.firstName}
            onChange={(e) => setForm({ ...form, firstName: sanitizeAlphabetInput(e.target.value) })}
          />
          <input
            className="min-w-0 w-full rounded-md border px-3 py-2"
            placeholder="Last name (letters only)"
            required
            pattern="[A-Za-z]+"
            title="Letters only (A–Z / a–z)"
            value={form.lastName}
            onChange={(e) => setForm({ ...form, lastName: sanitizeAlphabetInput(e.target.value) })}
          />
          <input
            className="min-w-0 w-full rounded-md border px-3 py-2"
            placeholder="Guardian first name (letters only)"
            required
            pattern="[A-Za-z]+"
            title="Letters only (A–Z / a–z)"
            value={form.guardianFirstName}
            onChange={(e) =>
              setForm({ ...form, guardianFirstName: sanitizeAlphabetInput(e.target.value) })
            }
          />
          <input
            className="min-w-0 w-full rounded-md border px-3 py-2"
            placeholder="Guardian last name (letters only)"
            required
            pattern="[A-Za-z]+"
            title="Letters only (A–Z / a–z)"
            value={form.guardianLastName}
            onChange={(e) =>
              setForm({ ...form, guardianLastName: sanitizeAlphabetInput(e.target.value) })
            }
          />
          <input
            className="min-w-0 w-full rounded-md border px-3 py-2"
            placeholder="Guardian's Address"
            required
            value={form.guardianAddress}
            onChange={(e) => setForm({ ...form, guardianAddress: e.target.value })}
          />
          <input
            className="min-w-0 w-full rounded-md border px-3 py-2"
            placeholder="Student's Address"
            required
            value={form.studentAddress}
            onChange={(e) => setForm({ ...form, studentAddress: e.target.value })}
          />
          <input
            className="min-w-0 w-full rounded-md border px-3 py-2"
            placeholder="Student phone e.g. 03084456467"
            required
            inputMode="numeric"
            pattern="(0\d{10}|92\d{10})"
            title={phoneHint()}
            value={form.studentPhone}
            onChange={(e) => setForm({ ...form, studentPhone: sanitizePhoneInput(e.target.value) })}
          />
          <input
            className="min-w-0 w-full rounded-md border px-3 py-2"
            placeholder="Guardian phone e.g. 923084456467"
            required
            inputMode="numeric"
            pattern="(0\d{10}|92\d{10})"
            title={phoneHint()}
            value={form.guardianPhone}
            onChange={(e) => setForm({ ...form, guardianPhone: sanitizePhoneInput(e.target.value) })}
          />
          <input
            className="min-w-0 w-full rounded-md border px-3 py-2"
            placeholder="Roll e.g. SP-23/BSCS/070"
            required
            pattern="[A-Za-z]{2,}-\d{2}/[A-Za-z]{2,}/\d{3}"
            title={rollNumberHint()}
            value={form.rollNumber}
            onChange={(e) => setForm({ ...form, rollNumber: sanitizeRollInput(e.target.value) })}
          />
          <label className="col-span-full text-sm">
            Your stop name
            <input
              className="mt-1 min-w-0 w-full rounded-md border px-3 py-2"
              placeholder="Type stop e.g. UET, Kalma Chowk, Firdous Market"
              required
              value={stopQuery}
              onChange={(e) => {
                setStopQuery(e.target.value);
                setForm((prev) => ({ ...prev, routeId: '', selectedStopName: '' }));
              }}
            />
          </label>
          <div className="col-span-full rounded-lg border bg-slate-50 p-3">
            <p className="text-sm font-medium">
              Matching routes {searchingStops ? '(searching…)' : `(${stopResults.length})`}
            </p>
            {!stopResults.length && stopQuery.trim().length >= 2 && !searchingStops ? (
              <p className="mt-2 text-sm text-[var(--color-muted)]">No routes found for that stop.</p>
            ) : null}
            <div className="mt-2 space-y-2">
              {stopResults.map((r) => (
                <button
                  key={r._id}
                  type="button"
                  className={`w-full rounded-md border px-3 py-2 text-left text-sm ${
                    form.routeId === r._id ? 'border-[var(--color-primary)] bg-white' : 'bg-white'
                  }`}
                  onClick={() =>
                    setForm((prev) => ({
                      ...prev,
                      routeId: r._id,
                      selectedStopName: r.matchedStops?.[0]?.name || stopQuery.trim(),
                    }))
                  }
                >
                  <span className="font-semibold">{r.code}</span> — {r.name}
                  <span className="block text-[var(--color-muted)]">
                    Stop match: {(r.matchedStops || []).map((s: any) => s.name).join(', ')}
                  </span>
                  <span className="block text-[var(--color-muted)]">
                    Seats left: {r.available} · Fare Rs {r.fare}
                  </span>
                </button>
              ))}
            </div>
          </div>
          <Button type="submit" className="col-span-full">
            Submit application
          </Button>
        </form>
      ) : null}

      {validity?.note ? (
        <div className="print:hidden">
          <Notification
            tone={validity.expired ? 'error' : 'info'}
            title={validity.expired ? 'Pass expired' : '1-month pass validity'}
            message={validity.note}
          />
        </div>
      ) : null}

      {card?.fee ? (
        <div className="w-full min-w-0 rounded-xl border bg-white p-5 print:hidden">
          <h3 className="text-xl">Fee voucher</h3>
          <dl className="mt-3 grid gap-2 text-sm md:grid-cols-2">
            <div>
              <dt className="text-[var(--color-muted)]">Voucher code</dt>
              <dd className="font-semibold">{card.fee.voucherCode || '—'}</dd>
            </div>
            <div>
              <dt className="text-[var(--color-muted)]">Challan no.</dt>
              <dd className="font-semibold">{card.fee.challanNo || challan?.challanNo || '—'}</dd>
            </div>
            <div>
              <dt className="text-[var(--color-muted)]">Amount to pay</dt>
              <dd className="font-semibold text-emerald-800">
                Rs {Number(card.fee.amount || 0).toLocaleString('en-PK')} {card.fee.currency || 'PKR'}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--color-muted)]">Status</dt>
              <dd>
                <StatusBadge label={card.status} tone={canGenerate || pass ? 'success' : 'warning'} />
              </dd>
            </div>
            <div>
              <dt className="text-[var(--color-muted)]">Issued date & time</dt>
              <dd>{formatDateTime(card.fee.issuedAt || card.fee.createdAt || challan?.issuedAt)}</dd>
            </div>
            <div>
              <dt className="text-[var(--color-muted)]">Due date</dt>
              <dd>{formatDateTime(card.fee.dueDate || challan?.dueDate)}</dd>
            </div>
            <div>
              <dt className="text-[var(--color-muted)]">Paid at</dt>
              <dd>{formatDateTime(card.fee.paidAt || validity?.paidAt)}</dd>
            </div>
            <div>
              <dt className="text-[var(--color-muted)]">Pass valid until</dt>
              <dd>{formatDateTime(card.fee.validUntil || validity?.validUntil)}</dd>
            </div>
          </dl>
          <p className="mt-2 break-words text-sm text-[var(--color-muted)]">{card.fee.notes}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="secondary" onClick={printChallan}>
              Print / save challan
            </Button>
            {canGenerateNextChallan ? (
              <Button variant="secondary" onClick={() => void generateNextChallan()}>
                Generate next month challan
              </Button>
            ) : null}
            {canGenerate ? (
              <Link to="/boarding">
                <Button>Generate boarding pass</Button>
              </Link>
            ) : null}
          </div>
        </div>
      ) : null}

      {challan ? (
        <article id="fee-challan" className="w-full min-w-0 rounded-xl border-2 border-slate-800 bg-white p-5 print:border-0">
          <header className="border-b border-slate-800 pb-3 text-center">
            <p className="text-xs uppercase tracking-wide text-slate-600">{challan.university}</p>
            <h3 className="text-2xl font-bold">{challan.title}</h3>
            <p className="mt-1 text-sm text-slate-600">Accounts Office · Transport Fee</p>
          </header>
          <div className="mt-4 grid gap-3 text-sm md:grid-cols-3">
            <div>
              <p className="text-slate-500">Challan No.</p>
              <p className="font-semibold">{challan.challanNo}</p>
            </div>
            <div>
              <p className="text-slate-500">Issued date</p>
              <p className="font-semibold">{challan.issuedDate}</p>
            </div>
            <div>
              <p className="text-slate-500">Issued time</p>
              <p className="font-semibold">{challan.issuedTime}</p>
            </div>
            <div>
              <p className="text-slate-500">Due date</p>
              <p className="font-semibold">{challan.dueDateLabel}</p>
            </div>
            <div>
              <p className="text-slate-500">Voucher</p>
              <p className="font-semibold">{challan.voucherCode}</p>
            </div>
            <div>
              <p className="text-slate-500">Status</p>
              <p className="font-semibold">{challan.status}</p>
            </div>
          </div>
          <section className="mt-5 grid gap-4 md:grid-cols-2">
            <div className="rounded-lg border p-3">
              <h4 className="font-semibold">Student details</h4>
              <dl className="mt-2 space-y-1 text-sm">
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-500">Full name</dt>
                  <dd>{challan.student.fullName}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-500">Roll / ID</dt>
                  <dd>{challan.student.rollNumber}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-500">CNIC / ID card</dt>
                  <dd>{challan.student.cnic}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-500">Phone</dt>
                  <dd>{challan.student.phone}</dd>
                </div>
              </dl>
            </div>
            <div className="rounded-lg border p-3">
              <h4 className="font-semibold">Guardian details</h4>
              <dl className="mt-2 space-y-1 text-sm">
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-500">Name</dt>
                  <dd>{challan.guardian.name}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-500">Phone / WhatsApp</dt>
                  <dd>{challan.guardian.phone}</dd>
                </div>
              </dl>
              <h4 className="mt-4 font-semibold">Route</h4>
              <dl className="mt-2 space-y-1 text-sm">
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-500">Route</dt>
                  <dd>
                    {challan.route.code} · {challan.route.name}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-500">Stop</dt>
                  <dd>{challan.route.stop}</dd>
                </div>
              </dl>
            </div>
          </section>
          <section className="mt-5 rounded-lg border-2 border-dashed border-emerald-700 bg-emerald-50 p-4">
            <p className="text-sm text-emerald-900">Amount to deposit (payment)</p>
            <p className="text-3xl font-bold text-emerald-900">
              Rs {Number(challan.amount || 0).toLocaleString('en-PK')} {challan.currency}
            </p>
            <p className="mt-1 text-sm text-emerald-800">{challan.amountInWords}</p>
          </section>
          <p className="mt-4 text-xs text-slate-600">{challan.paymentInstructions}</p>
          <div className="mt-4 print:hidden">
            <Button variant="secondary" onClick={printChallan}>
              Print challan
            </Button>
          </div>
        </article>
      ) : null}

      {challanHistory.length > 0 ? (
        <div className="w-full min-w-0 rounded-xl border bg-white p-5 print:hidden">
          <h3 className="text-xl">Previous challans & paid history</h3>
          <p className="mt-1 text-sm text-[var(--color-muted)]">
            Issued, submitted/paid, and pass expire for each month.
          </p>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b bg-slate-50 text-[var(--color-muted)]">
                  <th className="px-3 py-2 font-medium">Challan</th>
                  <th className="px-3 py-2 font-medium">Period</th>
                  <th className="px-3 py-2 font-medium">Issued</th>
                  <th className="px-3 py-2 font-medium">Submitted / Paid</th>
                  <th className="px-3 py-2 font-medium">Pass expire</th>
                  <th className="px-3 py-2 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {challanHistory.map((row) => (
                  <tr key={row.id} className={`border-b ${row.isCurrent ? 'bg-emerald-50/60' : ''}`}>
                    <td className="px-3 py-2">
                      <span className="font-medium">{row.challanNo}</span>
                      {row.isCurrent ? <span className="ml-2 text-xs text-emerald-700">(current)</span> : null}
                      <span className="mt-0.5 block text-xs text-[var(--color-muted)]">
                        Rs {Number(row.amount || 0).toLocaleString('en-PK')}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-xs">{row.period}</td>
                    <td className="px-3 py-2">{formatDateTime(row.issuedAt)}</td>
                    <td className="px-3 py-2">{formatDateTime(row.submittedAt || row.paidAt)}</td>
                    <td className="px-3 py-2 font-medium text-rose-700">{formatDateTime(row.passExpireAt)}</td>
                    <td className="px-3 py-2">
                      <StatusBadge
                        label={row.status}
                        tone={
                          row.status === 'PAID' || row.status === 'WAIVED'
                            ? 'success'
                            : row.status === 'OVERDUE'
                              ? 'danger'
                              : 'warning'
                        }
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      <div className="print:hidden rounded-xl border bg-white p-5">
        <h3 className="text-xl">All fee records</h3>
        <div className="mt-3">
          <DataTable
            rows={fees}
            getRowId={(f) => f._id}
            emptyMessage="No fee records for your account."
            columns={[
              { key: 'period', header: 'Period', render: (f) => f.period },
              { key: 'amount', header: 'Amount', render: (f) => `${f.amount} ${f.currency}` },
              {
                key: 'status',
                header: 'Status',
                render: (f) => (
                  <StatusBadge
                    label={f.status}
                    tone={f.status === 'PAID' || f.status === 'WAIVED' ? 'success' : 'warning'}
                  />
                ),
              },
            ]}
          />
        </div>
      </div>
    </div>
  );
}

export function FeesManagePage() {
  const [fees, setFees] = useState<any[]>([]);
  const [passengers, setPassengers] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ userId: '', period: 'FALL-2026', amount: 15000, status: 'PENDING' });

  async function load() {
    try {
      const [feeData, users] = await Promise.all([
        transportApi.fees(),
        apiRequest<{ users: any[] }>('/auth/users'),
      ]);
      setFees(feeData.fees);
      setPassengers(users.users.filter((u) => u.role === 'STUDENT_STAFF'));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed');
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    try {
      await transportApi.createFee(form);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed');
    }
  }

  return (
    <div className="space-y-6">
      <h2 className="text-3xl">Fee management</h2>
      <Notification tone="info" title="Manual records" message="Online payment gateway is not configured. Status changes are audited and marked as manually managed." />
      {error ? <Notification tone="error" title="Error" message={error} /> : null}
      <form onSubmit={onCreate} className="grid gap-3 rounded-xl border bg-white p-5 md:grid-cols-4">
        <select className="rounded-md border px-3 py-2" required value={form.userId} onChange={(e) => setForm({ ...form, userId: e.target.value })}>
          <option value="">Passenger</option>
          {passengers.map((u) => (
            <option key={u.id} value={u.id}>{u.name} ({u.email})</option>
          ))}
        </select>
        <input className="rounded-md border px-3 py-2" placeholder="Period" required value={form.period} onChange={(e) => setForm({ ...form, period: e.target.value })} />
        <input className="rounded-md border px-3 py-2" type="number" value={form.amount} onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })} />
        <Button type="submit">Upsert fee</Button>
      </form>
      <DataTable
        rows={fees}
        getRowId={(f) => f._id}
        columns={[
          { key: 'user', header: 'Passenger', render: (f) => f.userId?.name || f.userId },
          { key: 'period', header: 'Period', render: (f) => f.period },
          { key: 'amount', header: 'Amount', render: (f) => `${f.amount} ${f.currency}` },
          { key: 'status', header: 'Status', render: (f) => <StatusBadge label={f.status} tone="info" /> },
          {
            key: 'a',
            header: '',
            render: (f) => (
              <Button variant="secondary" onClick={() => void transportApi.feeStatus(f._id, { status: 'PAID', paymentReference: 'MANUAL' }).then(load)}>
                Mark paid
              </Button>
            ),
          },
        ]}
      />
    </div>
  );
}

export { BoardingPage, BoardingGoPage } from './BoardingPage';

export function DriverScanPage() {
  const [trips, setTrips] = useState<any[]>([]);
  const [tripId, setTripId] = useState('');
  const [token, setToken] = useState('');
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void transportApi.trips().then((d) => {
      const boardable = d.trips.filter((t: any) => t.state === 'SCHEDULED' || t.state === 'IN_PROGRESS');
      setTrips(boardable);
      const active = boardable.find((t: any) => t.state === 'IN_PROGRESS') || boardable[0];
      if (active) setTripId(active._id);
    });
  }, []);

  async function verify() {
    try {
      const res = await transportApi.verifyBoarding({ tripId, token: token.trim() });
      setResult(res);
      setError(null);
      setToken('');
    } catch (err) {
      setResult(null);
      setError(err instanceof ApiError ? err.message : 'Verification failed');
    }
  }

  return (
    <div className="space-y-6">
      <h2 className="text-3xl">Verify boarding</h2>
      <Notification tone="info" title="Manual fallback" message="Paste the boarding token if camera scanning is unavailable. Capacity and eligibility are enforced by the server." />
      {error ? <Notification tone="error" title="Rejected" message={error} /> : null}
      {result ? (
        <Notification
          tone="success"
          title="Accepted"
          message={`Passenger count ${result.passengerCount}/${result.capacity}`}
        />
      ) : null}
      <div className="grid gap-3 max-w-xl">
        <select className="rounded-md border px-3 py-2" value={tripId} onChange={(e) => setTripId(e.target.value)}>
          <option value="">Trip</option>
          {trips.map((t) => <option key={t._id} value={t._id}>{t.code} ({t.state})</option>)}
        </select>
        <textarea className="rounded-md border px-3 py-2" rows={3} placeholder="Boarding token" value={token} onChange={(e) => setToken(e.target.value)} />
        <Button disabled={!tripId || !token.trim()} onClick={() => void verify()}>Verify</Button>
      </div>
    </div>
  );
}

export function ChatbotPage() {
  const auth = useAuth();
  const isAdmin = auth.user?.role === 'SYSTEM_ADMIN' || auth.user?.role === 'TRANSPORT_MANAGER';
  const suggestions = isAdmin
    ? ['List buses', 'Show routes', 'Running trips', 'Drivers', 'Fee summary']
    : [
        'My profile',
        'My fees',
        'My route and stop',
        'My driver',
        'When is my bus / ETA',
        'How does boarding QR work?',
      ];
  const [message, setMessage] = useState(suggestions[0]);
  const [result, setResult] = useState<{
    q: string;
    a: string;
    mode?: string;
    sources?: Array<{ title: string; excerpt: string; score?: number }>;
    retriever?: string;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function ask(text?: string) {
    const q = (text ?? message).trim();
    if (!q) return;
    setMessage(q);
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const res = await transportApi.chat(q);
      setResult({
        q,
        a: res.answer,
        mode: res.mode,
        sources: res.sources,
        retriever: (res as { retriever?: string }).retriever,
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Assistant request failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-3xl">Transport assistant</h2>
        <p className="mt-1 text-sm text-[var(--color-muted)]">
          Ask in English. Hybrid RAG retrieves approved knowledge (TF-IDF) and merges live MongoDB
          answers for your role
          {isAdmin
            ? ' (fleet, routes, drivers, running trips — not other students’ private records)'
            : ' (your profile, fees, route, driver name/bus plate, ETA only)'}.
        </p>
      </div>
      <Notification
        tone="info"
        title="Hybrid RAG assistant"
        message="Retriever: TF-IDF + cosine similarity over campus-bus docs (ML service). Live facts still come from MongoDB. No external ChatGPT/OpenAI key is required."
      />
      {error ? <Notification tone="error" title="Error" message={error} /> : null}
      <div className="flex flex-wrap gap-2">
        {suggestions.map((s) => (
          <Button key={s} variant="secondary" disabled={loading} onClick={() => void ask(s)}>
            {s}
          </Button>
        ))}
      </div>
      <div className="space-y-3 rounded-xl border bg-white p-5">
        <textarea
          className="w-full rounded-md border px-3 py-2"
          rows={3}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Type your question in English…"
        />
        <Button onClick={() => void ask()} disabled={loading || !message.trim()}>
          {loading ? 'Looking up live data…' : 'Ask'}
        </Button>
        {result ? (
          <div className="space-y-2 rounded-lg border bg-slate-50 p-3 text-sm">
            <p className="font-medium text-[var(--color-primary)]">You: {result.q}</p>
            <p className="whitespace-pre-wrap">{result.a}</p>
            {result.mode ? (
              <p className="text-xs text-[var(--color-muted)]">
                Mode: {result.mode}
                {result.retriever ? ` · ${result.retriever}` : ''}
              </p>
            ) : null}
            {result.sources?.length ? (
              <div className="space-y-1 border-t pt-2 text-xs text-[var(--color-muted)]">
                <p className="font-medium text-[var(--color-ink)]">Sources</p>
                {result.sources.map((s) => (
                  <p key={`${s.title}-${s.excerpt}`}>
                    {s.title}
                    {typeof s.score === 'number' ? ` (score ${s.score.toFixed(2)})` : ''}
                    {s.excerpt ? ` — ${s.excerpt}` : ''}
                  </p>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function NotificationsPage() {
  const [items, setItems] = useState<any[]>([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    try {
      const data = await transportApi.notifications();
      setItems(data.notifications);
      setUnread(data.unreadCount);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load notifications');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-3xl">Notifications ({unread} unread)</h2>
        <Button variant="secondary" disabled={loading || items.length === 0} onClick={() => void transportApi.readAllNotifications().then(load)}>
          Mark all read
        </Button>
      </div>
      {error ? <Notification tone="error" title="Error" message={error} /> : null}
      <div className="space-y-3">
        {loading ? <Spinner label="Loading alerts…" /> : null}
        {!loading
          ? items.map((n) => (
              <article key={n._id} className="rounded-xl border bg-white p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-medium">{n.title}</h3>
                    <p className="mt-1 text-sm text-[var(--color-muted)]">{n.message}</p>
                    <p className="mt-2 text-xs text-[var(--color-muted)]">{new Date(n.createdAt).toLocaleString()}</p>
                  </div>
                  {!n.readAt ? (
                    <Button variant="ghost" onClick={() => void transportApi.readNotification(n._id).then(load)}>
                      Mark read
                    </Button>
                  ) : (
                    <StatusBadge label="Read" tone="neutral" />
                  )}
                </div>
              </article>
            ))
          : null}
        {!loading && items.length === 0 ? (
          <Notification tone="info" title="No alerts yet" message="Trip, boarding, fee, and deviation events will appear here for your account." />
        ) : null}
      </div>
    </div>
  );
}

export function IncidentsPage() {
  const [incidents, setIncidents] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    try {
      setIncidents((await transportApi.incidents()).incidents);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed');
    }
  }

  useEffect(() => {
    void load();
  }, []);

  return (
    <div className="space-y-6">
      <h2 className="text-3xl">Route deviations</h2>
      {error ? <Notification tone="error" title="Error" message={error} /> : null}
      <DataTable
        rows={incidents}
        getRowId={(i) => i._id}
        emptyMessage="No deviation incidents."
        columns={[
          { key: 'trip', header: 'Trip', render: (i) => String(i.tripId) },
          { key: 'dist', header: 'Distance (m)', render: (i) => i.distanceMeters },
          { key: 'status', header: 'Status', render: (i) => <StatusBadge label={i.status} tone={i.status === 'OPEN' ? 'warning' : 'success'} /> },
          {
            key: 'a',
            header: '',
            render: (i) =>
              i.status === 'OPEN' ? (
                <Button variant="secondary" onClick={() => void transportApi.resolveIncident(i._id, 'Manager reviewed').then(load)}>
                  Resolve
                </Button>
              ) : null,
          },
        ]}
      />
    </div>
  );
}

export function SettingsPage() {
  const [settings, setSettings] = useState<any>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [wa, setWa] = useState<{
    status?: string;
    ready?: boolean;
    qrDataUrl?: string | null;
    detail?: string;
    webEnabled?: boolean;
  } | null>(null);

  async function loadWhatsApp() {
    try {
      setWa(await transportApi.whatsappStatus());
    } catch {
      setWa(null);
    }
  }

  useEffect(() => {
    void transportApi.settings().then((d) => setSettings(d.settings));
    void loadWhatsApp();
    const t = window.setInterval(() => void loadWhatsApp(), 4000);
    return () => window.clearInterval(t);
  }, []);

  if (!settings) return <Spinner />;

  return (
    <div className="space-y-6">
      <h2 className="text-3xl">System settings</h2>
      {message ? <Notification tone="success" title="Saved" message={message} /> : null}

      <div className="rounded-xl border bg-white p-5">
        <h3 className="text-xl">WhatsApp auto-alerts (guardians)</h3>
        <p className="mt-1 text-sm text-[var(--color-muted)]">
          Auto-send is <strong>ON by default</strong>. Every student QR scan sends locations to the guardian.
          Only turn OFF here if you want to stop alerts.
        </p>
        <label className="mt-3 flex items-center gap-2 text-sm font-medium">
          <input
            type="checkbox"
            checked={settings.guardianWhatsAppAutoSend !== false}
            onChange={(e) =>
              setSettings({ ...settings, guardianWhatsAppAutoSend: e.target.checked })
            }
          />
          Auto-send guardian WhatsApp on every QR scan (default ON)
        </label>
        <div className="mt-2">
          <Button
            onClick={() =>
              void transportApi.updateSettings(settings).then((d: { settings: any }) => {
                setSettings(d.settings);
                setMessage(
                  d.settings.guardianWhatsAppAutoSend !== false
                    ? 'Auto-send ON — guardian alerts will go on every scan.'
                    : 'Auto-send OFF — guardian WhatsApp alerts paused.',
                );
                void loadWhatsApp();
              })
            }
          >
            Save auto-send setting
          </Button>
        </div>
        {wa ? (
          <div className="mt-4 space-y-3 border-t pt-4">
            <StatusBadge
              label={
                settings.guardianWhatsAppAutoSend === false
                  ? 'Auto-send OFF (manual)'
                  : wa.ready
                    ? 'Linked · auto-send ON'
                    : wa.status === 'qr'
                      ? 'Scan QR once to link phone'
                      : wa.status || 'connecting…'
              }
              tone={
                settings.guardianWhatsAppAutoSend === false
                  ? 'warning'
                  : wa.ready
                    ? 'success'
                    : wa.status === 'qr'
                      ? 'warning'
                      : 'neutral'
              }
            />
            <p className="text-sm text-[var(--color-muted)]">{wa.detail}</p>
            {wa.qrDataUrl && settings.guardianWhatsAppAutoSend !== false ? (
              <div className="inline-flex flex-col items-center gap-2 rounded-lg border p-3">
                <img src={wa.qrDataUrl} alt="WhatsApp link QR" className="h-64 w-64" />
                <p className="max-w-xs text-center text-xs text-[var(--color-muted)]">
                  One-time: WhatsApp → Linked devices → Link a device → scan this QR
                </p>
              </div>
            ) : null}
            <Button
              variant="secondary"
              onClick={() =>
                void transportApi.whatsappReconnect().then(() => loadWhatsApp()).catch(() => undefined)
              }
            >
              Refresh / reconnect WhatsApp
            </Button>
          </div>
        ) : (
          <p className="mt-2 text-sm text-[var(--color-muted)]">Could not load WhatsApp status.</p>
        )}
      </div>

      <div className="grid gap-3 rounded-xl border bg-white p-5 md:grid-cols-2">
        {(
          [
            ['staleLocationSeconds', 'Stale GPS seconds'],
            ['onTimeToleranceMinutes', 'On-time tolerance (min)'],
            ['boardingTokenTtlMinutes', 'Boarding token TTL (min)'],
            ['locationMinIntervalSeconds', 'Min location interval (s)'],
          ] as const
        ).map(([key, label]) => (
          <label key={key} className="text-sm">
            <span className="mb-1 block">{label}</span>
            <input
              className="w-full rounded-md border px-3 py-2"
              type="number"
              value={settings[key]}
              onChange={(e) => setSettings({ ...settings, [key]: Number(e.target.value) })}
            />
          </label>
        ))}
        <Button
          onClick={() =>
            void transportApi.updateSettings(settings).then((d: { settings: any }) => {
              setSettings(d.settings);
              setMessage('Settings updated');
            })
          }
        >
          Save settings
        </Button>
      </div>
    </div>
  );
}

export function DriversPage() {
  const [drivers, setDrivers] = useState<any[]>([]);
  const [driverUsers, setDriverUsers] = useState<any[]>([]);
  const [routes, setRoutes] = useState<any[]>([]);
  const [form, setForm] = useState({ userId: '', licenseNumber: '', phone: '' });
  const [error, setError] = useState<string | null>(null);

  async function load() {
    const [d, users, r] = await Promise.all([
      transportApi.drivers(),
      apiRequest<{ users: any[] }>('/auth/users'),
      transportApi.routes(),
    ]);
    setDrivers(d.drivers);
    setDriverUsers(users.users.filter((u) => u.role === 'DRIVER'));
    setRoutes(r.routes.filter((x: any) => x.active));
  }

  useEffect(() => {
    void load().catch((err) => setError(err instanceof ApiError ? err.message : 'Failed'));
  }, []);

  return (
    <div className="space-y-6">
      <h2 className="text-3xl">Drivers</h2>
      {error ? <Notification tone="error" title="Error" message={error} /> : null}
      <form
        className="grid gap-3 rounded-xl border bg-white p-5 md:grid-cols-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (form.phone && !isValidPkPhone(form.phone)) {
            setError(`Phone invalid. ${phoneHint()}`);
            return;
          }
          void transportApi
            .createDriver(form)
            .then(load)
            .catch((err) => setError(err instanceof ApiError ? err.message : 'Failed'));
        }}
      >
        <select
          className="rounded-md border px-3 py-2"
          required
          value={form.userId}
          onChange={(e) => setForm({ ...form, userId: e.target.value })}
        >
          <option value="">Driver user account</option>
          {driverUsers.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name} ({u.email})
            </option>
          ))}
        </select>
        <input
          className="rounded-md border px-3 py-2"
          placeholder="License number"
          required
          value={form.licenseNumber}
          onChange={(e) => setForm({ ...form, licenseNumber: e.target.value })}
        />
        <input
          className="rounded-md border px-3 py-2"
          placeholder="Phone e.g. 03084456467"
          inputMode="numeric"
          pattern="(0\d{10}|92\d{10})"
          title={phoneHint()}
          value={form.phone}
          onChange={(e) => setForm({ ...form, phone: sanitizePhoneInput(e.target.value) })}
        />
        <Button type="submit">Link driver profile</Button>
      </form>
      <DataTable
        rows={drivers}
        getRowId={(d) => d._id}
        emptyMessage="No driver profiles yet. Create a DRIVER user, then link a profile."
        columns={[
          { key: 'name', header: 'Name', render: (d) => d.userId?.name || '—' },
          { key: 'email', header: 'Email', render: (d) => d.userId?.email || '—' },
          { key: 'license', header: 'License', render: (d) => d.licenseNumber },
          { key: 'plate', header: 'Bus plate', render: (d) => d.busRegistrationNumber || d.busId?.registrationNumber || '—' },
          { key: 'cnic', header: 'CNIC', render: (d) => formatCnic(d.cnic || d.userId?.cnic || '') || '—' },
          { key: 'phone', header: 'Phone', render: (d) => d.phone || '—' },
          { key: 'route', header: 'Route', render: (d) => d.assignedRouteId?.code || 'Unassigned' },
          { key: 'status', header: 'Account', render: (d) => <StatusBadge label={d.userId?.status || '—'} tone={d.userId?.status === 'ACTIVE' ? 'success' : 'warning'} /> },
          {
            key: 'assign',
            header: 'Assign route',
            render: (d) => (
              <select
                className="rounded-md border px-2 py-1 text-sm"
                defaultValue=""
                onChange={(e) => {
                  if (!e.target.value) return;
                  void transportApi.assignDriverRoute(d._id, e.target.value).then(load).catch((err) => setError(err.message));
                }}
              >
                <option value="">Select route</option>
                {routes.map((r: any) => (
                  <option key={r._id} value={r._id}>{r.code} — {r.name}</option>
                ))}
              </select>
            ),
          },
        ]}
      />
    </div>
  );
}

export function TripDetailPage() {
  const { id = '' } = useParams();
  const [trip, setTrip] = useState<any>(null);
  const [stops, setStops] = useState<any[]>([]);
  const [eta, setEta] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    void transportApi
      .trip(id)
      .then(async (d) => {
        setTrip(d.trip);
        setStops(d.stops);
        if (d.stops[0]) {
          try {
            setEta((await transportApi.eta(id, d.stops[0]._id)).eta);
          } catch {
            // ignore
          }
        }
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Failed'));
  }, [id]);

  if (error) return <Notification tone="error" title="Error" message={error} />;
  if (!trip) return <Spinner />;

  return (
    <div className="space-y-6">
      <h2 className="text-3xl">Trip {trip.code}</h2>
      <StatusBadge label={trip.state} tone="info" />
      <p className="text-[var(--color-muted)]">
        Pick {new Date(trip.scheduledDepartureAt).toLocaleString()} · Drop-off {new Date(trip.dropoffDepartureAt || trip.scheduledArrivalAt).toLocaleString()}
      </p>
      {trip.boardingQrToken ? (
        <div className="inline-flex flex-col items-center gap-2 rounded-xl border bg-white p-4">
          <QRCodeSVG value={buildTripQrPayload(trip.boardingQrToken)} size={180} level="M" includeMargin />
          <code className="max-w-xs break-all text-xs">{buildTripQrPayload(trip.boardingQrToken)}</code>
        </div>
      ) : null}
      {eta ? (
        <Notification
          tone={eta.source === 'fallback' ? 'info' : 'success'}
          title={`ETA to ${stops[0]?.name || 'next stop'}`}
          message={`${Math.round(eta.predicted_remaining_seconds / 60)} min · ${eta.status || eta.source} · model ${eta.model_id}${eta.warning ? ` · ${eta.warning}` : ''}`}
        />
      ) : null}
      <ul className="space-y-2 text-sm">
        {stops.map((s) => (
          <li key={s._id}>
            {s.sequence}. {s.name} ({s.latitude}, {s.longitude})
          </li>
        ))}
      </ul>
    </div>
  );
}
