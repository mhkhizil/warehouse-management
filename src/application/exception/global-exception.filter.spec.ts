import { ArgumentsHost, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GlobalExceptionFilter } from './global-exception.filter';

function createHost() {
  const response = { status: vi.fn().mockReturnThis(), json: vi.fn() };
  const request = { method: 'POST', url: '/auth/login' };
  const host = {
    switchToHttp: () => ({
      getResponse: () => response,
      getRequest: () => request,
    }),
  } as unknown as ArgumentsHost;

  return { host, response };
}

describe('GlobalExceptionFilter', () => {
  let logger: Logger;

  beforeEach(() => {
    logger = {
      log: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    } as unknown as Logger;
  });

  it('logs unexpected errors (with stack) and returns a generic 500', () => {
    const { host, response } = createHost();
    const error = Object.assign(new Error('getaddrinfo ENOTFOUND db.host'), {
      code: 'ENOTFOUND',
    });

    new GlobalExceptionFilter(logger).catch(error, host);

    expect(response.status).toHaveBeenCalledWith(500);
    expect(logger.error).toHaveBeenCalledTimes(1);
    const [logMessage, logStack] = (logger.error as any).mock.calls[0];
    expect(logMessage).toContain('POST /auth/login');
    expect(logMessage).toContain('ENOTFOUND');
    expect(logStack).toContain('ENOTFOUND');

    const body = (response.json as any).mock.calls[0][0];
    expect(body.code).toBe(500);
    expect(body.message).toBe('unexpected error occur');
    // NODE_ENV is 'test' here, so the detail is exposed for debugging only.
    expect(body.error).toBe('getaddrinfo ENOTFOUND db.host');
  });

  it('keeps HttpException status/message and logs at warn level', () => {
    const { host, response } = createHost();

    new GlobalExceptionFilter(logger).catch(
      new HttpException('Invalid CSRF token', HttpStatus.FORBIDDEN),
      host,
    );

    expect(response.status).toHaveBeenCalledWith(403);
    expect(logger.warn).toHaveBeenCalledTimes(1);
    expect((response.json as any).mock.calls[0][0].message).toBe(
      'Invalid CSRF token',
    );
  });

  it('joins array messages from validation errors', () => {
    const { host, response } = createHost();

    new GlobalExceptionFilter(logger).catch(
      new HttpException(
        { message: ['email must be an email', 'password too short'] },
        HttpStatus.NOT_ACCEPTABLE,
      ),
      host,
    );

    expect(response.status).toHaveBeenCalledWith(406);
    expect((response.json as any).mock.calls[0][0].message).toBe(
      'email must be an email, password too short',
    );
  });
});
