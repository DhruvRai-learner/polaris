import type { LayoutMode, UserTheme } from '@/domain/types';
import { isValidLayoutMode, isValidUserTheme } from '@/domain/themes';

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

export const DEVICE_LAYOUT_KEY = 'polaris.layout.v1';

export function clearUserLocalCaches(): void {
  if (typeof window === 'undefined') return;
  for (const key of [...USER_CACHE_KEYS, ...TRACKER_CACHE_KEYS]) {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Ignore errors in restricted storage environments
    }
  }
  try {
    const dynamicKeys: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (
        k &&
      (k.startsWith('polaris.drafts.') || k.startsWith('polaris.formulaPins.') ||
          k === 'polaris.pre-redesign.v1' ||
          k === 'polaris.adaptive.v1' ||
          k.startsWith('polaris.consent.account.') ||
          k.startsWith('polaris.accountKnownIds.') ||
          k.startsWith('polaris.accountDeclinedIds.'))
      ) {
        dynamicKeys.push(k);
      }
    }
    for (const k of dynamicKeys) {
      window.localStorage.removeItem(k);
    }
  } catch {
    // Ignore errors in restricted storage environments
  }
}

export function getStoredDeviceTheme(): UserTheme | null {
  if (typeof window === 'undefined') return null;
  try {
    const val = window.localStorage.getItem('polaris.theme.v1');
    return isValidUserTheme(val) ? val : null;
  } catch {
    return null;
  }
}

export function setStoredDeviceTheme(theme: UserTheme): void {
  if (typeof window === 'undefined' || !isValidUserTheme(theme)) return;
  try {
    window.localStorage.setItem('polaris.theme.v1', theme);
  } catch {
    // Ignore storage errors
  }
}

export function getStoredDeviceLayout(): LayoutMode | null {
  if (typeof window === 'undefined') return null;
  try {
    const val = window.localStorage.getItem(DEVICE_LAYOUT_KEY);
    return isValidLayoutMode(val) ? val : null;
  } catch {
    return null;
  }
}

export function setStoredDeviceLayout(layout: LayoutMode): void {
  if (typeof window === 'undefined' || !isValidLayoutMode(layout)) return;
  try {
    window.localStorage.setItem(DEVICE_LAYOUT_KEY, layout);
  } catch {
    // Ignore storage errors
  }
}
