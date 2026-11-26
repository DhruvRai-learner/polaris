import type { UserTheme } from '@/domain/types';

export const USER_CACHE_KEYS = [
  'polaris.targets.v1',
  'polaris.topicProgress.v1',
  'polaris.mocks.v1',
  'polaris.runs.v1',
  'polaris.attempts.v1',
  'polaris.events.v1',
  'polaris.mistakes.v1',
  'polaris.studyPlan.v1',
  'polaris.lastExportedAt.v1',
  'polaris.activeRun.v1',
  'polaris.profile.v1',
] as const;

export const TRACKER_CACHE_KEYS = [
  'polaris.sprintTopics.v1',
  'polaris.testSeries.v1',
  'polaris.customBlunders.v1',
  'polaris.resolvedBlunderIds.v1',
] as const;

export const DEVICE_CACHE_KEYS = [
  'polaris.theme.v1',
] as const;

export function clearUserLocalCaches(): void {
  if (typeof window === 'undefined') return;
  for (const key of [...USER_CACHE_KEYS, ...TRACKER_CACHE_KEYS]) {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Ignore errors in restricted storage environments
    }
  }
}

export function getStoredDeviceTheme(): UserTheme | null {
  if (typeof window === 'undefined') return null;
  try {
    const val = window.localStorage.getItem('polaris.theme.v1');
    if (val === 'light' || val === 'dark' || val === 'system') {
      return val;
    }
    return null;
  } catch {
    return null;
  }
}

export function setStoredDeviceTheme(theme: UserTheme): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem('polaris.theme.v1', theme);
  } catch {
    // Ignore storage errors
  }
}
