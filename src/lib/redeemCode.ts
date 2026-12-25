export const REDEEM_CODE_PATTERN = /^[A-Z0-9-]{4,32}$/;

export function normalizeRedeemCode(raw: string): string {
  return raw.trim().toUpperCase();
}

export function validateRedeemCode(raw: string): {
  valid: boolean;
  normalized: string;
  message?: string;
} {
  const normalized = normalizeRedeemCode(raw);
  if (!normalized) {
    return {
      valid: false,
      normalized,
      message: 'Enter a redeem code.',
    };
  }
  if (!REDEEM_CODE_PATTERN.test(normalized)) {
    return {
      valid: false,
      normalized,
      message: 'Codes must be 4–32 letters, numbers, or hyphens.',
    };
  }
  return {
    valid: true,
    normalized,
  };
}
