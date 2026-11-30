/**
 * Legacy tables store money/quantities in varchar columns. Repositories convert at the boundary so the
 * API only ever sees numbers.
 */

/** DB value -> number. Empty/invalid -> 0; tolerates spaces and thousands separators. */
export function toNumber(value: unknown): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (typeof value !== 'string') return 0;
  const cleaned = value.trim().replace(/,/g, '');
  if (!cleaned) return 0;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

/** number -> varchar column value, rounded to 2 decimals without trailing zeros ('120', '12.5'). */
export function toDbNumber(value: number): string {
  return String(Math.round(value * 100) / 100);
}
