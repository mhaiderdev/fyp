import { Bus } from '../models/Bus.js';
import { DriverProfile } from '../models/DriverProfile.js';
import { FeeRecord } from '../models/FeeRecord.js';
import { Route } from '../models/Route.js';
import { Stop } from '../models/Stop.js';
import { StudentStaffProfile } from '../models/StudentStaffProfile.js';
import { Trip } from '../models/Trip.js';
import { User } from '../models/User.js';
import { loadEnv } from '../config/env.js';
import { createEtaService } from './etaService.js';

type ChatSource = { title: string; excerpt: string };
type ChatAuth = { userId: string; role: string };
type ChatResult = { answer: string; sources: ChatSource[]; mode: 'faq' | 'live' | 'none' };

const FAQ: Array<{ id: string; keywords: string[]; title: string; answer: string }> = [
  {
    id: 'tracking',
    keywords: ['track', 'live tracking', 'live map', 'gps', 'map help'],
    title: 'How live tracking works',
    answer:
      'Open Live Tracking while signed in. The bus appears when the assigned driver has started the trip and is sharing GPS from My trips. Students only see buses on their registered route.',
  },
  {
    id: 'boarding',
    keywords: ['boarding', 'qr', 'scan', 'boarding pass', 'how does boarding'],
    title: 'How boarding QR works',
    answer:
      'Drivers show the trip QR on My trips. Students open Boarding, scan or paste the QR, and the server verifies eligibility. The first accepted scan counts one seat; re-scans notify the driver again without adding seats.',
  },
  {
    id: 'fees-help',
    keywords: ['how pay', 'how to pay', 'challan help', 'voucher help', 'payment help'],
    title: 'How fees work',
    answer:
      'Students apply and pay via My fees (voucher/challan). Admin marks the challan Paid, then the student generates a boarding pass on Boarding. Online payment gateway is not configured in this project.',
  },
];

function wants(text: string, patterns: RegExp[]) {
  return patterns.some((p) => p.test(text));
}

function isAdmin(role: string) {
  return role === 'SYSTEM_ADMIN' || role === 'TRANSPORT_MANAGER';
}

async function answerAdminFleet(message: string): Promise<ChatResult | null> {
  const q = message.toLowerCase();

  if (wants(q, [/\bbuses?\b/, /fleet/, /bus list/, /bus status/, /how many bus/])) {
    const buses = await Bus.find().sort({ code: 1 }).limit(50);
    if (!buses.length) {
      return { answer: 'No buses are registered in the database yet.', sources: [], mode: 'live' };
    }
    const active = buses.filter((b) => b.status === 'ACTIVE').length;
    const lines = buses.map(
      (b) =>
        `${b.code} · ${b.registrationNumber} · ${b.displayName} · capacity ${b.capacity} · ${b.status}`,
    );
    return {
      answer: `Fleet summary: ${buses.length} buses total (${active} ACTIVE).\n\n${lines.join('\n')}`,
      sources: buses.slice(0, 8).map((b) => ({ title: b.code, excerpt: `${b.status} ${b.registrationNumber}` })),
      mode: 'live',
    };
  }

  if (wants(q, [/\broutes?\b/, /stop list/, /which route/, /route list/])) {
    const routes = await Route.find({ active: true }).sort({ code: 1 }).limit(30);
    if (!routes.length) {
      return { answer: 'No active routes are configured yet.', sources: [], mode: 'live' };
    }

    // If user named a route code/number, expand stops.
    const codeMatch = message.match(/\bR-?\s?(\d{1,2})\b/i) || message.match(/route\s*(?:no\.?\s*)?(\d{1,2})\b/i);
    if (codeMatch) {
      const num = String(Number(codeMatch[1])).padStart(2, '0');
      const route = routes.find((r) => r.code.toUpperCase() === `R-${num}`) || routes.find((r) => r.code.includes(num));
      if (route) {
        const stops = await Stop.find({ routeId: route._id, active: true }).sort({ sequence: 1 });
        return {
          answer: `Route ${route.code} (${route.name}) has ${stops.length} stops:\n${stops.map((s, i) => `${i + 1}. ${s.name}`).join('\n')}`,
          sources: [{ title: route.code, excerpt: route.name }],
          mode: 'live',
        };
      }
    }

    const lines = [];
    for (const r of routes.slice(0, 15)) {
      const stopCount = await Stop.countDocuments({ routeId: r._id, active: true });
      lines.push(`${r.code} · ${r.name} · ${stopCount} stops · fare Rs ${r.fare ?? '—'}`);
    }
    return {
      answer: `Active routes (${routes.length}):\n\n${lines.join('\n')}`,
      sources: routes.slice(0, 8).map((r) => ({ title: r.code, excerpt: r.name })),
      mode: 'live',
    };
  }

  if (
    wants(q, [
      /running/,
      /in progress/,
      /live trip/,
      /active trip/,
      /where.*bus/,
      /live bus/,
      /which bus.*run/,
    ])
  ) {
    const trips = await Trip.find({ state: 'IN_PROGRESS' })
      .populate('busId', 'code registrationNumber displayName')
      .populate('routeId', 'code name')
      .limit(20);
    if (!trips.length) {
      return {
        answer: 'There are no running (IN_PROGRESS) trips right now.',
        sources: [],
        mode: 'live',
      };
    }
    const lines = trips.map((t) => {
      const bus = t.busId as { code?: string; registrationNumber?: string } | null;
      const route = t.routeId as { code?: string; name?: string } | null;
      const loc =
        t.lastLocation?.latitude != null
          ? `GPS ${t.lastLocation.latitude.toFixed(4)}, ${t.lastLocation.longitude.toFixed(4)}`
          : 'GPS not shared yet';
      return `${t.code} · ${route?.code || 'route?'} · bus ${bus?.registrationNumber || bus?.code || '—'} · passengers ${t.passengerCount} · ${loc}`;
    });
    return {
      answer: `Running trips (${trips.length}):\n\n${lines.join('\n')}\n\nOpen Live Tracking for the map.`,
      sources: trips.map((t) => ({ title: t.code, excerpt: String(t.state) })),
      mode: 'live',
    };
  }

  if (wants(q, [/driver/, /assigned driver/, /how many driver/])) {
    const drivers = await DriverProfile.find()
      .populate('userId', 'name email status')
      .populate('assignedRouteId', 'code name')
      .populate('busId', 'code registrationNumber displayName')
      .limit(40);
    if (!drivers.length) {
      return { answer: 'No driver profiles are registered yet.', sources: [], mode: 'live' };
    }
    const lines = drivers.map((d) => {
      const u = d.userId as { name?: string; email?: string; status?: string } | null;
      const r = d.assignedRouteId as { code?: string; name?: string } | null;
      const b = d.busId as { registrationNumber?: string; code?: string; displayName?: string } | null;
      const plate = b?.registrationNumber || d.busRegistrationNumber || '—';
      return [
        `Name: ${u?.name || 'Driver'}`,
        `Email: ${u?.email || '—'}`,
        `Status: ${u?.status || '—'}`,
        `Phone: ${d.phone || '—'}`,
        `License: ${d.licenseNumber || '—'}`,
        `CNIC: ${d.cnic || '—'}`,
        `Route: ${r ? `${r.code} · ${r.name || ''}` : 'unassigned'}`,
        `Bus: ${b?.code || '—'} · plate ${plate}${b?.displayName ? ` · ${b.displayName}` : ''}`,
        d.emergencyContact ? `Emergency: ${d.emergencyContact}` : null,
      ]
        .filter(Boolean)
        .join(' · ');
    });
    return {
      answer: `Drivers (${drivers.length}) — admin view (passwords are never shown):\n\n${lines.join('\n\n')}`,
      sources: [{ title: 'DriverProfile', excerpt: `${drivers.length} profiles` }],
      mode: 'live',
    };
  }

  if (wants(q, [/fee summary/, /fees overview/, /how many paid/, /pending fee/, /fee status/])) {
    const [paid, pending, overdue, total] = await Promise.all([
      FeeRecord.countDocuments({ status: 'PAID' }),
      FeeRecord.countDocuments({ status: 'PENDING' }),
      FeeRecord.countDocuments({ status: 'OVERDUE' }),
      FeeRecord.countDocuments({}),
    ]);
    return {
      answer: `Fee records overview (counts only, no student personal details):\nTotal ${total} · PAID ${paid} · PENDING ${pending} · OVERDUE ${overdue}.\nUse Fees management in Admin to open individual challans.`,
      sources: [{ title: 'FeeRecord', excerpt: `total=${total}` }],
      mode: 'live',
    };
  }

  return null;
}

async function answerStudent(message: string, auth: ChatAuth): Promise<ChatResult | null> {
  const q = message.toLowerCase();
  const user = await User.findById(auth.userId).select('name email universityId cnic status');
  const profile = await StudentStaffProfile.findOne({ userId: auth.userId }).populate(
    'assignedRouteId',
    'code name fare',
  );

  if (wants(q, [/my profile/, /profile data/, /who am i/, /my account/, /my detail/, /my info/])) {
    if (!user) {
      return { answer: 'I could not load your account.', sources: [], mode: 'live' };
    }
    const route = profile?.assignedRouteId as { code?: string; name?: string } | null;
    return {
      answer: [
        'Your profile (your account only):',
        `Name: ${user.name}`,
        `Email: ${user.email}`,
        `Roll / university ID: ${profile?.rollNumber || user.universityId || '—'}`,
        `Phone: ${profile?.phone || '—'}`,
        `Route: ${route ? `${route.code} · ${route.name}` : 'not assigned yet'}`,
        `Registered stop: ${profile?.selectedStopName || '—'}`,
        `Boarding card status: ${profile?.boardingCardStatus || '—'}`,
        `Pass valid until: ${profile?.passValidUntil ? new Date(profile.passValidUntil).toLocaleString() : '—'}`,
      ].join('\n'),
      sources: [{ title: 'User + StudentStaffProfile', excerpt: user.email }],
      mode: 'live',
    };
  }

  if (wants(q, [/my fee/, /fee status/, /am i paid/, /challan/, /voucher/, /payment status/, /\bfees?\b/])) {
    const fee = await FeeRecord.findOne({ userId: auth.userId }).sort({ updatedAt: -1 });
    if (!fee) {
      return {
        answer: 'No fee/challan record was found for your account. Apply under My fees if you have not submitted yet.',
        sources: [],
        mode: 'live',
      };
    }
    return {
      answer: [
        'Your latest transport fee record:',
        `Period: ${fee.period}`,
        `Status: ${fee.status}`,
        `Amount: ${fee.amount} ${fee.currency || 'PKR'}`,
        `Challan: ${fee.challanNo || fee.voucherCode || '—'}`,
        `Issued: ${fee.issuedAt ? new Date(fee.issuedAt).toLocaleString() : '—'}`,
        `Paid at: ${fee.paidAt ? new Date(fee.paidAt).toLocaleString() : 'not paid yet'}`,
        `Pass valid until: ${fee.validUntil ? new Date(fee.validUntil).toLocaleString() : '—'}`,
        'Open My fees for the printable challan and history.',
      ].join('\n'),
      sources: [{ title: 'FeeRecord', excerpt: `${fee.period} ${fee.status}` }],
      mode: 'live',
    };
  }

  if (
    wants(q, [
      /my driver/,
      /who.*driver/,
      /driver.*name/,
      /driver.*detail/,
      /bus driver/,
      /assigned driver/,
      /\bdrivers?\b/,
    ])
  ) {
    if (!profile?.assignedRouteId) {
      return {
        answer: 'You do not have an assigned route yet, so no route driver can be looked up.',
        sources: [],
        mode: 'live',
      };
    }
    const route = profile.assignedRouteId as { _id?: unknown; code?: string; name?: string };
    const routeId = route._id || profile.assignedRouteId;
    const drivers = await DriverProfile.find({ assignedRouteId: routeId })
      .populate('userId', 'name status')
      .populate('busId', 'code registrationNumber displayName')
      .limit(5);
    if (!drivers.length) {
      return {
        answer: `No driver is assigned to your route ${route.code || ''} yet.`,
        sources: [],
        mode: 'live',
      };
    }
    const lines = drivers.map((d) => {
      const u = d.userId as { name?: string; status?: string } | null;
      const b = d.busId as { code?: string; registrationNumber?: string; displayName?: string } | null;
      const plate = b?.registrationNumber || d.busRegistrationNumber || '—';
      return [
        `Driver name: ${u?.name || '—'}`,
        `Status: ${u?.status || '—'}`,
        `Contact phone: ${d.phone || '—'}`,
        `Route: ${route.code || '—'} · ${route.name || ''}`,
        `Bus code: ${b?.code || '—'}`,
        `Bus plate: ${plate}`,
        b?.displayName ? `Bus name: ${b.displayName}` : null,
      ]
        .filter(Boolean)
        .join('\n');
    });
    return {
      answer: `Your route driver(s) — public transport details only (no email or login data):\n\n${lines.join('\n\n')}`,
      sources: drivers.map((d) => {
        const u = d.userId as { name?: string } | null;
        return { title: u?.name || 'Driver', excerpt: String(route.code || 'route') };
      }),
      mode: 'live',
    };
  }

  if (wants(q, [/my route/, /my stop/, /which stop/, /assigned route/, /boarding pass/])) {
    if (!profile) {
      return { answer: 'No student boarding profile was found for your account.', sources: [], mode: 'live' };
    }
    const route = profile.assignedRouteId as { _id?: unknown; code?: string; name?: string } | null;
    let stopLine = profile.selectedStopName || 'not selected';
    if (route?._id && profile.selectedStopName) {
      const stops = await Stop.find({ routeId: route._id, active: true }).sort({ sequence: 1 });
      stopLine = `${profile.selectedStopName} (route has ${stops.length} stops)`;
    }
    let driverLine = 'Driver: not assigned yet';
    if (route?._id || profile.assignedRouteId) {
      const routeId = route?._id || profile.assignedRouteId;
      const driver = await DriverProfile.findOne({ assignedRouteId: routeId })
        .populate('userId', 'name')
        .populate('busId', 'registrationNumber code');
      if (driver) {
        const u = driver.userId as { name?: string } | null;
        const b = driver.busId as { registrationNumber?: string; code?: string } | null;
        const plate = b?.registrationNumber || driver.busRegistrationNumber || '—';
        driverLine = `Driver: ${u?.name || '—'} · bus plate ${plate}${b?.code ? ` (${b.code})` : ''}`;
      }
    }
    return {
      answer: [
        `Your route: ${route ? `${route.code} · ${route.name}` : 'not assigned'}`,
        `Your registered stop: ${stopLine}`,
        driverLine,
        `Boarding status: ${profile.boardingCardStatus || '—'}`,
        'Digital pass and QR scan are under Boarding; fee challan is under My fees.',
        'Ask "my driver" for more driver/bus details (no email or passwords).',
      ].join('\n'),
      sources: [{ title: 'StudentStaffProfile', excerpt: profile.selectedStopName || 'profile' }],
      mode: 'live',
    };
  }

  if (
    wants(q, [
      /eta/,
      /how long/,
      /how many min/,
      /when.*bus/,
      /bus.*arriv/,
      /arriv.*stop/,
      /estimated/,
      /live bus/,
      /running bus/,
      /running trips?/,
      /where.*bus/,
      /my bus/,
      /\bbuses?\b/,
      /track/,
    ])
  ) {
    if (!profile?.assignedRouteId) {
      return {
        answer: 'You do not have an assigned route yet. Complete the boarding fee application under My fees first.',
        sources: [],
        mode: 'live',
      };
    }
    const routeId = (profile.assignedRouteId as { _id?: unknown })?._id || profile.assignedRouteId;
    const trips = await Trip.find({ routeId, state: 'IN_PROGRESS' })
      .populate('busId', 'code registrationNumber displayName')
      .limit(5);

    if (!trips.length) {
      return {
        answer: `No bus is running on your route right now. When your driver starts the trip and shares GPS, ask again for ETA to ${profile.selectedStopName || 'your stop'}.`,
        sources: [],
        mode: 'live',
      };
    }

    const myStop = profile.selectedStopName
      ? await Stop.findOne({
          routeId,
          active: true,
          name: new RegExp(`^${profile.selectedStopName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'),
        })
      : null;

    const env = loadEnv();
    const etaService = createEtaService(env);
    const lines: string[] = [];
    const sources: ChatSource[] = [];

    for (const trip of trips) {
      const bus = trip.busId as { registrationNumber?: string; code?: string } | null;
      const gps =
        trip.lastLocation?.latitude != null
          ? `${trip.lastLocation.latitude.toFixed(5)}, ${trip.lastLocation.longitude.toFixed(5)}`
          : 'not sharing GPS yet';
      let etaText = 'ETA unavailable until the driver shares GPS';
      if (myStop && trip.lastLocation?.latitude != null) {
        try {
          const prediction = await etaService.predictForTripStop(String(trip._id), String(myStop._id));
          const seconds = Number(prediction.predicted_remaining_seconds);
          const mins = Number.isFinite(seconds) ? Math.max(1, Math.round(seconds / 60)) : null;
          const at =
            typeof prediction.predicted_arrival_at === 'string'
              ? new Date(prediction.predicted_arrival_at).toLocaleTimeString()
              : null;
          etaText = mins
            ? `about ${mins} min to ${myStop.name}${at ? ` (around ${at})` : ''}`
            : `ETA pending for ${myStop.name}`;
        } catch {
          etaText = `Could not compute ETA to ${myStop.name} yet`;
        }
      } else if (!myStop) {
        etaText = 'Register/select your stop on the boarding application to get stop ETA';
      }
      lines.push(
        `Trip ${trip.code} · bus ${bus?.registrationNumber || bus?.code || '—'} · ${etaText} · bus GPS: ${gps}`,
      );
      sources.push({ title: trip.code, excerpt: etaText });
    }

    return {
      answer: `Running bus(es) on your route only:\n\n${lines.join('\n')}\n\nOpen Live Tracking to see the map. Other students' personal data is never shown.`,
      sources,
      mode: 'live',
    };
  }

  if (wants(q, [/\broutes?\b/, /stop list/])) {
    if (!profile?.assignedRouteId) {
      const routes = await Route.find({ active: true }).select('code name').limit(20);
      return {
        answer: `You are not assigned to a route yet. Active campus routes: ${routes.map((r) => r.code).join(', ') || 'none'}.`,
        sources: [],
        mode: 'live',
      };
    }
    const route = profile.assignedRouteId as { _id?: unknown; code?: string; name?: string };
    const routeId = route._id || profile.assignedRouteId;
    const stops = await Stop.find({ routeId, active: true }).sort({ sequence: 1 });
    return {
      answer: `Your route ${route.code || ''} (${route.name || ''}) stops:\n${stops.map((s, i) => `${i + 1}. ${s.name}${profile.selectedStopName && s.name.toLowerCase() === profile.selectedStopName.toLowerCase() ? '  ← your stop' : ''}`).join('\n')}`,
      sources: [{ title: String(route.code || 'route'), excerpt: `${stops.length} stops` }],
      mode: 'live',
    };
  }

  return null;
}

export async function answerChat(message: string, auth?: ChatAuth): Promise<ChatResult> {
  const trimmed = String(message || '').trim();
  if (!trimmed) {
    return { answer: 'Please type a question in English about buses, routes, fees, ETA, or your profile.', sources: [], mode: 'none' };
  }
  if (!auth) {
    return { answer: 'Please sign in to use the transport assistant.', sources: [], mode: 'none' };
  }

  // Role-scoped live data first.
  if (isAdmin(auth.role)) {
    const adminHit = await answerAdminFleet(trimmed);
    if (adminHit) return adminHit;
  }

  if (auth.role === 'STUDENT_STAFF') {
    const studentHit = await answerStudent(trimmed, auth);
    if (studentHit) return studentHit;
  }

  // Shared live lookups that are safe for both (no other-student PII).
  if (isAdmin(auth.role) && /(student list|all students|show students)/i.test(trimmed)) {
    return {
      answer:
        'For privacy, this assistant does not dump student personal records in chat. Use Users / Fees pages in Admin for managed access. I can show buses, routes, running trips, drivers, and fee status counts.',
      sources: [],
      mode: 'none',
    };
  }

  const text = trimmed.toLowerCase();
  const scored = FAQ.map((item) => ({
    item,
    score: item.keywords.reduce((sum, kw) => sum + (text.includes(kw) ? 1 : 0), 0),
  }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);

  if (scored.length === 0) {
    const hints = isAdmin(auth.role)
      ? 'Try: "list buses", "show routes", "running trips", "drivers", "fee summary".'
      : 'Try: "my profile", "my fees", "my route", "my driver", "when is my bus", "ETA to my stop".';
    return {
      answer: `I could not match that to live transport data. Ask in English about your allowed topics. ${hints}`,
      sources: [],
      mode: 'none',
    };
  }

  const top = scored.slice(0, 2);
  return {
    answer: top.map((t) => t.item.answer).join('\n\n'),
    sources: top.map((t) => ({ title: t.item.title, excerpt: t.item.answer.slice(0, 120) })),
    mode: 'faq',
  };
}
