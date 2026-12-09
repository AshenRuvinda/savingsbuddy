const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_AVATAR_SIZE_BYTES = 2 * 1024 * 1024; // 2MB

export function validateAvatarFile(file) {
  if (!file) {
    return { valid: false, error: 'No file selected.' };
  }
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    return {
      valid: false,
      error: 'Invalid file type. Please upload a JPG, PNG, or WebP image.',
    };
  }
  if (file.size > MAX_AVATAR_SIZE_BYTES) {
    return {
      valid: false,
      error: 'File size exceeds 2MB limit. Please choose a smaller image.',
    };
  }
  return { valid: true, error: null };
}

export function validatePositiveAmount(value, fieldName = 'Amount') {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) {
    return `${fieldName} must be greater than 0.`;
  }
  return null;
}

export function validateNonNegativeAmount(value, fieldName = 'Amount') {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) {
    return `${fieldName} cannot be negative.`;
  }
  return null;
}
