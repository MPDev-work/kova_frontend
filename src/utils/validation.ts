const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_ALLOWED_CHARS = /^[+\d\s().-]+$/;

export function isValidEmail(raw: string): boolean {
  return EMAIL_REGEX.test(raw.trim());
}

export function isValidPhoneNumber(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || !PHONE_ALLOWED_CHARS.test(trimmed)) return false;
  const digits = trimmed.replace(/\D/g, '');
  return digits.length >= 8 && digits.length <= 15;
}

export function validateAddressFields(input: {
  full_name: string;
  phone: string;
  province: string;
  address_line_1: string;
  shipping_method_id?: number | null;
  requireShippingMethod?: boolean;
}): Record<string, string> {
  const errors: Record<string, string> = {};
  const fullName = input.full_name.trim();
  const phone = input.phone.trim();
  const street = input.address_line_1.trim();

  if (!fullName) {
    errors.full_name = 'Please enter the recipient full name.';
  } else if (fullName.length > 100) {
    errors.full_name = 'Full name must be 100 characters or fewer.';
  }

  if (!phone) {
    errors.phone = 'Please enter a phone number.';
  } else if (!isValidPhoneNumber(phone)) {
    errors.phone = 'Please enter a valid phone number (e.g. 012 345 678 or +855 12 345 678).';
  }

  if (!input.province.trim()) {
    errors.province = 'Please select a province.';
  }

  if (!street) {
    errors.address_line_1 = 'Please enter a street address.';
  } else if (street.length < 3) {
    errors.address_line_1 = 'Street address must be at least 3 characters.';
  }

  if (input.requireShippingMethod && !input.shipping_method_id) {
    errors.shipping_method_id = 'Please select a delivery method.';
  }

  return errors;
}
