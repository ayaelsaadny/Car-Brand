import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

// Any country: optional + at the start, then digits, spaces, dashes, dots or brackets
export const NA_PHONE_REGEX = /^\+?[\d\s\-().]+$/;
export const NA_PHONE_PATTERN_STR = '^\\+?[\\d\\s\\-().]+$';

/** Accepts any phone number with 7 to 15 digits */
export function isValidNorthAmericanPhone(phone: string | null | undefined): boolean {
  const value = (phone || '').trim();
  if (!NA_PHONE_REGEX.test(value)) return false;
  const digits = value.replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 15;
}

/** Angular ValidatorFn for reactive forms */
export function northAmericanPhoneValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const val = control.value;
    if (!val || !val.toString().trim()) return null;
    return isValidNorthAmericanPhone(val.toString()) ? null : { invalidPhone: true };
  };
}

/** Keeps the number as typed, only cleans extra spaces and turns a leading 00 into + */
export function formatNorthAmericanPhone(value: string | null | undefined): string {
  return (value || '').trim().replace(/\s+/g, ' ').replace(/^00/, '+');
}
