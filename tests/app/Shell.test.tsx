import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { Shell } from '@/app/Shell';
import { PolarisMotionProvider } from '@/ui/motion';
import { storageAdapter } from '@/data/storage/storage-adapter';

function stubMatchMedia(initialDark: boolean) {
  let dark = initialDark;
  const listeners = new Set<(e: MediaQueryListEvent) => void>();

  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('prefers-color-scheme: dark') ? dark : false,
      media: query,
      onchange: null,
      addEventListener: (_type: string, cb: (e: MediaQueryListEvent) => void) => {
        listeners.add(cb);
      },
      removeEventListener: (_type: string, cb: (e: MediaQueryListEvent) => void) => {
        listeners.delete(cb);
      },
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    })),
  });

  return {
    setDark(nextDark: boolean) {
      dark = nextDark;
      const event = { matches: dark, media: '(prefers-color-scheme: dark)' } as MediaQueryListEvent;
      act(() => {
        for (const cb of listeners) cb(event);
      });
    },
  };
}

describe('Shell Theme Engine, Quick Switcher & Mobile Sheet Focus Trap (M2 & M3)', () => {
  beforeEach(() => {
    storageAdapter.deleteAccountData();
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.removeAttribute('data-theme-category');
    document.documentElement.removeAttribute('data-layout');
    document.body.style.overflow = '';
  });

  afterEach(() => {
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.removeAttribute('data-theme-category');
    document.documentElement.removeAttribute('data-layout');
    document.body.style.overflow = '';
  });

  it('collapses the desktop rail after navigation, an outside tap, or Escape', () => {
    stubMatchMedia(false);
    render(<MemoryRouter><Routes><Route element={<Shell />}>
      <Route index element={<h1>Today</h1>} />
      <Route path="/missions" element={<h1>Missions</h1>} />
    </Route></Routes></MemoryRouter>);
    const rail = within(screen.getByRole('navigation', { name: 'Main Navigation' }));
    const toggle = rail.getByRole('button', { name: 'Expand navigation' });
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(rail.getByRole('link', { name: 'Missions' }));
    expect(screen.getByRole('heading', { name: 'Missions' })).toBeInTheDocument();
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(toggle);
    fireEvent.pointerDown(screen.getByRole('main'));
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(toggle);
    fireEvent.keyDown(rail.getByRole('link', { name: 'Missions' }), { key: 'Escape' });
    expect(toggle).toHaveFocus();
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
  });

  it('returns the document and study viewport to the top when switching routes and confirms local guest saves', () => {
    stubMatchMedia(false);
    render(
      <MemoryRouter initialEntries={['/sheets']}>
        <Routes><Route element={<Shell />}>
          <Route path="/sheets" element={<h1>Sheets</h1>} />
          <Route path="/tracker" element={<h1>Tracker</h1>} />
        </Route></Routes>
      </MemoryRouter>,
    );
    const main = screen.getByRole('main');
    main.scrollTop = document.documentElement.scrollTop = 420;
    const rail = within(screen.getByRole('navigation', { name: 'Main Navigation' }));
    fireEvent.click(rail.getByRole('link', { name: 'Tracker' }));
    expect(main.scrollTop).toBe(0);
    expect(document.documentElement.scrollTop).toBe(0);
    act(() => storageAdapter.updateProfile({ layoutMode: 'card' }));
    expect(screen.getByText('Saved locally')).toBeVisible();
  });

  it('syncs data-theme, data-theme-category, and data-layout on documentElement and reacts to system media changes', () => {
    const mm = stubMatchMedia(false);

    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route element={<Shell />}>
            <Route path="/" element={<div>Today View</div>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    expect(document.documentElement.getAttribute('data-theme-category')).toBe('light');
    expect(document.documentElement.getAttribute('data-layout')).toBe('hairline');

    mm.setDark(true);
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(document.documentElement.getAttribute('data-theme-category')).toBe('dark');

    act(() => {
      storageAdapter.updateProfile({ theme: 'editorial-ivory', layoutMode: 'card' });
    });
    expect(document.documentElement.getAttribute('data-theme')).toBe('editorial-ivory');
    expect(document.documentElement.getAttribute('data-theme-category')).toBe('study');
    expect(document.documentElement.getAttribute('data-layout')).toBe('card');
  });

  it('mounts quick switcher popover only when open, switches theme & layout without leaving route, and closes on Escape', () => {
    stubMatchMedia(false);

    render(
      <MemoryRouter initialEntries={['/practice']}>
        <Routes>
          <Route element={<Shell />}>
            <Route path="/practice" element={<div>Practice Route</div>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    // Popover must not be mounted initially
    expect(screen.queryByRole('button', { name: /Carbon Obsidian/i })).toBeNull();

    const nav = screen.getByRole('navigation', { name: /Main Navigation/i });
    const trigger = within(nav).getByRole('button', { name: /Quick switch theme and layout/i });
    fireEvent.click(trigger);

    const obsidianBtn = screen.getByRole('button', { name: /Carbon Obsidian/i });
    fireEvent.click(obsidianBtn);

    expect(document.documentElement.getAttribute('data-theme')).toBe('carbon-obsidian');
    expect(document.documentElement.getAttribute('data-theme-category')).toBe('dark');
    expect(screen.getByText('Practice Route')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Carbon Obsidian/i })).toBeNull();

    // Reopen, toggle layout, then close with Escape
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('button', { name: /Classic Cards/i }));
    expect(document.documentElement.getAttribute('data-layout')).toBe('card');

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('button', { name: /Classic Cards/i })).toBeNull();
  });

  it('enforces aria-modal, body scroll lock, Tab/Shift+Tab focus trap, Escape focus return, and synchronous NavLink dismissal on mobile sheet', () => {
    stubMatchMedia(false);

    render(
      <PolarisMotionProvider>
        <MemoryRouter initialEntries={['/']}>
          <Routes>
            <Route element={<Shell />}>
              <Route path="/" element={<div>Today View</div>} />
              <Route path="/practice" element={<h1>PYQ Practice</h1>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </PolarisMotionProvider>,
    );

    const nav = screen.getByRole('navigation', { name: /Main Navigation/i });
    expect(nav.querySelectorAll('ul.polaris-rail-list').length).toBeGreaterThanOrEqual(1);

    const mobileTrigger = screen.getByRole('button', { name: /Toggle Navigation Menu/i });
    expect(mobileTrigger).toHaveClass('polaris-mobile-menu-trigger');
    mobileTrigger.focus();
    fireEvent.click(mobileTrigger);

    const sheet = screen.getByRole('dialog', { name: /Mobile Navigation/i });
    expect(sheet).toHaveAttribute('aria-modal', 'true');
    expect(document.body.style.overflow).toBe('hidden');
    expect(sheet.contains(document.activeElement)).toBe(true);

    const focusable = Array.from(
      sheet.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'),
    );
    expect(focusable.length).toBeGreaterThanOrEqual(3);
    const first = focusable[0]!;
    const last = focusable[focusable.length - 1]!;

    last.focus();
    fireEvent.keyDown(sheet, { key: 'Tab', shiftKey: false });
    expect(document.activeElement).toBe(first);

    first.focus();
    fireEvent.keyDown(sheet, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(last);

    // Escape closes synchronously, clears overflow, and returns focus to mobile trigger
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: /Mobile Navigation/i })).toBeNull();
    expect(document.body.style.overflow).toBe('');
    expect(document.activeElement).toBe(mobileTrigger);

    // Rapid open/close leaves zero stray dialogs and clean overflow
    fireEvent.click(mobileTrigger);
    fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.click(mobileTrigger);
    fireEvent.click(screen.getByRole('button', { name: /Close menu/i }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.body.style.overflow).toBe('');
    expect(document.activeElement).toBe(mobileTrigger);

    // Reopen and navigate via NavLink -> closes synchronously, clears overflow, does not yank focus to trigger
    fireEvent.click(mobileTrigger);
    const reopenedSheet = screen.getByRole('dialog', { name: /Mobile Navigation/i });
    fireEvent.click(within(reopenedSheet).getByRole('link', { name: /^Practice$/i }));
    expect(screen.queryByRole('dialog', { name: /Mobile Navigation/i })).toBeNull();
    expect(document.body.style.overflow).toBe('');
    expect(screen.getByRole('heading', { name: /^PYQ Practice$/i })).toBeInTheDocument();
    expect(document.activeElement).not.toBe(mobileTrigger);
  });
});
