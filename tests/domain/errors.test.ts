import { describe, expect, it } from 'vitest';
import { classifyError, toUserErrorMessage } from '@/domain/errors';

describe('errors domain mapper', () => {
  it('classifies network and offline errors', () => {
    expect(classifyError({ code: 'unavailable', message: 'Failed to fetch' })).toBe('offline');
    expect(toUserErrorMessage({ code: 'unavailable' })).toContain('offline');
  });

  it('classifies auth and permission errors', () => {
    expect(classifyError({ code: 'auth/wrong-password' })).toBe('auth');
    expect(classifyError({ code: 'permission-denied' })).toBe('auth');
  });

  it('classifies bad input, not found, and server errors', () => {
    expect(classifyError({ code: 'invalid-argument' })).toBe('bad_input');
    expect(classifyError({ code: 'not-found' })).toBe('not_found');
    expect(classifyError({ code: 'internal' })).toBe('server');
  });

  it('uses custom fallback for unknown errors without leaking raw text', () => {
    const msg = toUserErrorMessage(new Error('raw SQL stack trace'), 'Could not save mock test.');
    expect(msg).toBe('Could not save mock test.');
  });
});
