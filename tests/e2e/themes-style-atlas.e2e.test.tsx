import { act, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TRACKER_CACHE_KEYS, USER_CACHE_KEYS } from '@/data/firestore/local-cache';
import { storageAdapter } from '@/data/storage/storage-adapter';
import {
  coldStartReloadApp,
  createJsonBackupFile,
  mockClipboard,
  mountApp,
  navigateViaShell,
  resetE2EState,
  seedLegacyV1Storage,
  setMatchMediaState,
} from './helpers/e2e-harness';

interface StyleAtlasThemeSpec {
  id: string;
  labelPattern: RegExp;
  category: 'light' | 'dark' | 'study';
  accentHex: string;
}

const ALL_THEMES: readonly StyleAtlasThemeSpec[] = [
  {
    id: 'light',
    labelPattern: /Polaris Light|Light \(Warm Cream Paper\)/i,
    category: 'light',
    accentHex: '#07553f',
  },
  {
    id: 'dark',
    labelPattern: /Polaris Dark|Dark \(Forest Warm Dark\)/i,
    category: 'dark',
    accentHex: '#efc56d',
  },
  {
    id: 'swiss-tear-sheet',
    labelPattern: /Swiss Tear-Sheet/i,
    category: 'light',
    accentHex: '#b91c1c',
  },
  {
    id: 'bipolar-monochrome',
    labelPattern: /Bipolar Monochrome/i,
    category: 'light',
    accentHex: '#171717',
  },
  {
    id: 'carbon-obsidian',
    labelPattern: /Carbon Obsidian/i,
    category: 'dark',
    accentHex: '#e0a952',
  },
  {
    id: 'vintage-engineering',
    labelPattern: /Vintage Engineering Atlas/i,
    category: 'study',
    accentHex: '#1e5650',
  },
  {
    id: 'editorial-ivory',
    labelPattern: /Editorial Ivory & Burgundy/i,
    category: 'study',
    accentHex: '#7a1f2b',
  },
  {
    id: 'fountain-pen',
    labelPattern: /Fountain-Pen Notebook/i,
    category: 'study',
    accentHex: '#6e3b1e',
  },
];

const PURPLE_ROYAL_BLUE_GRADIENT_PATTERN =
  /(linear-gradient|radial-gradient|conic-gradient)\([^)]*(purple|indigo|violet|royalblue|#6d28d9|#7c3aed|#4f46e5|#4338ca|#3b82f6|#2563eb|#1d4ed8)/i;

const UI_EMOJI_PATTERN = /[\u{1F300}-\u{1FAFF}]/u;

function findThemeButton(labelPattern: RegExp): HTMLElement {
  const matches = screen.getAllByRole('button', { name: labelPattern });
  return matches[0]!;
}

describe('Style Atlas 8-Theme Engine & Switcher E2E (FA-1 / R2 Tiers 1–2)', { timeout: 60000 }, () => {
  beforeEach(() => {
    resetE2EState();
  });

  afterEach(() => {
    resetE2EState();
  });

  it('[FA1-T1.1-R2] System Default resolves to light or dark with matching data-theme and data-theme-category', () => {
    const mm = setMatchMediaState({ dark: false });
    mountApp('/settings');

    const systemBtn = screen.getByRole('button', { name: /System Default/i });
    expect(systemBtn).toHaveAttribute('aria-pressed', 'true');
    const logos = document.querySelectorAll('.polaris-logo');
    expect(logos).toHaveLength(2);
    logos.forEach(logo => expect(logo).toHaveAttribute('src', '/brand/Polaris-horizontal-primary.svg'));
    expect(['light', null]).toContain(document.documentElement.getAttribute('data-theme'));
    expect(document.documentElement.getAttribute('data-theme-category')).toBe('light');

    mm.triggerChange({ dark: true });
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(document.documentElement.getAttribute('data-theme-category')).toBe('dark');
    logos.forEach(logo => expect(logo).toHaveAttribute('src', '/brand/Polaris-horizontal-reverse.svg'));

    mm.triggerChange({ dark: false });
    expect(['light', null]).toContain(document.documentElement.getAttribute('data-theme'));
    expect(document.documentElement.getAttribute('data-theme-category')).toBe('light');
  });

  it('[FA1-T1.3] All 8 themes update <html data-theme> & <html data-theme-category>, persist in polaris.theme.v1, and survive coldStartReloadApp', async () => {
    const { unmount } = mountApp('/settings');

    for (const theme of ALL_THEMES) {
      const btn = findThemeButton(theme.labelPattern);
      fireEvent.click(btn);

      expect(btn).toHaveAttribute('aria-pressed', 'true');
      if (theme.id === 'light') {
        expect(['light', null]).toContain(document.documentElement.getAttribute('data-theme'));
      } else {
        expect(document.documentElement.getAttribute('data-theme')).toBe(theme.id);
      }
      expect(document.documentElement.getAttribute('data-theme-category')).toBe(theme.category);
      expect(window.localStorage.getItem('polaris.theme.v1')).toBe(theme.id);
    }

    // Select a Study theme (editorial-ivory), reload cold, and verify persistence
    fireEvent.click(findThemeButton(/Editorial Ivory & Burgundy/i));
    expect(window.localStorage.getItem('polaris.theme.v1')).toBe('editorial-ivory');
    unmount();

    const { storageAdapter: reloadedStorage, renderResult } = await coldStartReloadApp('/settings');
    expect(reloadedStorage.getProfile().theme).toBe('editorial-ivory');
    expect(document.documentElement.getAttribute('data-theme')).toBe('editorial-ivory');
    expect(document.documentElement.getAttribute('data-theme-category')).toBe('study');
    expect(findThemeButton(/Editorial Ivory & Burgundy/i)).toHaveAttribute('aria-pressed', 'true');
    renderResult.unmount();
  });

  it('[FA1-T1.4] Category filters (All / Light / Dark / Study) in SettingsView and Shell quick switcher filter and switch themes cleanly', () => {
    mountApp('/settings');

    const filterGroup = screen.getByRole('group', { name: /theme category/i });
    const allFilter = within(filterGroup).getByRole('button', { name: /^All$/i });
    const lightFilter = within(filterGroup).getByRole('button', { name: /^Light$/i });
    const darkFilter = within(filterGroup).getByRole('button', { name: /^Dark$/i });
    const studyFilter = within(filterGroup).getByRole('button', { name: /^Study$/i });

    // Light filter: shows Swiss Tear-Sheet & Bipolar Monochrome, hides Carbon Obsidian & Fountain-Pen
    fireEvent.click(lightFilter);
    expect(screen.getByRole('button', { name: /Swiss Tear-Sheet/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Bipolar Monochrome/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Carbon Obsidian/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Fountain-Pen Notebook/i })).toBeNull();

    // Dark filter: shows Polaris Dark & Carbon Obsidian, hides Swiss Tear-Sheet & Study themes
    fireEvent.click(darkFilter);
    expect(screen.getByRole('button', { name: /Carbon Obsidian/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Swiss Tear-Sheet/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Editorial Ivory & Burgundy/i })).toBeNull();

    // Study filter: shows Vintage Engineering Atlas, Editorial Ivory & Burgundy, Fountain-Pen Notebook
    fireEvent.click(studyFilter);
    expect(screen.getByRole('button', { name: /Vintage Engineering Atlas/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Editorial Ivory & Burgundy/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Fountain-Pen Notebook/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Carbon Obsidian/i })).toBeNull();

    // All filter restores all 8 themes
    fireEvent.click(allFilter);
    for (const theme of ALL_THEMES) {
      expect(findThemeButton(theme.labelPattern)).toBeInTheDocument();
    }

    // Shell quick switcher allows switching theme without leaving /practice
    navigateViaShell(/^Practice$/i);
    expect(window.location.pathname).toBe('/practice');

    const nav = screen.getByRole('navigation', { name: /Main Navigation/i });
    const quickTrigger = within(nav).getByRole('button', {
      name: /theme|style|appearance|quick switch/i,
    });
    fireEvent.click(quickTrigger);

    const quickOption = screen.getByRole('button', { name: /Carbon Obsidian/i });
    fireEvent.click(quickOption);
    expect(document.documentElement.getAttribute('data-theme')).toBe('carbon-obsidian');
    expect(document.documentElement.getAttribute('data-theme-category')).toBe('dark');
    expect(window.location.pathname).toBe('/practice');
  });

  it('[FA1-T1.5] Clicking a theme color swatch copies hex via clipboard and displays Copied #HEX feedback within <400ms', async () => {
    const { writeText } = mockClipboard();
    mountApp('/settings');

    const swatchBtn = screen.getByRole('button', { name: /#7a1f2b/i });
    const t0 = performance.now();
    fireEvent.click(swatchBtn);
    await act(async () => {
      await Promise.resolve();
    });
    const elapsed = performance.now() - t0;

    expect(writeText).toHaveBeenCalledWith(expect.stringMatching(/^#7a1f2b$/i));
    expect(screen.getByText(/Copied #7a1f2b/i)).toBeInTheDocument();
    expect(elapsed).toBeLessThan(400);
  });

  it('[FA1-T2.3] Swatch copy falls back to textarea + document.execCommand("copy") when clipboard.writeText rejects', async () => {
    const { writeText, execCommand } = mockClipboard({ rejectWriteText: true });
    mountApp('/settings');

    const swatchBtn = screen.getByRole('button', { name: /#b91c1c/i });
    fireEvent.click(swatchBtn);
    await act(async () => {
      await Promise.resolve();
    });

    expect(writeText).toHaveBeenCalledTimes(1);
    expect(execCommand).toHaveBeenCalledWith('copy');
    expect(screen.getByText(/Copied #b91c1c/i)).toBeInTheDocument();
  });

  it('[FA1-T1.6] All 8 themes render offline KaTeX, contain zero UI emojis, and have zero purple/royal-blue gradients', () => {
    mountApp('/settings');

    for (const theme of ALL_THEMES) {
      navigateViaShell(/^Settings$/i);
      fireEvent.click(findThemeButton(theme.labelPattern));

      navigateViaShell(/^Practice$/i);
      expect(document.querySelectorAll('.katex').length).toBeGreaterThan(0);

      expect(UI_EMOJI_PATTERN.test(document.body.textContent || '')).toBe(false);

      const styledNodes = Array.from(document.querySelectorAll('[style]'));
      for (const node of styledNodes) {
        const inlineStyle = node.getAttribute('style') || '';
        expect(PURPLE_ROYAL_BLUE_GRADIENT_PATTERN.test(inlineStyle)).toBe(false);
      }
    }
  });

  it('[FA1-T2.1] Unknown or legacy theme IDs in localStorage or v1 JSON backup fall back safely without crashing', async () => {
    window.localStorage.setItem('polaris.theme.v1', 'invalid-neon-99');
    seedLegacyV1Storage({
      profile: {
        displayName: 'Legacy User',
        createdAt: '2026-10-01T00:00:00.000Z',
        theme: 'invalid-neon-99',
        activeExamIds: ['gate-ece'],
        schemaVersion: 1,
      },
    });
    setMatchMediaState({ dark: false });

    const { unmount } = mountApp('/settings');
    expect(['light', null]).toContain(document.documentElement.getAttribute('data-theme'));
    expect(document.documentElement.getAttribute('data-theme-category')).toBe('light');

    // Import legacy schemaVersion: 1 backup with theme: 'dark'
    const legacyBackup = {
      schemaVersion: 1,
      exportedAt: '2026-11-20T00:00:00.000Z',
      profile: {
        displayName: 'Migrated Aspirant',
        createdAt: '2026-10-01T00:00:00.000Z',
        theme: 'dark',
        activeExamIds: ['gate-ece'],
        schemaVersion: 1,
      },
      targets: {},
      topicProgress: {},
      mocks: [],
      runs: [],
      attempts: [],
      events: [],
    };
    const fileInput = screen.getByLabelText(/Import Backup File/i) as HTMLInputElement;
    fireEvent.change(fileInput, {
      target: { files: [createJsonBackupFile(JSON.stringify(legacyBackup), 'legacy-v1.json')] },
    });

    const dialog = await screen.findByRole('dialog', { name: /Confirm Data Import/i });
    fireEvent.click(within(dialog).getByRole('button', { name: /Confirm and Apply Import/i }));
    expect(screen.getByText(/imported and verified successfully/i)).toBeInTheDocument();

    unmount();
    const { renderResult } = await coldStartReloadApp('/settings');
    expect(screen.getByRole('heading', { name: /^Settings$/i })).toBeInTheDocument();
    renderResult.unmount();
  });

  it('[FA1-T2.2] Toggling Study -> Dark -> All filters and rapidly switching themes settles deterministically on the last click', () => {
    mountApp('/settings');

    const filterGroup = screen.getByRole('group', { name: /theme category/i });
    fireEvent.click(within(filterGroup).getByRole('button', { name: /^Study$/i }));
    fireEvent.click(within(filterGroup).getByRole('button', { name: /^Dark$/i }));
    fireEvent.click(within(filterGroup).getByRole('button', { name: /^All$/i }));

    fireEvent.click(findThemeButton(/Swiss Tear-Sheet/i));
    fireEvent.click(findThemeButton(/Carbon Obsidian/i));
    fireEvent.click(findThemeButton(/Vintage Engineering Atlas/i));
    fireEvent.click(findThemeButton(/Fountain-Pen Notebook/i));

    expect(document.documentElement.getAttribute('data-theme')).toBe('fountain-pen');
    expect(document.documentElement.getAttribute('data-theme-category')).toBe('study');
    expect(window.localStorage.getItem('polaris.theme.v1')).toBe('fountain-pen');
    expect(findThemeButton(/Fountain-Pen Notebook/i)).toHaveAttribute('aria-pressed', 'true');
  });

  it('[FA1-T2.5-R2] Style Atlas theme (carbon-obsidian) persists across Sign Out (11+4 key wipe) and coldStartReloadApp', async () => {
    const { unmount } = mountApp('/settings');

    fireEvent.click(findThemeButton(/Carbon Obsidian/i));
    expect(window.localStorage.getItem('polaris.theme.v1')).toBe('carbon-obsidian');

    storageAdapter.updateSprintTopic(1, { done: 3 });
    storageAdapter.addMock({
      label: 'MT-ATLAS-1',
      date: '2026-12-01',
      score: 72,
      maxScore: 100,
      minutes: 180,
      sillyMistakes: 1,
      conceptMistakes: 2,
      action: 'Check Bode phase margin',
    });

    fireEvent.click(screen.getByRole('button', { name: /Sign Out \/ Clear Cache/i }));
    const signOutDialog = screen.getByRole('dialog', { name: /Confirm Sign Out/i });
    fireEvent.click(within(signOutDialog).getByRole('button', { name: /^Sign Out$/i }));

    for (const key of [...USER_CACHE_KEYS, ...TRACKER_CACHE_KEYS]) {
      expect(window.localStorage.getItem(key)).toBeNull();
    }
    expect(window.localStorage.getItem('polaris.theme.v1')).toBe('carbon-obsidian');
    expect(document.documentElement.getAttribute('data-theme')).toBe('carbon-obsidian');
    expect(document.documentElement.getAttribute('data-theme-category')).toBe('dark');

    unmount();
    const { renderResult } = await coldStartReloadApp('/settings');
    expect(document.documentElement.getAttribute('data-theme')).toBe('carbon-obsidian');
    expect(document.documentElement.getAttribute('data-theme-category')).toBe('dark');
    expect(findThemeButton(/Carbon Obsidian/i)).toHaveAttribute('aria-pressed', 'true');
    renderResult.unmount();
  });
});
