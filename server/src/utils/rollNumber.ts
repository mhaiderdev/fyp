/** Example: SP-23/BSCS/070 */
export const ROLL_NUMBER_REGEX = /^[A-Za-z]{2,}-\d{2}\/[A-Za-z]{2,}\/\d{3}$/;

export function normalizeRollNumber(value: string): string {
  return String(value || '').trim().toUpperCase();
}

export function isValidRollNumber(value: string): boolean {
  return ROLL_NUMBER_REGEX.test(normalizeRollNumber(value));
}
