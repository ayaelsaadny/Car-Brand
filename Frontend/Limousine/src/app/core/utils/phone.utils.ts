import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

/**
 * International phone validation (any country).
 *
 * Accepts:
 * - an optional "+" at the start (or "00" instead of "+")
 * - digits, spaces, dashes, dots and parentheses
 * - between 7 and 15 digits in total (the international E.164 maximum)
 *
 * Examples:
 * - +20 100 123 4567   (Egypt)
 * - +1 647 952 5412    (Canada / USA)
 * - +44 7911 123456    (UK)
 * - 0020 100 123 4567
 * - (647) 952-5412
 */
export const INTL_PHONE_REGEX = /^\+?[\d\s\-().]+$/;
export const INTL_PHONE_PATTERN_STR = '^\\+?[\\d\\s\\-().]+$';

const MIN_DIGITS = 7;
const MAX_DIGITS = 15;

/**
 * Validates whether the given string looks like a valid phone number from any country.
 */
export function isValidInternationalPhone(phone: string | null | undefined): boolean {
  if (!phone || !phone.trim()) return false;
  const v = phone.trim();
  if (!INTL_PHONE_REGEX.test(v)) return false;
  const digits = v.replace(/\D/g, '');
  return digits.length >= MIN_DIGITS && digits.length <= MAX_DIGITS;
}

/**
 * Angular ValidatorFn for reactive forms.
 */
export function internationalPhoneValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const val = control.value;
    if (!val || !val.toString().trim()) {
      return null; // Empty values handled by Validators.required if needed
    }
    return isValidInternationalPhone(val.toString()) ? null : { invalidPhone: true };
  };
}

/**
 * Cleans the phone for display: trims, collapses extra spaces,
 * and turns a leading "00" into "+" (e.g. 0020... becomes +20...).
 * The number itself is kept exactly as typed.
 */
export function formatInternationalPhone(value: string | null | undefined): string {
  if (!value) return '';
  let v = value.trim().replace(/\s+/g, ' ');
  if (v.startsWith('00')) v = '+' + v.slice(2).trimStart();
  return v;
}

/* ------------------------------------------------------------------
   Old names kept as aliases, so any file that still imports them
   keeps working, and now accepts numbers from any country too.
   ------------------------------------------------------------------ */
export const NA_PHONE_REGEX = INTL_PHONE_REGEX;
export const NA_PHONE_PATTERN_STR = INTL_PHONE_PATTERN_STR;
export const isValidNorthAmericanPhone = isValidInternationalPhone;
export const northAmericanPhoneValidator = internationalPhoneValidator;
export const formatNorthAmericanPhone = formatInternationalPhone;