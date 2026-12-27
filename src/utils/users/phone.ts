export const MAX_PHONE_LENGTH = 25;

/** De 7 a 15 dígitos (E.164), con `+` inicial, espacios, guiones o paréntesis. */
const PHONE_PATTERN = /^[+]?([ ()-]*[0-9]){7,15}[ ()-]*$/;

export const normalizePhone = (value: string): string => value.trim().replace(/\s+/g, ' ');

export const isValidPhone = (phone: string): boolean =>
  phone.length <= MAX_PHONE_LENGTH && PHONE_PATTERN.test(phone);
