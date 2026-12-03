/** Pakistan mobile: 03XXXXXXXXX (11) or 92XXXXXXXXXX (12). Digits only. */
export const PK_PHONE_REGEX = /^(0\d{10}|92\d{10})$/;

export function sanitizePhoneInput(value: string): string {
  return value.replace(/\D/g, '').slice(0, 12);
}

/** Local display while typing: 0300-0000000 */
export function formatLocalPkPhoneInput(value: string): string {
  const digits = String(value || '').replace(/\D/g, '').slice(0, 11);
  if (digits.length <= 4) return digits;
  return `${digits.slice(0, 4)}-${digits.slice(4)}`;
}

export function isValidPkPhone(value: string): boolean {
  return PK_PHONE_REGEX.test(String(value || '').replace(/\D/g, ''));
}

export function phoneHint() {
  return 'Use 0300-0000000 (or 923084456467)';
}
