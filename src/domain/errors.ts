export type ErrorCategory = 'offline' | 'auth' | 'bad_input' | 'not_found' | 'server' | 'unknown';

interface ErrorLike {
  code?: unknown;
  message?: unknown;
}

function readCodeAndMessage(error: unknown): { code: string; message: string } {
  if (!error || typeof error !== 'object') {
    return { code: '', message: typeof error === 'string' ? error : '' };
  }
  const e = error as ErrorLike;
  return {
    code: typeof e.code === 'string' ? e.code.toLowerCase() : '',
    message: typeof e.message === 'string' ? e.message.toLowerCase() : '',
  };
}

export function classifyError(error: unknown): ErrorCategory {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return 'offline';
  }
  const { code, message } = readCodeAndMessage(error);
  const combined = `${code} ${message}`;

  if (
    combined.includes('network') ||
    combined.includes('offline') ||
    combined.includes('unavailable') ||
    combined.includes('failed to fetch')
  ) {
    return 'offline';
  }

  if (
    code.startsWith('auth/') ||
    combined.includes('permission-denied') ||
    combined.includes('unauthenticated') ||
    combined.includes('requires-recent-login')
  ) {
    return 'auth';
  }

  if (
    combined.includes('invalid-argument') ||
    combined.includes('invalid-email') ||
    combined.includes('weak-password') ||
    combined.includes('validation')
  ) {
    return 'bad_input';
  }

  if (combined.includes('not-found') || combined.includes('404')) {
    return 'not_found';
  }

  if (
    combined.includes('internal') ||
    combined.includes('deadline-exceeded') ||
    combined.includes('resource-exhausted') ||
    combined.includes('500') ||
    combined.includes('503')
  ) {
    return 'server';
  }

  return 'unknown';
}

const DEFAULT_MESSAGES: Record<ErrorCategory, string> = {
  offline: 'You appear to be offline. Your changes stay local until your connection returns.',
  auth: 'Sign-in check failed. Verify your credentials or sign in again and retry.',
  bad_input: 'Some fields look invalid. Check your entries and try again.',
  not_found: 'The requested record could not be found. Refresh and try again.',
  server: 'The service is temporarily unavailable. Wait a moment and retry.',
  unknown: 'Something went wrong. Try again.',
};

/**
 * Converts unknown runtime errors into plain-language user messages
 * without exposing raw stack traces or internal codes (SECURITY.md Section 8).
 */
export function toUserErrorMessage(error: unknown, fallback?: string): string {
  const category = classifyError(error);
  if (category === 'unknown' && fallback) {
    return fallback;
  }
  return DEFAULT_MESSAGES[category];
}
