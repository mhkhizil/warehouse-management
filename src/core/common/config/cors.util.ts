export const DEFAULT_ALLOWED_ORIGINS = [
  // NestJS default dev ports
  'http://localhost:3000',
  'http://localhost:3001',
  // Vite dev server
  'http://localhost:5173',
];

/**
 * Parses the comma-separated `ALLOWED_ORIGINS` value into the list passed to
 * `app.enableCors({ origin })`.
 *
 * Browsers send `Origin: http://host:port` with **no trailing slash**, and the
 * `cors` package compares strings exactly. Values are therefore trimmed and
 * stripped of trailing slashes so a typo like `http://localhost:5173/` does not
 * silently disable CORS for that origin.
 */
export function parseAllowedOrigins(raw?: string): string[] {
  const origins = (raw ?? '')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  return origins.length ? origins : [...DEFAULT_ALLOWED_ORIGINS];
}
