/** Punjab motor vehicle plate: AAA-00-0000 (e.g. LEA-22-1234). */
export const PUNJAB_PLATE_REGEX = /^[A-Z]{3}-\d{2}-\d{4}$/;

export function plateHint() {
  return 'Use Punjab format AAA-00-0000 (e.g. LEA-22-1234)';
}

/** Uppercase letters/digits; auto-insert hyphens as AAA-00-0000. */
export function sanitizePunjabPlateInput(value: string): string {
  const cleaned = String(value || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 9);
  const letters = (cleaned.match(/^[A-Z]{0,3}/)?.[0] ?? '');
  const digits = cleaned.slice(letters.length).replace(/\D/g, '').slice(0, 6);

  if (!letters) return '';
  if (digits.length === 0) return letters.length === 3 ? `${letters}-` : letters;
  if (digits.length <= 2) return `${letters}-${digits}`;
  return `${letters}-${digits.slice(0, 2)}-${digits.slice(2)}`;
}

export function isValidPunjabPlate(value: string): boolean {
  return PUNJAB_PLATE_REGEX.test(String(value || '').trim().toUpperCase());
}
