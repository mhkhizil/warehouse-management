export interface DatabaseErrorSummary {
  code?: string;
  message: string;
}

/**
 * Turns Prisma/pg errors into a single-line summary suitable for logs.
 *
 * Prisma 7 wraps driver errors (via the pg adapter) in a
 * `PrismaClientKnownRequestError` whose message is multi-line and whose
 * `meta.driverAdapterError.cause` carries the useful bits — e.g.
 * `{ kind: 'DatabaseNotReachable', host: 'db.xxx.supabase.co' }`.
 */
export function summarizeDatabaseError(error: unknown): DatabaseErrorSummary {
  if (!error || typeof error !== 'object') {
    return { message: String(error) };
  }

  const { code, message, meta } = error as {
    code?: unknown;
    message?: unknown;
    meta?: {
      driverAdapterError?: {
        cause?: { kind?: unknown; host?: unknown };
      };
    };
  };

  const adapterCause = meta?.driverAdapterError?.cause;
  const details = [
    adapterCause?.kind ? String(adapterCause.kind) : undefined,
    adapterCause?.host ? `host=${adapterCause.host}` : undefined,
  ].filter(Boolean);

  const reason =
    typeof message === 'string' && message.trim()
      ? message.replace(/\s+/g, ' ').trim()
      : 'Unknown database error';

  return {
    code: typeof code === 'string' ? code : undefined,
    message: [reason, details.join(' ')].filter(Boolean).join(' | '),
  };
}
