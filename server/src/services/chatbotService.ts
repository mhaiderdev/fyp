import { Route } from '../models/Route.js';
import { Stop } from '../models/Stop.js';
import { Trip } from '../models/Trip.js';
import { FeeRecord } from '../models/FeeRecord.js';

type ChatSource = { title: string; excerpt: string };

const FAQ: Array<{ id: string; keywords: string[]; title: string; answer: string }> = [
  {
    id: 'tracking',
    keywords: ['track', 'live', 'gps', 'location', 'map'],
    title: 'Live tracking',
    answer:
      'Open Live Tracking while signed in. Active trips appear when a driver has started the trip and shared browser GPS. If Maps API key is missing, the page shows a setup message instead of a fake map.',
  },
  {
    id: 'boarding',
    keywords: ['board', 'qr', 'scan', 'token', 'verify'],
    title: 'Boarding / QR',
    answer:
      'Eligible passengers can generate a short-lived boarding token for a trip. Drivers scan or enter the token. Tokens exclude fee amounts. Duplicate scans and capacity overruns are rejected by the server.',
  },
  {
    id: 'fees',
    keywords: ['fee', 'payment', 'paid', 'overdue', 'waive'],
    title: 'Transport fees',
    answer:
      'View your own fee status under My Fees. Only authorized managers can change fee records. Online payment gateway is not configured; records are manually managed unless otherwise noted.',
  },
  {
    id: 'schedules',
    keywords: ['schedule', 'timetable', 'departure', 'arrival'],
    title: 'Schedules',
    answer:
      'Trip schedules are managed by transport managers. Students can view authorized trip lists. Exact times come from the live database, not this FAQ.',
  },
  {
    id: 'policies',
    keywords: ['policy', 'eligible', 'eligibility', 'rules'],
    title: 'Eligibility policy',
    answer:
      'Boarding eligibility is configurable. The default development policy allows boarding when fee status is PAID or WAIVED. Confirm university-approved policy before production use.',
  },
  {
    id: 'technical',
    keywords: ['login', 'password', 'error', 'permission', 'camera', 'gps denied'],
    title: 'Common technical issues',
    answer:
      'Allow cookies for sign-in. Drivers must grant browser location permission only after starting a trip. Camera permission is needed for QR scanning; managers/drivers can use manual token entry as a fallback.',
  },
];

export async function answerChat(
  message: string,
  auth?: { userId: string; role: string },
): Promise<{ answer: string; sources: ChatSource[]; mode: 'faq' | 'live' | 'none' }> {
  const text = message.toLowerCase();

  if (auth && /(my fee|fee status|am i paid)/i.test(message)) {
    const fee = await FeeRecord.findOne({ userId: auth.userId }).sort({ updatedAt: -1 });
    if (!fee) {
      return {
        answer: 'I could not find a fee record for your account.',
        sources: [],
        mode: 'live',
      };
    }
    return {
      answer: `Your latest fee period ${fee.period} is ${fee.status} (${fee.amount} ${fee.currency}). Managed manually: ${fee.managedManually ? 'yes' : 'no'}.`,
      sources: [{ title: 'FeeRecord', excerpt: `${fee.period} ${fee.status}` }],
      mode: 'live',
    };
  }

  if (/(active trip|live bus|where is the bus|in progress)/i.test(message)) {
    const active = await Trip.find({ state: 'IN_PROGRESS' }).limit(5);
    if (active.length === 0) {
      return {
        answer: 'There are currently no in-progress trips in the system.',
        sources: [],
        mode: 'live',
      };
    }
    return {
      answer: `Active trips: ${active.map((t) => t.code).join(', ')}. Open Live Tracking for map details.`,
      sources: active.map((t) => ({ title: `Trip ${t.code}`, excerpt: String(t.state) })),
      mode: 'live',
    };
  }

  if (/(route|stop)/i.test(message)) {
    const routes = await Route.find({ active: true }).limit(10);
    if (/stop/i.test(message) && routes[0]) {
      const stops = await Stop.find({ routeId: routes[0]._id, active: true }).sort({ sequence: 1 });
      return {
        answer: `Route ${routes[0].name} stops: ${stops.map((s) => s.name).join(' → ') || 'none configured'}.`,
        sources: [{ title: routes[0].name, excerpt: routes[0].code }],
        mode: 'live',
      };
    }
    return {
      answer:
        routes.length === 0
          ? 'No active routes are configured yet.'
          : `Active routes: ${routes.map((r) => `${r.code} (${r.name})`).join(', ')}.`,
      sources: routes.map((r) => ({ title: r.name, excerpt: r.code })),
      mode: 'live',
    };
  }

  const scored = FAQ.map((item) => ({
    item,
    score: item.keywords.reduce((sum, kw) => sum + (text.includes(kw) ? 1 : 0), 0),
  }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);

  if (scored.length === 0) {
    return {
      answer:
        "I couldn't find that information in the approved FAQ or live transport data. Try asking about schedules, routes, tracking, fees, or boarding.",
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
