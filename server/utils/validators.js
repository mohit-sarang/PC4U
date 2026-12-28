const PHONE_REGEX = /^[6-9]\d{9}$/;
const PIN_REGEX = /^[1-9]\d{5}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const NAME_REGEX = /^[a-zA-Z\s.'-]{2,60}$/;
const PLACE_REGEX = /^[a-zA-Z\s.-]{2,50}$/;

function validateFullName(val) {
  const trimmed = String(val || '').trim();
  if (!NAME_REGEX.test(trimmed)) {
    return 'Enter a valid full name (2–60 letters).';
  }
  return '';
}

function validateEmail(val) {
  const trimmed = String(val || '').trim();
  if (!EMAIL_REGEX.test(trimmed)) {
    return 'Enter a valid email address.';
  }
  return '';
}

function validatePhone(val, { required = true } = {}) {
  const trimmed = String(val || '').trim();
  if (!required && !trimmed) return '';
  if (!PHONE_REGEX.test(trimmed)) {
    return 'Enter a valid 10-digit mobile number.';
  }
  return '';
}

function validatePinCode(val, { required = true } = {}) {
  const trimmed = String(val || '').trim();
  if (!required && !trimmed) return '';
  if (!PIN_REGEX.test(trimmed)) {
    return 'Enter a valid 6-digit PIN code.';
  }
  return '';
}

function validateStreet(val, { required = true } = {}) {
  const trimmed = String(val || '').trim();
  if (!required && !trimmed) return '';
  if (trimmed.length < 5 || trimmed.length > 200) {
    return 'Enter a valid street address (min 5 characters).';
  }
  return '';
}

function validateCityOrState(val, label, { required = true } = {}) {
  const trimmed = String(val || '').trim();
  if (!required && !trimmed) return '';
  if (!PLACE_REGEX.test(trimmed)) {
    return `Enter a valid ${String(label || 'value').toLowerCase()}.`;
  }
  return '';
}

function validatePassword(val) {
  const str = String(val || '');
  if (str.length < 6 || str.trim() !== str) {
    return 'Password must be at least 6 characters with no leading/trailing spaces.';
  }
  return '';
}

module.exports = {
  PHONE_REGEX,
  PIN_REGEX,
  EMAIL_REGEX,
  NAME_REGEX,
  PLACE_REGEX,
  validateFullName,
  validateEmail,
  validatePhone,
  validatePinCode,
  validateStreet,
  validateCityOrState,
  validatePassword,
};
