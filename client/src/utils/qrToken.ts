/** Normalize QR payload from camera, Google Lens, pasted text, or boarding URL. */
export function extractQrToken(raw: string): string {
  let token = String(raw || '')
    .trim()
    .replace(/^["'`]+|["'`]+$/g, '')
    .replace(/\s+/g, '');

  if (!token) return '';

  try {
    token = decodeURIComponent(token);
  } catch {
    // keep raw
  }

  // Full boarding URL: /boarding?token=... or /boarding/go?token=...
  try {
    if (token.includes('token=') || token.includes('://') || token.startsWith('/')) {
      const url = token.includes('://')
        ? new URL(token)
        : new URL(token, typeof window !== 'undefined' ? window.location.origin : 'http://localhost');
      const fromQuery = url.searchParams.get('token');
      if (fromQuery) return fromQuery.trim();
    }
  } catch {
    // fall through
  }

  // Manual "token=abc" fragment
  const match = token.match(/(?:^|[?&#])token=([^&]+)/i);
  if (match?.[1]) {
    try {
      return decodeURIComponent(match[1]).trim();
    } catch {
      return match[1].trim();
    }
  }

  return token;
}

/**
 * Stable QR payload students can scan with any camera app.
 * Uses /boarding/go so every phone-camera open remounts verify (re-scan works).
 */
export function buildTripQrPayload(token: string, origin = window.location.origin): string {
  const clean = extractQrToken(token) || token.trim();
  return `${origin.replace(/\/$/, '')}/boarding/go?token=${encodeURIComponent(clean)}`;
}
