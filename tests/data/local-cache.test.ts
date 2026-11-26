import { describe, it, expect, beforeEach } from 'vitest';
import {
  USER_CACHE_KEYS,
  DEVICE_CACHE_KEYS,
  clearUserLocalCaches,
  getStoredDeviceTheme,
  setStoredDeviceTheme,
} from '@/data/firestore/local-cache';
import { storageAdapter } from '@/data/firestore/storage-adapter';

describe('Local Cache Isolation (R1)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('defines exactly 11 user cache keys and 1 device theme key', () => {
    expect(USER_CACHE_KEYS).toHaveLength(11);
    expect(USER_CACHE_KEYS).toContain('polaris.targets.v1');
    expect(USER_CACHE_KEYS).toContain('polaris.topicProgress.v1');
    expect(USER_CACHE_KEYS).toContain('polaris.mocks.v1');
    expect(USER_CACHE_KEYS).toContain('polaris.runs.v1');
    expect(USER_CACHE_KEYS).toContain('polaris.attempts.v1');
    expect(USER_CACHE_KEYS).toContain('polaris.events.v1');
    expect(USER_CACHE_KEYS).toContain('polaris.mistakes.v1');
    expect(USER_CACHE_KEYS).toContain('polaris.studyPlan.v1');
    expect(USER_CACHE_KEYS).toContain('polaris.lastExportedAt.v1');
    expect(USER_CACHE_KEYS).toContain('polaris.activeRun.v1');
    expect(USER_CACHE_KEYS).toContain('polaris.profile.v1');

    expect(DEVICE_CACHE_KEYS).toContain('polaris.theme.v1');
    expect(DEVICE_CACHE_KEYS).toHaveLength(1);
  });

  it('clearUserLocalCaches wipes all 11 user keys while strictly preserving polaris.theme.v1', () => {
    // Populate all 11 user keys
    for (const key of USER_CACHE_KEYS) {
      localStorage.setItem(key, JSON.stringify({ key, val: 'cached-data' }));
    }

    // Set device theme key
    localStorage.setItem('polaris.theme.v1', 'dark');

    // Verify all keys are initially present
    for (const key of USER_CACHE_KEYS) {
      expect(localStorage.getItem(key)).not.toBeNull();
    }
    expect(localStorage.getItem('polaris.theme.v1')).toBe('dark');

    // Wipe user caches
    clearUserLocalCaches();

    // Verify all 11 user keys are null
    for (const key of USER_CACHE_KEYS) {
      expect(localStorage.getItem(key)).toBeNull();
    }

    // Verify device theme key is strictly preserved
    expect(localStorage.getItem('polaris.theme.v1')).toBe('dark');
  });

  it('storageAdapter.deleteAccountData() wipes cache keys and resets storage', () => {
    // Populate user cache keys
    for (const key of USER_CACHE_KEYS) {
      localStorage.setItem(key, JSON.stringify({ key, mock: true }));
    }
    localStorage.setItem('polaris.theme.v1', 'light');

    storageAdapter.deleteAccountData();

    // All user keys must be wiped
    for (const key of USER_CACHE_KEYS) {
      expect(localStorage.getItem(key)).toBeNull();
    }

    // Device theme remains preserved
    expect(localStorage.getItem('polaris.theme.v1')).toBe('light');

    // Memory state is reset to default
    const profile = storageAdapter.getProfile();
    expect(profile.displayName).toBe('Aspirant');
  });

  it('getStoredDeviceTheme and setStoredDeviceTheme operate on polaris.theme.v1', () => {
    expect(getStoredDeviceTheme()).toBeNull();

    setStoredDeviceTheme('dark');
    expect(localStorage.getItem('polaris.theme.v1')).toBe('dark');
    expect(getStoredDeviceTheme()).toBe('dark');

    setStoredDeviceTheme('light');
    expect(localStorage.getItem('polaris.theme.v1')).toBe('light');
    expect(getStoredDeviceTheme()).toBe('light');
  });

  it('saveToStorage synchronizes state slices to granular polaris.*.v1 keys', () => {
    storageAdapter.updateProfile({ displayName: 'Test Aspirant', theme: 'dark' });

    expect(localStorage.getItem('polaris.profile.v1')).not.toBeNull();
    const profileData = JSON.parse(localStorage.getItem('polaris.profile.v1')!);
    expect(profileData.displayName).toBe('Test Aspirant');
    expect(localStorage.getItem('polaris.theme.v1')).toBe('dark');
    expect(localStorage.getItem('polaris.targets.v1')).not.toBeNull();
  });
});
