import { randomInt } from 'node:crypto';

// PostgreSQL INTEGER limits
export const MIN_ALLOWED = -2147483648;
export const MAX_ALLOWED = 2147483647;

const isAllowed = (n) => Number.isInteger(n) && n >= MIN_ALLOWED && n <= MAX_ALLOWED;

export function rangeError(min, max) {
  if (!isAllowed(min) || !isAllowed(max))
    return `Enter whole numbers from ${MIN_ALLOWED} to ${MAX_ALLOWED}.`;
  if (min > max) return 'Minimum cannot be greater than maximum.';
  return null;
}

// randomInt is unbiased and its upper bound is exclusive, hence max + 1
export function generateWinner(min, max) {
  const error = rangeError(min, max);
  if (error) throw new Error(error);
  return randomInt(min, max + 1);
}