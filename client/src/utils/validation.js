// Input Sanitizers (for live onChange masking)
export function sanitizePhone(value) {
  return String(value || '').replace(/\D/g, '').slice(0, 10);
}

export function normalizeInitialPhone(value) {
  const digits = String(value || '').replace(/\D/g, '');
  if (digits.length > 10 && digits.startsWith('91')) {
    return digits.slice(2, 12);
  }
  return digits.slice(0, 10);
}

export function sanitizePinCode(value) {
  return String(value || '').replace(/\D/g, '').slice(0, 6);
}

export function sanitizeLettersOnly(value) {
  return String(value || '').replace(/[^a-zA-Z\s.'-]/g, '');
}

export function maskPhoneInput(rawValue) {
  const raw = String(rawValue || '');
  const hasNonDigit = /\D/.test(raw);
  const digits = raw.replace(/\D/g, '');
  const tooLong = digits.length > 10;
  return {
    value: digits.slice(0, 10),
    warning: hasNonDigit ? 'Numbers only.' : tooLong ? 'Maximum 10 digits.' : '',
  };
}

export function maskPinCodeInput(rawValue) {
  const raw = String(rawValue || '');
  const hasNonDigit = /\D/.test(raw);
  const digits = raw.replace(/\D/g, '');
  const tooLong = digits.length > 6;
  return {
    value: digits.slice(0, 6),
    warning: hasNonDigit ? 'Numbers only.' : tooLong ? 'Maximum 6 digits.' : '',
  };
}

export function maskLettersOnlyInput(rawValue) {
  const raw = String(rawValue || '');
  const hasInvalid = /[^a-zA-Z\s.'-]/.test(raw);
  return {
    value: raw.replace(/[^a-zA-Z\s.'-]/g, ''),
    warning: hasInvalid ? 'Letters only.' : '',
  };
}

// Strict Field Validators (return '' if valid, or error message)
const FULL_NAME_REGEX = /^[a-zA-Z\s.'-]{2,60}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^[6-9]\d{9}$/;
const PIN_REGEX = /^[1-9]\d{5}$/;
const PLACE_REGEX = /^[a-zA-Z\s.-]{2,50}$/;

export function validateFullName(val) {
  const trimmed = String(val || '').trim();
  if (!FULL_NAME_REGEX.test(trimmed)) {
    return 'Enter a valid full name (2–60 letters).';
  }
  return '';
}

export function validateEmail(val) {
  const trimmed = String(val || '').trim();
  if (!EMAIL_REGEX.test(trimmed)) {
    return 'Enter a valid email address.';
  }
  return '';
}

export function validatePhone(val, { required = true } = {}) {
  const trimmed = String(val || '').trim();
  if (!required && !trimmed) return '';
  if (!PHONE_REGEX.test(trimmed)) {
    return 'Enter a valid 10-digit mobile number.';
  }
  return '';
}

export function validatePinCode(val, { required = true } = {}) {
  const trimmed = String(val || '').trim();
  if (!required && !trimmed) return '';
  if (!PIN_REGEX.test(trimmed)) {
    return 'Enter a valid 6-digit PIN code.';
  }
  return '';
}

export function validateStreet(val, { required = true } = {}) {
  const trimmed = String(val || '').trim();
  if (!required && !trimmed) return '';
  if (trimmed.length < 5 || trimmed.length > 200) {
    return 'Enter a valid street address (min 5 characters).';
  }
  return '';
}

export function validateCityOrState(val, label, { required = true } = {}) {
  const trimmed = String(val || '').trim();
  if (!required && !trimmed) return '';
  if (!PLACE_REGEX.test(trimmed)) {
    return `Enter a valid ${String(label || 'value').toLowerCase()}.`;
  }
  return '';
}

export function validatePassword(val) {
  const str = String(val || '');
  if (str.length < 6 || str.trim() !== str) {
    return 'Password must be at least 6 characters with no leading/trailing spaces.';
  }
  return '';
}
