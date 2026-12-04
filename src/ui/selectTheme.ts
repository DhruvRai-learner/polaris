import type { MouseEvent } from 'react';
import { flushSync } from 'react-dom';
import { setStoredDeviceTheme } from '@/data/firestore/local-cache';
import { storageAdapter } from '@/data/storage/storage-adapter';
import type { UserTheme } from '@/domain/types';

let latestSelection = 0;

/**
 * Applies the selected theme using the View Transitions API radial ink reveal
 * when supported and motion is not reduced, syncing both profile and device cache.
 */
export function selectTheme(theme: UserTheme, event: MouseEvent<HTMLButtonElement>): void {
  const selection = ++latestSelection;
  if (storageAdapter.getProfile().theme === theme) {
    return;
  }

  const apply = () => {
    if (selection === latestSelection) {
      storageAdapter.updateProfile({ theme });
      setStoredDeviceTheme(theme);
    }
  };

  if (
    typeof document === 'undefined' ||
    !document.startViewTransition ||
    !window.CSS?.supports('selector(:active-view-transition-type(theme-ink))') ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    apply();
    return;
  }

  const bounds = event.currentTarget.getBoundingClientRect();
  const x = event.detail ? event.clientX : bounds.left + bounds.width / 2;
  const y = event.detail ? event.clientY : bounds.top + bounds.height / 2;
  const root = document.documentElement;
  root.style.setProperty('--ink-origin-x', `${x}px`);
  root.style.setProperty('--ink-origin-y', `${y}px`);
  const transition = document.startViewTransition({
    types: ['theme-ink'],
    update: () => flushSync(apply),
  });
  // Browsers can skip the animation while still applying the selection.
  void transition.ready.catch(() => {});
}
