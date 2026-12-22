/** Numer telefonu: 9 cyfr (Polska) albo do 15 cyfr z numerem kierunkowym. */
export function validPhone(v: string): boolean {
  const digits = v.replace(/\D/g, '');
  return digits.length >= 9 && digits.length <= 15;
}
