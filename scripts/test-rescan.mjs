const base = 'http://localhost:4000/api';

function cookiesFrom(res) {
  const raw = res.headers.getSetCookie?.() || [];
  return raw.map((c) => c.split(';')[0]).join('; ');
}

function mergeCookies(a, b) {
  const map = new Map();
  for (const part of `${a};${b}`.split(';')) {
    const t = part.trim();
    if (!t || !t.includes('=')) continue;
    const i = t.indexOf('=');
    map.set(t.slice(0, i), t.slice(i + 1));
  }
  return [...map.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
}

function csrfFrom(cookie) {
  const m = cookie.match(/(?:^|;\s*)lgu_csrf=([^;]+)/);
  return m ? decodeURIComponent(m[1]) : '';
}

async function login(email, password) {
  const res = await fetch(`${base}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const cookie = cookiesFrom(res);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`login ${email}: ${res.status} ${JSON.stringify(body)}`);
  return { cookie, body };
}

async function main() {
  const student = await login('student@lgu.edu.pk', 'StudentPass12!');
  const driver = await login('driver@lgu.edu.pk', 'DriverPass12!');

  const tripsRes = await fetch(`${base}/transport/trips`, {
    headers: { Accept: 'application/json', Cookie: driver.cookie },
  });
  const tripsBody = await tripsRes.json();
  const trip = (tripsBody.trips || []).find((t) =>
    ['IN_PROGRESS', 'SCHEDULED'].includes(t.state),
  );
  if (!trip?.boardingQrToken) {
    console.error('No active trip with boardingQrToken', tripsBody);
    process.exit(1);
  }
  console.log('trip', trip.code, trip.state, 'token', String(trip.boardingQrToken).slice(0, 12) + '…');

  const csrf = csrfFrom(student.cookie);
  console.log('csrf', csrf ? 'yes' : 'NO');

  async function scan(label) {
    const res = await fetch(`${base}/boarding/scan-qr`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Cookie: student.cookie,
        'x-csrf-token': csrf,
      },
      body: JSON.stringify({
        token: trip.boardingQrToken,
        latitude: 31.5204,
        longitude: 74.3587,
      }),
    });
    const text = await res.text();
    let body;
    try {
      body = JSON.parse(text);
    } catch {
      body = { raw: text };
    }
    console.log(label, res.status, {
      alreadyBoarded: body.alreadyBoarded,
      scanCount: body.scanCount,
      verified: body.verified,
      message: body.message,
      error: body.error || body.message,
      code: body.code,
    });
    return { status: res.status, body };
  }

  const s1 = await scan('SCAN1');
  await new Promise((r) => setTimeout(r, 500));
  const s2 = await scan('SCAN2');

  if (s2.status !== 200 || !s2.body.alreadyBoarded) {
    console.error('RESCAN FAILED');
    process.exit(2);
  }
  console.log('RESCAN OK scanCount=', s2.body.scanCount);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
