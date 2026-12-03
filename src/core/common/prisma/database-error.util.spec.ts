import { describe, expect, it } from 'vitest';
import { summarizeDatabaseError } from './database-error.util';

describe('summarizeDatabaseError', () => {
  it('collapses multi-line Prisma messages and extracts the adapter cause', () => {
    const error = Object.assign(new Error('\nInvalid invocation:\n\nRaw query failed. Code: `N/A`. Message: `Can\'t reach database server at db.x.supabase.co`\n'), {
      code: 'P2010',
      meta: {
        driverAdapterError: {
          cause: { kind: 'DatabaseNotReachable', host: 'db.x.supabase.co' },
        },
      },
    });

    const summary = summarizeDatabaseError(error);

    expect(summary.code).toBe('P2010');
    expect(summary.message).toBe(
      "Invalid invocation: Raw query failed. Code: `N/A`. Message: `Can't reach database server at db.x.supabase.co` | DatabaseNotReachable host=db.x.supabase.co",
    );
    expect(summary.message).not.toContain('\n');
  });

  it('handles plain errors and non-errors', () => {
    expect(summarizeDatabaseError(new Error('boom')).message).toBe('boom');
    expect(summarizeDatabaseError('boom')).toEqual({ message: 'boom' });
    expect(summarizeDatabaseError(undefined)).toEqual({ message: 'undefined' });
  });

  it('falls back when the error has no message', () => {
    expect(summarizeDatabaseError({ code: 'P1001' })).toEqual({
      code: 'P1001',
      message: 'Unknown database error',
    });
  });
});
