import { describe, expect, it } from 'vitest';
import { DEFAULT_ALLOWED_ORIGINS, parseAllowedOrigins } from './cors.util';

describe('parseAllowedOrigins', () => {
  it('falls back to the dev defaults when unset or empty', () => {
    expect(parseAllowedOrigins(undefined)).toEqual(DEFAULT_ALLOWED_ORIGINS);
    expect(parseAllowedOrigins('')).toEqual(DEFAULT_ALLOWED_ORIGINS);
    expect(parseAllowedOrigins('   ')).toEqual(DEFAULT_ALLOWED_ORIGINS);
    expect(parseAllowedOrigins(', ,')).toEqual(DEFAULT_ALLOWED_ORIGINS);
  });

  it('splits a comma-separated list and trims whitespace', () => {
    expect(
      parseAllowedOrigins('http://localhost:5173, http://localhost:3000'),
    ).toEqual(['http://localhost:5173', 'http://localhost:3000']);
  });

  it('removes trailing slashes so browser Origin values match', () => {
    expect(parseAllowedOrigins('http://localhost:5173/')).toEqual([
      'http://localhost:5173',
    ]);
    expect(parseAllowedOrigins('https://app.example.com///')).toEqual([
      'https://app.example.com',
    ]);
  });

  it('keeps distinct origins and drops blank entries', () => {
    expect(
      parseAllowedOrigins(
        ' http://localhost:5173/ ,, https://admin.example.com , ',
      ),
    ).toEqual(['http://localhost:5173', 'https://admin.example.com']);
  });
});
