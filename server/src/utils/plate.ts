/** Punjab motor vehicle plate: AAA-00-0000 (e.g. LEA-22-1234). */
export const PUNJAB_PLATE_REGEX = /^[A-Z]{3}-\d{2}-\d{4}$/;

export function normalizePunjabPlate(value: string): string {
  return String(value || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .replace(/^([A-Z]{3})(\d{2})(\d{4})$/, '$1-$2-$3')
    .trim();
}

export function isValidPunjabPlate(value: string): boolean {
  return PUNJAB_PLATE_REGEX.test(normalizePunjabPlate(value));
}
