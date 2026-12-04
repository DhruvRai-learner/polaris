import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { selectTheme } from '@/ui/selectTheme';
import { storageAdapter } from '@/data/storage/storage-adapter';
import { getStoredDeviceTheme } from '@/data/firestore/local-cache';

describe('selectTheme View Transition helper', () => {
  beforeEach(() => {
    storageAdapter.deleteAccountData();
  });

  it('updates profile and device cache cleanly when View Transitions API is unavailable', () => {
    render(
      <button type="button" onClick={(e) => selectTheme('carbon-obsidian', e)}>
        Apply Obsidian
      </button>,
    );

    fireEvent.click(screen.getByRole('button', { name: /Apply Obsidian/i }));
    expect(storageAdapter.getProfile().theme).toBe('carbon-obsidian');
    expect(getStoredDeviceTheme()).toBe('carbon-obsidian');
  });

  it('uses startViewTransition with origin coordinates when supported and motion is not reduced', () => {
    const startViewTransition = vi.fn(({ update }: { update: () => void }) => {
      update();
      return { ready: Promise.resolve() };
    });
    Object.defineProperty(document, 'startViewTransition', {
      configurable: true,
      writable: true,
      value: startViewTransition,
    });
    const origCss = window.CSS;
    Object.defineProperty(window, 'CSS', {
      configurable: true,
      writable: true,
      value: { supports: vi.fn().mockReturnValue(true) },
    });
    const matchSpy = vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));

    render(
      <button type="button" onClick={(e) => selectTheme('swiss-tear-sheet', e)}>
        Apply Swiss
      </button>,
    );
    fireEvent.click(screen.getByRole('button', { name: /Apply Swiss/i }), {
      detail: 1,
      clientX: 120,
      clientY: 45,
    });

    expect(startViewTransition).toHaveBeenCalledTimes(1);
    expect(document.documentElement.style.getPropertyValue('--ink-origin-x')).toBe('120px');
    expect(document.documentElement.style.getPropertyValue('--ink-origin-y')).toBe('45px');
    expect(storageAdapter.getProfile().theme).toBe('swiss-tear-sheet');

    matchSpy.mockRestore();
    Object.defineProperty(window, 'CSS', { configurable: true, writable: true, value: origCss });
    delete (document as { startViewTransition?: unknown }).startViewTransition;
  });
});
