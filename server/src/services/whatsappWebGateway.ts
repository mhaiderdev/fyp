import fs from 'fs';
import path from 'path';
import {
  makeWASocket,
  DisconnectReason,
  fetchLatestBaileysVersion,
  useMultiFileAuthState,
  type ConnectionState,
  type WASocket,
} from '@whiskeysockets/baileys';
import QRCode from 'qrcode';
import pino from 'pino';

type GatewayStatus = 'disabled' | 'starting' | 'qr' | 'ready' | 'disconnected';

let sock: WASocket | null = null;
let status: GatewayStatus = 'disabled';
let lastQrDataUrl: string | null = null;
let lastError: string | null = null;
let starting = false;
let restartTimer: NodeJS.Timeout | null = null;
let lastQrLogAt = 0;

const authDir = path.resolve(process.cwd(), 'data', 'whatsapp-auth');

function scheduleRestart(delayMs = 2500) {
  if (restartTimer) clearTimeout(restartTimer);
  restartTimer = setTimeout(() => {
    restartTimer = null;
    void startWhatsAppWebGateway();
  }, delayMs);
}

/** Link one university WhatsApp once (scan QR) — then server can auto-message guardians. */
export async function startWhatsAppWebGateway() {
  if (starting) return;
  if (status === 'ready' && sock) return;
  starting = true;
  status = 'starting';
  lastError = null;

  try {
    fs.mkdirSync(authDir, { recursive: true });
    const { state, saveCreds } = await useMultiFileAuthState(authDir);
    const { version } = await fetchLatestBaileysVersion();

    const socket = makeWASocket({
      version,
      auth: state,
      logger: pino({ level: 'silent' }),
      printQRInTerminal: false,
      syncFullHistory: false,
      markOnlineOnConnect: false,
    });
    sock = socket;

    socket.ev.on('creds.update', saveCreds);

    socket.ev.on('connection.update', (update: Partial<ConnectionState>) => {
      const { connection, lastDisconnect, qr } = update;

      if (qr) {
        void QRCode.toDataURL(qr, { margin: 2, width: 320 })
          .then((url: string) => {
            lastQrDataUrl = url;
            status = 'qr';
            // Avoid flooding the terminal — Baileys refreshes QR often while waiting.
            const now = Date.now();
            if (now - lastQrLogAt > 120_000) {
              lastQrLogAt = now;
              console.info(
                '[whatsapp-web] Waiting for link — open Admin → Settings and scan the WhatsApp QR (logged at most every 2 min)',
              );
            }
          })
          .catch((err: unknown) => {
            lastError = err instanceof Error ? err.message : 'QR encode failed';
          });
      }

      if (connection === 'open') {
        status = 'ready';
        lastQrDataUrl = null;
        lastError = null;
        lastQrLogAt = 0;
        console.info('[whatsapp-web] connected — guardian alerts will auto-send');
      }

      if (connection === 'close') {
        const code = (lastDisconnect?.error as { output?: { statusCode?: number } } | undefined)
          ?.output?.statusCode;
        const loggedOut = code === DisconnectReason.loggedOut;
        status = 'disconnected';
        sock = null;
        if (loggedOut) {
          lastError = 'WhatsApp logged out. Scan QR again in Admin Settings.';
          lastQrDataUrl = null;
          try {
            fs.rmSync(authDir, { recursive: true, force: true });
          } catch {
            // ignore
          }
          scheduleRestart(2000);
        } else {
          lastError = 'WhatsApp disconnected — reconnecting…';
          scheduleRestart(3000);
        }
      }
    });
  } catch (err) {
    status = 'disconnected';
    lastError = err instanceof Error ? err.message : 'WhatsApp gateway failed to start';
    console.warn('[whatsapp-web] start failed', lastError);
    scheduleRestart(8000);
  } finally {
    starting = false;
  }
}

export function getWhatsAppWebStatus() {
  return {
    status,
    ready: status === 'ready',
    qrDataUrl: lastQrDataUrl,
    detail:
      status === 'ready'
        ? 'Linked. Guardian boarding alerts send automatically (no student Send tap).'
        : status === 'qr'
          ? 'Scan this QR with the university WhatsApp phone (Linked devices).'
          : lastError || `WhatsApp gateway: ${status}`,
  };
}

export async function sendViaWhatsAppWeb(
  toDigits: string,
  text: string,
): Promise<{ ok: boolean; detail: string }> {
  if (!sock || status !== 'ready') {
    return {
      ok: false,
      detail:
        status === 'qr'
          ? 'WhatsApp not linked yet — admin must scan the QR in Settings'
          : 'WhatsApp auto-send gateway is not connected',
    };
  }
  try {
    const jid = `${toDigits}@s.whatsapp.net`;
    // Cap wait so student re-scan verify never hangs on a stuck Baileys send.
    await Promise.race([
      sock.sendMessage(jid, { text }),
      new Promise((_, reject) => {
        setTimeout(() => reject(new Error('WhatsApp send timed out')), 8000);
      }),
    ]);
    return { ok: true, detail: 'Sent via linked WhatsApp (auto)' };
  } catch (err) {
    return {
      ok: false,
      detail: err instanceof Error ? err.message : 'WhatsApp send failed',
    };
  }
}
