/** Pakistani CNIC: 35201-8337506-3 */
export const CNIC_REGEX = /^\d{5}-\d{7}-\d$/;

export function formatCnic(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 13);
  if (digits.length !== 13) return raw.trim();
  return `${digits.slice(0, 5)}-${digits.slice(5, 12)}-${digits.slice(12)}`;
}

export function cnicDigits(raw: string): string {
  return raw.replace(/\D/g, '');
}
