/** Pakistani CNIC stored as 35201-8337506-3 */
export const CNIC_PATTERN = /^\d{5}-\d{7}-\d$/;

export function formatCnic(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 13);
  const part1 = digits.slice(0, 5);
  const part2 = digits.slice(5, 12);
  const part3 = digits.slice(12, 13);
  if (digits.length <= 5) return part1;
  if (digits.length <= 12) return `${part1}-${part2}`;
  return `${part1}-${part2}-${part3}`;
}

export function isValidCnic(value: string): boolean {
  return CNIC_PATTERN.test(value.trim());
}
