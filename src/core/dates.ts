const pad = (n: number) => String(n).padStart(2, '0');

/**
 * Server-local calendar date as YYYY-MM-DD. This is the Node process's local date (set `TZ=Asia/Kolkata` on the
 * host/container), NOT the MySQL session date (the DB container runs in UTC, which is still "yesterday" in India before 05:30).
 */
export const localYmd = (d: Date = new Date()): string => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
