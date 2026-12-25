export const USERNAME_PATTERN = /^[a-z0-9_]{3,24}$/;
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const MIN_PASSWORD_LENGTH = 8;
export const MAX_PASSWORD_LENGTH = 128;

export type ValidationResult =
  | { valid: true }
  | { valid: false; message: string };

export function normalizeUsername(input: string): string {
  return input.trim().toLowerCase();
}

export function normalizeEmail(input: string): string {
  return input.trim().toLowerCase();
}

export function validateUsername(raw: string): ValidationResult {
  const value = raw.trim();
  if (!value) {
    return { valid: false, message: 'Username is required.' };
  }
  if (value.length < 3 || value.length > 24) {
    return {
      valid: false,
      message: 'Username must be between 3 and 24 characters.',
    };
  }
  if (!USERNAME_PATTERN.test(value)) {
    return {
      valid: false,
      message:
        'Use only lowercase letters, numbers, and underscores.',
    };
  }
  return { valid: true };
}

export function validateIdentifier(raw: string): ValidationResult {
  const value = raw.trim();
  if (!value) {
    return { valid: false, message: 'Enter your username or email.' };
  }
  if (value.length > 160) {
    return { valid: false, message: 'Username or email is too long.' };
  }
  if (value.includes('@')) {
    if (!EMAIL_PATTERN.test(value)) {
      return { valid: false, message: 'Enter a valid email address.' };
    }
    return { valid: true };
  }
  return { valid: true };
}

export function validateEmail(raw: string): ValidationResult {
  const value = normalizeEmail(raw);
  if (!value) {
    return { valid: false, message: 'Email address is required.' };
  }
  if (value.length > 160 || !EMAIL_PATTERN.test(value)) {
    return { valid: false, message: 'Enter a valid email address.' };
  }
  return { valid: true };
}

export function validatePassword(raw: string): ValidationResult {
  if (!raw) {
    return { valid: false, message: 'Password is required.' };
  }
  if (raw.length < MIN_PASSWORD_LENGTH) {
    return {
      valid: false,
      message: `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`,
    };
  }
  if (raw.length > MAX_PASSWORD_LENGTH) {
    return {
      valid: false,
      message: `Password must be at most ${MAX_PASSWORD_LENGTH} characters.`,
    };
  }
  return { valid: true };
}

export function validateConfirmPassword(
  password: string,
  confirmPassword: string
): ValidationResult {
  if (!confirmPassword) {
    return { valid: false, message: 'Confirm your password.' };
  }
  if (password !== confirmPassword) {
    return { valid: false, message: 'Passwords do not match.' };
  }
  return { valid: true };
}

export function evaluatePasswordStrength(password: string): {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
} {
  if (!password) {
    return { score: 0, label: '' };
  }
  let points = 0;
  if (password.length >= 8) points += 1;
  if (password.length >= 12) points += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) points += 1;
  if (/\d/.test(password) && /[^a-zA-Z0-9]/.test(password)) points += 1;

  if (points <= 1) return { score: 1, label: 'Weak' };
  if (points === 2) return { score: 2, label: 'Fair' };
  if (points === 3) return { score: 3, label: 'Good' };
  return { score: 4, label: 'Strong' };
}

export type RoutePath =
  | '/auth/login'
  | '/auth/register'
  | '/auth/forgot-password'
  | '/auth/tos'
  | '/auth/terms'
  | '/dashboard'
  | '/account';

export function resolveRoutePath(pathname: string): RoutePath {
  const cleaned = pathname.replace(/\/+$/, '') || '/';
  if (cleaned === '/dashboard' || cleaned.startsWith('/dashboard/')) {
    return '/dashboard';
  }
  switch (cleaned) {
    case '/auth/register':
    case '/register':
    case '/signup':
      return '/auth/register';
    case '/auth/forgot-password':
    case '/forgot-password':
      return '/auth/forgot-password';
    case '/auth/tos':
    case '/tos':
      return '/auth/tos';
    case '/auth/terms':
    case '/auth/privacy':
    case '/privacy':
    case '/terms':
      return '/auth/terms';
    case '/account':
      return '/account';
    case '/auth/login':
    case '/login':
    case '/':
    default:
      return '/auth/login';
  }
}

export function generateSecurePassword(length = 16): string {
  const lowers = 'abcdefghijkmnopqrstuvwxyz';
  const uppers = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const digits = '23456789';
  const symbols = '!@#$%^&*-_=+';
  const all = lowers + uppers + digits + symbols;

  const targetLen = Math.max(12, Math.min(32, length));
  const randomBytes = new Uint32Array(targetLen);
  globalThis.crypto.getRandomValues(randomBytes);

  const chars: string[] = [
    lowers[randomBytes[0] % lowers.length],
    uppers[randomBytes[1] % uppers.length],
    digits[randomBytes[2] % digits.length],
    symbols[randomBytes[3] % symbols.length],
  ];

  for (let i = 4; i < targetLen; i += 1) {
    chars.push(all[randomBytes[i] % all.length]);
  }

  // Fisher-Yates shuffle using Web Crypto
  const shuffleBytes = new Uint32Array(targetLen);
  globalThis.crypto.getRandomValues(shuffleBytes);
  for (let i = targetLen - 1; i > 0; i -= 1) {
    const j = shuffleBytes[i] % (i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }

  return chars.join('');
}
