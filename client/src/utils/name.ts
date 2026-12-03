/** Letters only (A–Z / a–z). Used for First name / Last name fields. */
export const ALPHABET_ONLY = /^[A-Za-z]+$/;

/** Full name / bus name: letters with single spaces between words. */
export const ALPHABET_WORDS = /^[A-Za-z]+(?: [A-Za-z]+)*$/;
export const ALPHABET_FULL_NAME = /^[A-Za-z]+(?: [A-Za-z]+)+$/;

/** Keep only alphabetic characters while typing. */
export function sanitizeAlphabetInput(value: string): string {
  return value.replace(/[^A-Za-z]/g, '');
}

/** Letters and spaces only (collapse repeats). */
export function sanitizeAlphabetWords(value: string): string {
  return value.replace(/[^A-Za-z ]+/g, '').replace(/ {2,}/g, ' ');
}

export function isAlphabetName(value: string): boolean {
  return ALPHABET_ONLY.test(value.trim());
}

export function isAlphabetFullName(value: string): boolean {
  return ALPHABET_FULL_NAME.test(value.trim());
}

export function isAlphabetWords(value: string): boolean {
  return ALPHABET_WORDS.test(value.trim());
}

export function joinFullName(firstName: string, lastName: string): string {
  return `${firstName.trim()} ${lastName.trim()}`.trim();
}
