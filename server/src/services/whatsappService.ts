import type { EnvConfig } from '../config/env.js';
import { getWhatsAppWebStatus, sendViaWhatsAppWeb } from './whatsappWebGateway.js';

export type GuardianAlertInput = {
  guardianPhone: string;
  studentName: string;
  studentLocationText: string;
  driverLocationText?: string;
  trackingUrl: string;
  busCode?: string;
  alreadyBoarded?: boolean;
};

export type WhatsAppSendResult = {
  sent: boolean;
  mode: 'cloud_api' | 'whatsapp_web' | 'webhook' | 'wa_me' | 'logged';
  detail: string;
  /** Fallback only — used when auto-send is not configured/connected. */
  waUrl: string | null;
  guardianPhoneE164: string | null;
  message: string;
};

/** Pakistan-friendly E.164 digits (no +), e.g. 923001234567 */
export function toWhatsAppDigits(phone: string): string {
  let raw = String(phone || '').replace(/\D/g, '');
  if (!raw) return '';
  if (raw.startsWith('00')) raw = raw.slice(2);
  if (raw.startsWith('0') && raw.length === 11) return `92${raw.slice(1)}`;
  if (raw.startsWith('92') && raw.length >= 12) return raw;
  if (raw.length >= 10 && !raw.startsWith('0')) {
    if (raw.length === 10) return `92${raw}`;
    return raw;
  }
  return raw;
}

export function buildGuardianMessage(input: GuardianAlertInput) {
  const statusLine = input.alreadyBoarded
    ? `${input.studentName} scanned the bus QR again (check-in / return trip). Fresh live locations below.`
    : `${input.studentName} is ONBOARD the campus bus${input.busCode ? ` (${input.busCode})` : ''}.`;
  return [
    `LGU Smart AI Bus — boarding / location alert`,
    statusLine,
    ``,
    `1) Student location:`,
    input.studentLocationText,
    ``,
    `2) Driver location:`,
    input.driverLocationText || 'Driver location not available yet.',
    ``,
    `Live tracking (while driver website GPS is on): ${input.trackingUrl}`,
  ].join('\n');
}

export function buildGuardianWaUrl(phone: string, message: string): string | null {
  const to = toWhatsAppDigits(phone);
  if (!to || to.length < 11) return null;
  return `https://wa.me/${to}?text=${encodeURIComponent(message)}`;
}

export async function sendGuardianWhatsApp(
  env: EnvConfig,
  input: GuardianAlertInput,
): Promise<WhatsAppSendResult> {
  const message = buildGuardianMessage(input);
  const to = toWhatsAppDigits(input.guardianPhone);
  const waUrl = buildGuardianWaUrl(input.guardianPhone, message);

  if (!to) {
    return {
      sent: false,
      mode: 'logged',
      detail: 'Guardian WhatsApp number is missing or invalid',
      waUrl: null,
      guardianPhoneE164: null,
      message,
    };
  }

  // 1) Meta Cloud API (optional production credentials)
  const token = env.WHATSAPP_TOKEN;
  const phoneId = env.WHATSAPP_PHONE_NUMBER_ID;
  if (token && phoneId) {
    try {
      const res = await fetch(`https://graph.facebook.com/v21.0/${phoneId}/messages`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to,
          type: 'text',
          text: { body: message },
        }),
      });
      if (res.ok) {
        return {
          sent: true,
          mode: 'cloud_api',
          detail: 'Guardian notified automatically via WhatsApp Cloud API',
          waUrl: null,
          guardianPhoneE164: to,
          message,
        };
      }
      console.warn('[whatsapp] Cloud API failed', (await res.text()).slice(0, 200));
    } catch (err) {
      console.warn('[whatsapp] Cloud API error', err);
    }
  }

  // 2) Custom webhook gateway (optional)
  if (env.WHATSAPP_WEBHOOK_URL) {
    try {
      const res = await fetch(env.WHATSAPP_WEBHOOK_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ to, phone: to, message, text: message }),
      });
      if (res.ok) {
        return {
          sent: true,
          mode: 'webhook',
          detail: 'Guardian notified automatically via WhatsApp webhook',
          waUrl: null,
          guardianPhoneE164: to,
          message,
        };
      }
      console.warn('[whatsapp] webhook failed', (await res.text()).slice(0, 200));
    } catch (err) {
      console.warn('[whatsapp] webhook error', err);
    }
  }

  // 3) Linked WhatsApp Web session on this server (FYP default — true auto-send)
  if (env.WHATSAPP_WEB_ENABLED) {
    const web = await sendViaWhatsAppWeb(to, message);
    if (web.ok) {
      return {
        sent: true,
        mode: 'whatsapp_web',
        detail: 'Guardian notified automatically on WhatsApp (server-linked number)',
        waUrl: null,
        guardianPhoneE164: to,
        message,
      };
    }
    const link = getWhatsAppWebStatus();
    console.warn('[whatsapp] web gateway not ready', web.detail, link.status);
    return {
      sent: false,
      mode: 'wa_me',
      detail: `${web.detail}. Opening WhatsApp on this device as fallback — or Admin can scan Settings QR once for true auto-send.`,
      waUrl,
      guardianPhoneE164: to,
      message,
    };
  }

  // 4) No server sender configured — still return wa.me so the student device can alert the parent.
  return {
    sent: false,
    mode: 'wa_me',
    detail: 'Open WhatsApp to send boarding locations to the guardian.',
    waUrl,
    guardianPhoneE164: to,
    message,
  };
}
