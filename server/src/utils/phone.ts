/** Pakistan mobile: 03XXXXXXXXX (11) or 92XXXXXXXXXX (12). */
export const PK_PHONE_REGEX = /^(0\d{10}|92\d{10})$/;

export function normalizePhoneDigits(value: string): string {
  return String(value || '').replace(/\D/g, '');
}

export function isValidPkPhone(value: string): boolean {
  return PK_PHONE_REGEX.test(normalizePhoneDigits(value));
}
