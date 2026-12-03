import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Html5Qrcode } from 'html5-qrcode';
import { Button } from '../components/ui/Button';
import { Notification } from '../components/ui/Notification';
import { Spinner } from '../components/ui/Spinner';
import { ApiError } from '../services/apiClient';
import { transportApi } from '../services/transportApi';
import { decodeQrFromImage } from '../utils/decodeQrFromImage';
import { extractQrToken } from '../utils/qrToken';

function formatDateTime(value?: string | Date | null) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-PK', { timeZone: 'Asia/Karachi' });
}

const PENDING_QR_KEY = 'lgu_pending_boarding_qr';

/** Phone-camera entry: remount boarding with a fresh nonce so every re-scan verifies. */
export function BoardingGoPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  useEffect(() => {
    const token = extractQrToken(params.get('token') || '');
    if (token) {
      try {
        sessionStorage.setItem(PENDING_QR_KEY, token);
      } catch {
        // ignore
      }
    }
    const q = new URLSearchParams();
    if (token) q.set('token', token);
    q.set('n', String(Date.now()));
    navigate(`/boarding?${q.toString()}`, { replace: true });
  }, [params, navigate]);
  return <Spinner label="Opening boarding verify…" />;
}

export function BoardingPage() {
  const [searchParams] = useSearchParams();
  const [card, setCard] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [scanToken, setScanToken] = useState(() => extractQrToken(searchParams.get('token') || ''));
  const [cameraOn, setCameraOn] = useState(false);
  const [cameraHint, setCameraHint] = useState<string | null>(null);
  const [scanningPhoto, setScanningPhoto] = useState(false);
  const [verifyingScan, setVerifyingScan] = useState(false);
  const [lastCheckIn, setLastCheckIn] = useState<{
    scanCount: number;
    at: string;
    alreadyBoarded: boolean;
    tripCode?: string;
  } | null>(null);
  const [guardianWaUrl, setGuardianWaUrl] = useState<string | null>(null);
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const nativeCameraRef = useRef<HTMLInputElement | null>(null);
  const verifyLockRef = useRef(false);
  const verifyBoardingTokenRef = useRef<(raw: string) => Promise<void>>(async () => undefined);
  const lastAutoNonceRef = useRef<string | null>(null);

  function canUseLiveBrowserCamera() {
    return (
      window.isSecureContext ||
      window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1'
    );
  }

  function isMobileDevice() {
    return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  }

  async function load() {
    try {
      const c = await transportApi.boardingCard();
      setCard(c);
      const scan = c?.latestScan || c?.pass?.latestScan;
      if (scan?.lastScanAt || scan?.scanCount) {
        setLastCheckIn({
          scanCount: scan.scanCount || 1,
          at: scan.lastScanAt ? new Date(scan.lastScanAt).toLocaleTimeString() : '—',
          alreadyBoarded: (scan.scanCount || 1) > 1,
          tripCode: scan.tripCode,
        });
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load boarding data');
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function readStudentGpsQuick(): Promise<{ latitude?: number; longitude?: number }> {
    if (!navigator.geolocation) return {};
    return new Promise((resolve) => {
      let done = false;
      const finish = (coords: { latitude?: number; longitude?: number }) => {
        if (done) return;
        done = true;
        resolve(coords);
      };
      const timer = window.setTimeout(() => finish({}), 2500);
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          window.clearTimeout(timer);
          finish({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
        },
        () => {
          window.clearTimeout(timer);
          finish({});
        },
        { enableHighAccuracy: false, timeout: 2200, maximumAge: 60_000 },
      );
    });
  }

  async function verifyBoardingToken(rawToken: string) {
    const extracted = extractQrToken(rawToken);
    if (!extracted) {
      setError('Scan or paste a trip QR first.');
      return;
    }
    if (verifyLockRef.current) return;
    verifyLockRef.current = true;
    setVerifyingScan(true);
    setError(null);
    setGuardianWaUrl(null);
    setMessage('Verifying QR with server…');
    try {
      const coords = await readStudentGpsQuick();
      setMessage('QR sent — waiting for boarding verify…');
      const result = (await transportApi.scanTripQr({
        token: extracted,
        ...coords,
      })) as {
        alreadyBoarded?: boolean;
        verified?: boolean;
        scanCount?: number;
        lastScanAt?: string | Date;
        message?: string;
        trip?: { code?: string };
        whatsapp?: { sent?: boolean; detail?: string; waUrl?: string | null };
      };

      const scanCount = result.scanCount || (result.alreadyBoarded ? 2 : 1);
      const when = result.lastScanAt
        ? new Date(result.lastScanAt).toLocaleTimeString()
        : new Date().toLocaleTimeString();
      setLastCheckIn({
        scanCount,
        at: when,
        alreadyBoarded: Boolean(result.alreadyBoarded),
        tripCode: result.trip?.code,
      });

      const waUrl = result.whatsapp?.waUrl || null;
      const baseMsg =
        result.message ||
        (result.alreadyBoarded
          ? `QR verified again (check-in #${scanCount}). Driver notified. Seat unchanged.`
          : 'Boarded successfully. Driver notified. You can scan this same QR again anytime.');

      if (result.whatsapp?.sent) {
        setGuardianWaUrl(null);
        setMessage(`${baseMsg} Guardian WhatsApp alert sent.`);
      } else if (waUrl) {
        setGuardianWaUrl(waUrl);
        setMessage(
          `${baseMsg} Opening WhatsApp with this student's guardian locations — tap Send in WhatsApp.`,
        );
        // After async GPS/API, window.open is often blocked. Navigate this tab to wa.me
        // so the parent chat always opens with the location message pre-filled.
        window.setTimeout(() => {
          window.location.href = waUrl;
        }, 400);
      } else {
        setMessage(
          result.whatsapp?.detail
            ? `${baseMsg} ${result.whatsapp.detail}`
            : baseMsg,
        );
      }
      setScanToken(extracted);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'QR scan failed');
      throw err;
    } finally {
      verifyLockRef.current = false;
      setVerifyingScan(false);
    }
  }

  verifyBoardingTokenRef.current = verifyBoardingToken;

  // Auto-verify whenever URL token (+ nonce from /boarding/go) changes — fixes phone-camera re-scan.
  // Also picks up token saved before login redirect.
  useEffect(() => {
    let fromUrl = extractQrToken(searchParams.get('token') || '');
    if (!fromUrl) {
      try {
        fromUrl = extractQrToken(sessionStorage.getItem(PENDING_QR_KEY) || '');
      } catch {
        fromUrl = '';
      }
    }
    const nonce = searchParams.get('n') || (fromUrl ? 'pending' : '');
    if (!fromUrl) return;
    setScanToken(fromUrl);
    const key = `${fromUrl}:${nonce}`;
    if (lastAutoNonceRef.current === key) return;
    lastAutoNonceRef.current = key;
    setMessage('Trip QR detected — verifying…');
    void verifyBoardingTokenRef
      .current(fromUrl)
      .then(() => {
        try {
          sessionStorage.removeItem(PENDING_QR_KEY);
        } catch {
          // ignore
        }
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : 'QR scan failed'));
  }, [searchParams]);

  useEffect(() => {
    if (!cameraOn) {
      if (scannerRef.current) {
        void scannerRef.current.stop().catch(() => undefined);
        try {
          scannerRef.current.clear();
        } catch {
          // ignore
        }
        scannerRef.current = null;
      }
      return;
    }

    let cancelled = false;
    setCameraHint(null);
    setError(null);

    const boot = window.setTimeout(() => {
      void (async () => {
        const el = document.getElementById('boarding-qr-reader');
        if (!el || cancelled) return;
        el.innerHTML = '';

        try {
          const scanner = new Html5Qrcode('boarding-qr-reader', { verbose: false });
          if (cancelled) return;
          scannerRef.current = scanner;

          const cameras = await Html5Qrcode.getCameras();
          if (!cameras.length) throw new Error('No camera found on this device');
          const preferred =
            cameras.find((c) => /back|rear|environment|world/i.test(c.label))?.id ||
            cameras[cameras.length - 1]?.id ||
            cameras[0].id;

          await scanner.start(
            preferred,
            { fps: 12, qrbox: { width: 250, height: 250 }, aspectRatio: 1 },
            (decoded) => {
              const token = extractQrToken(decoded);
              if (!token || verifyLockRef.current) return;
              setScanToken(token);
              setCameraOn(false);
              setMessage('QR captured. Verifying boarding…');
              void verifyBoardingTokenRef.current(token).catch((err) =>
                setError(err instanceof ApiError ? err.message : 'QR scan failed'),
              );
            },
            () => undefined,
          );
          setCameraHint('Point at the driver trip QR. Keep the code inside the box.');
        } catch (err) {
          if (cancelled) return;
          setCameraOn(false);
          setCameraHint('Opening phone camera… take a clear photo of the QR.');
          nativeCameraRef.current?.click();
          setError(
            err instanceof Error
              ? `Live preview unavailable (${err.message}). Phone camera opened instead — photograph the QR.`
              : 'Live preview unavailable. Phone camera opened instead — photograph the QR.',
          );
        }
      })();
    }, 350);

    return () => {
      cancelled = true;
      window.clearTimeout(boot);
      if (scannerRef.current) {
        void scannerRef.current.stop().catch(() => undefined);
        try {
          scannerRef.current.clear();
        } catch {
          // ignore
        }
        scannerRef.current = null;
      }
    };
  }, [cameraOn]);

  function openCamera() {
    setError(null);
    setMessage(null);
    if (!canUseLiveBrowserCamera() || isMobileDevice()) {
      setCameraHint('Phone camera opening… photograph the driver QR clearly, then use the photo.');
      nativeCameraRef.current?.click();
      return;
    }
    setCameraOn((v) => !v);
  }

  async function onPickQrImage(file: File | null) {
    if (!file) return;
    setError(null);
    setMessage(null);
    setScanningPhoto(true);
    setCameraHint('Reading QR from photo…');
    try {
      const token = await decodeQrFromImage(file);
      setScanToken(token);
      setCameraHint(null);
      setMessage('QR read from photo. Verifying boarding…');
      try {
        await verifyBoardingToken(token);
      } catch (verifyErr) {
        setError(verifyErr instanceof ApiError ? verifyErr.message : 'QR read OK, but verify failed');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read QR from that photo');
      setCameraHint('Retake: hold phone steady, QR should fill most of the photo.');
    } finally {
      setScanningPhoto(false);
    }
  }

  async function generatePass() {
    try {
      const data = await transportApi.generateBoardingPass();
      setCard(data);
      setMessage('Boarding pass issued. Expire date is printed on the pass.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not generate pass');
    }
  }

  function openGuardianWhatsApp(waUrl: string) {
    setGuardianWaUrl(waUrl);
    if (isMobileDevice()) {
      window.location.href = waUrl;
      return;
    }
    const opened = window.open(waUrl, '_blank', 'noopener,noreferrer');
    if (!opened) window.location.href = waUrl;
  }

  async function scan() {
    try {
      await verifyBoardingToken(scanToken);
    } catch {
      // surfaced in verifyBoardingToken
    }
  }

  const pass = card?.pass;
  const canGenerate = Boolean(card?.canGenerate);
  const hasApplication = Boolean(card?.fee);
  const latestScan = card?.latestScan || pass?.latestScan;
  const cardLoaded = card !== null;

  return (
    <div className="w-full min-w-0 space-y-6 animate-fade-up">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-3xl">Boarding</h2>
          <p className="mt-1 text-sm text-[var(--color-muted)]">
            Digital boarding pass + trip QR scan. Fee voucher / challan live under My fees.
          </p>
        </div>
        <Link to="/my-fees">
          <Button variant="secondary">Open My fees</Button>
        </Link>
      </div>

      {error ? <Notification tone="error" title="Error" message={error} /> : null}
      {message ? <Notification tone="success" title="Updated" message={message} /> : null}

      {cardLoaded && !hasApplication ? (
        <Notification
          tone="info"
          title="No fee application yet"
          message="Apply and pay your transport challan in My fees first. After Admin marks Paid, generate your boarding pass here."
        />
      ) : null}

      {canGenerate ? (
        <Notification
          tone="info"
          title="Generate boarding pass"
          message="This month’s challan is Paid. Tap Generate boarding pass to issue / renew your pass."
        />
      ) : null}

      {canGenerate || pass ? (
        <div className="flex flex-wrap gap-2">
          <Button disabled={!canGenerate} onClick={() => void generatePass()}>
            {pass ? 'Regenerate boarding pass' : 'Generate boarding pass'}
          </Button>
        </div>
      ) : null}

      {pass ? (
        <div className="rounded-xl border bg-white p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <h3 className="text-xl">Digital boarding pass</h3>
            <div className="rounded-lg border-2 border-rose-600 bg-rose-50 px-4 py-2 text-center">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-rose-700">Pass expire date</p>
              <p className="text-lg font-bold text-rose-800">
                {pass.expireDateLabel || formatDateTime(pass.expireDate || pass.validUntil)}
              </p>
              <p className="text-xs text-rose-700">
                {pass.expireDateTimeLabel || formatDateTime(pass.validUntil)}
              </p>
            </div>
          </div>
          <dl className="mt-3 grid gap-2 text-sm md:grid-cols-2">
            <div>
              <dt className="text-[var(--color-muted)]">Full Name</dt>
              <dd>{pass.fullName}</dd>
            </div>
            <div>
              <dt className="text-[var(--color-muted)]">Father/Guardian</dt>
              <dd>{pass.guardianName}</dd>
            </div>
            <div>
              <dt className="text-[var(--color-muted)]">CNIC / ID card</dt>
              <dd>{pass.cnic || '—'}</dd>
            </div>
            <div>
              <dt className="text-[var(--color-muted)]">Student phone</dt>
              <dd>{pass.studentPhone}</dd>
            </div>
            <div>
              <dt className="text-[var(--color-muted)]">Guardian phone</dt>
              <dd>{pass.guardianPhone}</dd>
            </div>
            <div>
              <dt className="text-[var(--color-muted)]">Roll number</dt>
              <dd>{pass.rollNumber}</dd>
            </div>
            <div>
              <dt className="text-[var(--color-muted)]">Selected stop</dt>
              <dd>{pass.selectedStop || '—'}</dd>
            </div>
            <div>
              <dt className="text-[var(--color-muted)]">Route</dt>
              <dd>
                {pass.routeCode || '—'} {pass.routeName ? `· ${pass.routeName}` : ''}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--color-muted)]">Bus</dt>
              <dd>
                {pass.busNumber}
                {pass.busName && pass.busName !== '—' ? ` · ${pass.busName}` : ''}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--color-muted)]">Fee / challan</dt>
              <dd>
                {pass.challanNo || '—'}
                {pass.feeAmount != null ? ` · Rs ${pass.feeAmount}` : ''}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--color-muted)]">Paid on</dt>
              <dd>{formatDateTime(pass.paidAt)}</dd>
            </div>
            <div>
              <dt className="text-[var(--color-muted)]">Pass expire date</dt>
              <dd className="font-semibold text-rose-700">
                {formatDateTime(pass.expireDate || pass.validUntil)}
              </dd>
            </div>
          </dl>

          <div className="mt-4 rounded-lg border border-sky-200 bg-sky-50 p-4">
            <h4 className="font-semibold text-sky-900">Trip check-in (updates on every re-scan)</h4>
            {latestScan ? (
              <dl className="mt-2 grid gap-2 text-sm md:grid-cols-2">
                <div>
                  <dt className="text-sky-700">Trip</dt>
                  <dd className="font-medium">{latestScan.tripCode || '—'}</dd>
                </div>
                <div>
                  <dt className="text-sky-700">Scan count</dt>
                  <dd className="font-medium">#{latestScan.scanCount || 1}</dd>
                </div>
                <div>
                  <dt className="text-sky-700">First onboard</dt>
                  <dd>{formatDateTime(latestScan.boardedAt)}</dd>
                </div>
                <div>
                  <dt className="text-sky-700">Last scan</dt>
                  <dd className="font-semibold">{formatDateTime(latestScan.lastScanAt)}</dd>
                </div>
              </dl>
            ) : (
              <p className="mt-2 text-sm text-sky-800">No trip QR scan yet — use Scan bus / trip QR below.</p>
            )}
          </div>
        </div>
      ) : null}

      <div className="w-full min-w-0 rounded-xl border bg-white p-5">
        <h3 className="text-xl">Scan bus / trip QR</h3>
        <p className="mt-1 text-sm text-[var(--color-muted)]">
          Scan anytime (first + re-scan). Same driver QR. Every verify notifies the driver and updates this pass.
        </p>
        {lastCheckIn ? (
          <div className="mt-2">
            <Notification
              tone="success"
              title={
                lastCheckIn.alreadyBoarded
                  ? `Re-scan verified · check-in #${lastCheckIn.scanCount}`
                  : 'First boarding verified'
              }
              message={`Verified at ${lastCheckIn.at}${
                lastCheckIn.tripCode ? ` on ${lastCheckIn.tripCode}` : ''
              }. Driver notified. Pass check-in details refreshed above.`}
            />
          </div>
        ) : null}
        <div className="mt-3 flex min-w-0 flex-wrap gap-2">
          <input
            className="min-w-0 w-full flex-1 rounded-md border px-3 py-2 sm:min-w-48"
            placeholder="Trip QR URL or token"
            value={scanToken}
            onChange={(e) => setScanToken(extractQrToken(e.target.value) || e.target.value)}
          />
          <Button
            variant="secondary"
            disabled={scanningPhoto || verifyingScan}
            onClick={() => (cameraOn ? setCameraOn(false) : openCamera())}
          >
            {cameraOn ? 'Close camera' : scanningPhoto ? 'Reading photo…' : 'Open camera'}
          </Button>
          <Button
            variant="secondary"
            disabled={scanningPhoto || verifyingScan}
            onClick={() => fileInputRef.current?.click()}
          >
            Choose from gallery
          </Button>
          <Button disabled={!scanToken.trim() || scanningPhoto || verifyingScan} onClick={() => void scan()}>
            {verifyingScan ? 'Verifying…' : 'Scan / verify'}
          </Button>
          {guardianWaUrl ? (
            <Button onClick={() => openGuardianWhatsApp(guardianWaUrl)}>
              Send locations to guardian WhatsApp
            </Button>
          ) : null}
          <input
            ref={nativeCameraRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => {
              void onPickQrImage(e.target.files?.[0] || null);
              e.target.value = '';
            }}
          />
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              void onPickQrImage(e.target.files?.[0] || null);
              e.target.value = '';
            }}
          />
        </div>
        {cameraHint ? <p className="mt-2 text-sm text-[var(--color-muted)]">{cameraHint}</p> : null}
        {cameraOn ? (
          <div
            id="boarding-qr-reader"
            className="mt-4 min-h-[280px] overflow-hidden rounded-lg border bg-black [&_video]:h-auto [&_video]:min-h-[260px] [&_video]:w-full [&_video]:object-cover"
          />
        ) : null}
        <div id="boarding-qr-file-helper" className="hidden" />
      </div>
    </div>
  );
}
