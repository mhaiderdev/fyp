/**
 * Roll format example: SP-23/BSCS/070
 * PREFIX-YY/DEPT/NNN  (letters-year / department letters / 3 digits)
 */
export const ROLL_NUMBER_REGEX = /^[A-Za-z]{2,}-\d{2}\/[A-Za-z]{2,}\/\d{3}$/;

/** Allow typing letters, digits, hyphen, slash — uppercase letters for consistency. */
export function sanitizeRollInput(value: string): string {
  return value
    .toUpperCase()
    .replace(/[^A-Z0-9\-/]/g, '')
    .slice(0, 32);
}

export function isValidRollNumber(value: string): boolean {
  return ROLL_NUMBER_REGEX.test(String(value || '').trim().toUpperCase());
}

export function rollNumberHint() {
  return 'Example: SP-23/BSCS/070';
}
