import React, { useCallback, useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { StarMarker } from '@/ui/StarMarker';
import { Button } from '@/ui/Button';
import { selectTheme } from '@/ui/selectTheme';
import {
  formatGuestEventsSummary,
  getCloudAccountSnapshot,
  resolveGuestPairConsent,
  resolveGuestWorkConsent,
  retainCloudAccountController,
  subscribeCloudState,
  triggerManualCloudSync,
} from '@/data/firestore/cloud-sync';
import {
  DRAWER_SPRING,
  INSTANT_TRANSITION,
  POPOVER_TRANSITION,
  m,
  useMotionProviderActive,
  usePolarisReducedMotion,
} from '@/ui/motion';
import { storageAdapter, SyncState } from '@/data/storage/storage-adapter';
import {
  getStoredDeviceLayout,
  setStoredDeviceLayout,
} from '@/data/firestore/local-cache';
import {
  THEME_BY_ID,
  THEME_REGISTRY,
  resolveTheme,
  type ShippedThemeId,
} from '@/domain/themes';
import type { LayoutMode, UserTheme } from '@/domain/types';

interface NavSection {
  title: string;
  items: { to: string; label: string }[];
}

const NAV_SECTIONS: NavSection[] = [
  {
    title: 'Study',
    items: [
      { to: '/', label: 'Today' },
      { to: '/missions', label: 'Missions' },
      { to: '/focus', label: 'Focus' },
      { to: '/practice', label: 'Practice' },
      { to: '/sheets', label: 'Sheets' },
    ],
  },
  {
    title: 'Progress',
    items: [
      { to: '/tracker', label: 'Tracker' },
      { to: '/skills', label: 'Skills' },
    ],
  },
  {
    title: 'Account',
    items: [{ to: '/settings', label: 'Settings' }],
  },
];

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => !el.hasAttribute('disabled') && !el.closest('[hidden], [aria-hidden="true"], [inert]'),
  );
}

export const Shell: React.FC = () => {
  const [syncState, setSyncState] = useState<SyncState>('Saved');
  const [cloudSnapshot, setCloudSnapshot] = useState(() => getCloudAccountSnapshot());
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [quickOpen, setQuickOpen] = useState<'desktop' | 'mobile' | null>(null);
  const [activeTheme, setActiveTheme] = useState<UserTheme>(() => storageAdapter.getProfile().theme);
  const [activeLayout, setActiveLayout] = useState<LayoutMode>(
    () => storageAdapter.getProfile().layoutMode ?? getStoredDeviceLayout() ?? 'hairline',
  );
  const [resolvedThemeId, setResolvedThemeId] = useState<ShippedThemeId>('light');
  const location = useLocation();

  const mobileTriggerRef = useRef<HTMLButtonElement | null>(null);
  const mobileSheetRef = useRef<HTMLDivElement | null>(null);
  const shouldRestoreMobileFocusRef = useRef(false);

  const motionActive = useMotionProviderActive();
  const prefersReducedMotion = usePolarisReducedMotion();
  const shouldAnimate = motionActive && !prefersReducedMotion;

  const closeMobileMenu = useCallback((restoreFocus: boolean) => {
    shouldRestoreMobileFocusRef.current = restoreFocus;
    setMobileMenuOpen(false);
  }, []);

  useEffect(() => {
    return storageAdapter.subscribeSync((status) => {
      setSyncState(status);
    });
  }, []);

  useEffect(() => {
    const release = retainCloudAccountController();
    setCloudSnapshot(getCloudAccountSnapshot());
    const unsubCloud = subscribeCloudState(() => {
      setCloudSnapshot(getCloudAccountSnapshot());
    });
    return () => {
      unsubCloud();
      release();
    };
  }, []);

  const displayedSyncText =
    cloudSnapshot.configured && cloudSnapshot.uid ? cloudSnapshot.syncStatus : syncState;
  const isSyncPaused =
    cloudSnapshot.configured &&
    cloudSnapshot.uid !== null &&
    cloudSnapshot.syncStatus.includes('Retry');
  const isSyncSaving =
    syncState === 'Saving' ||
    (cloudSnapshot.configured && cloudSnapshot.uid !== null && cloudSnapshot.syncStatus === 'Syncing changes');
  const isSyncSaved =
    !isSyncPaused &&
    (syncState === 'Saved' ||
      (cloudSnapshot.configured && cloudSnapshot.uid !== null && cloudSnapshot.syncStatus === 'Synced to account'));

  // Theme and layout application
  useEffect(() => {
    const applyAppearance = () => {
      const profile = storageAdapter.getProfile();
      const prefersDark =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-color-scheme: dark)').matches;

      const { themeId, category } = resolveTheme(profile.theme, prefersDark);
      const layoutMode: LayoutMode =
        profile.layoutMode ?? getStoredDeviceLayout() ?? 'hairline';

      document.documentElement.setAttribute('data-theme', themeId);
      document.documentElement.setAttribute('data-theme-category', category);
      document.documentElement.setAttribute('data-layout', layoutMode);

      setActiveTheme(profile.theme);
      setActiveLayout(layoutMode);
      setResolvedThemeId(themeId);
    };

    applyAppearance();
    const unsubscribe = storageAdapter.subscribe(applyAppearance);

    const mediaQuery =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-color-scheme: dark)')
        : null;
    const handleMediaChange = () => applyAppearance();
    mediaQuery?.addEventListener('change', handleMediaChange);

    return () => {
      unsubscribe();
      mediaQuery?.removeEventListener('change', handleMediaChange);
    };
  }, []);

  // Close mobile drawer and quick switcher on route change without pulling focus to trigger
  useEffect(() => {
    shouldRestoreMobileFocusRef.current = false;
    setMobileMenuOpen(false);
    setQuickOpen(null);
  }, [location.pathname]);

  // Body scroll lock, initial focus, and focus restoration for mobile sheet
  useEffect(() => {
    if (!mobileMenuOpen) {
      document.body.style.overflow = '';
      if (shouldRestoreMobileFocusRef.current) {
        shouldRestoreMobileFocusRef.current = false;
        const trigger = mobileTriggerRef.current;
        if (trigger && typeof trigger.focus === 'function' && trigger.isConnected) {
          trigger.focus();
        }
      }
      return;
    }

    shouldRestoreMobileFocusRef.current = true;
    document.body.style.overflow = 'hidden';

    const sheetEl = mobileSheetRef.current;
    if (sheetEl && !sheetEl.contains(document.activeElement)) {
      const focusables = getFocusableElements(sheetEl);
      if (focusables[0]) {
        focusables[0].focus();
      } else {
        sheetEl.focus();
      }
    }

    return () => {
      document.body.style.overflow = '';
    };
  }, [mobileMenuOpen]);

  // Handle escape key on quick switcher and mobile menu
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (quickOpen !== null) {
          setQuickOpen(null);
        } else if (mobileMenuOpen) {
          closeMobileMenu(true);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [closeMobileMenu, mobileMenuOpen, quickOpen]);

  const handleMobileSheetKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Tab') return;
    const sheetEl = mobileSheetRef.current;
    if (!sheetEl) return;

    const focusables = getFocusableElements(sheetEl);
    if (focusables.length === 0) {
      e.preventDefault();
      sheetEl.focus();
      return;
    }

    const first = focusables[0]!;
    const last = focusables[focusables.length - 1]!;
    const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    if (e.shiftKey) {
      if (!active || active === first || active === sheetEl || !sheetEl.contains(active)) {
        e.preventDefault();
        last.focus();
      }
    } else if (!active || active === last || active === sheetEl || !sheetEl.contains(active)) {
      e.preventDefault();
      first.focus();
    }
  };

  const handleQuickThemeSelect = (
    nextTheme: UserTheme,
    event: React.MouseEvent<HTMLButtonElement>,
  ) => {
    const trigger = event.currentTarget
      .closest('.polaris-quick-switch')
      ?.querySelector<HTMLButtonElement>('.polaris-quick-switch-trigger');
    selectTheme(nextTheme, event);
    setQuickOpen(null);
    trigger?.focus();
  };

  const handleQuickLayoutSelect = (nextLayout: LayoutMode) => {
    storageAdapter.updateProfile({ layoutMode: nextLayout });
    setStoredDeviceLayout(nextLayout);
  };

  const renderQuickSwitcher = (placement: 'desktop' | 'mobile') => {
    const isOpen = quickOpen === placement;
    const activeLabel =
      activeTheme === 'system'
        ? `System (${THEME_BY_ID[resolvedThemeId].displayName})`
        : THEME_BY_ID[resolvedThemeId].displayName;

    return (
      <div className="polaris-quick-switch">
        <button
          type="button"
          className="polaris-quick-switch-trigger"
          aria-expanded={isOpen}
          aria-label="Quick switch theme and layout"
          onClick={() => setQuickOpen(isOpen ? null : placement)}
        >
          <span>Appearance</span>
          <span className="polaris-quick-switch-meta">{activeLabel}</span>
        </button>

        {isOpen && (
          <m.div
            className={`polaris-quick-switch-popover ${
              placement === 'mobile' ? 'polaris-quick-switch-popover--mobile' : ''
            }`}
            role="region"
            aria-label="Quick theme and layout switcher"
            initial={shouldAnimate ? { opacity: 0, y: 6, scale: 0.98 } : false}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={shouldAnimate ? POPOVER_TRANSITION : INSTANT_TRANSITION}
          >
            <div className="polaris-quick-switch-heading">Theme</div>
            <div className="polaris-quick-switch-list">
              <button
                type="button"
                className="polaris-quick-switch-option"
                aria-pressed={activeTheme === 'system'}
                onClick={(event) => handleQuickThemeSelect('system', event)}
              >
                <span>System Default</span>
                <span className="polaris-quick-switch-meta">auto</span>
              </button>
              {THEME_REGISTRY.map((meta) => (
                <button
                  key={meta.id}
                  type="button"
                  className="polaris-quick-switch-option"
                  aria-pressed={activeTheme === meta.id}
                  onClick={(event) => handleQuickThemeSelect(meta.id, event)}
                >
                  <span>{meta.displayName}</span>
                  <span className="polaris-quick-switch-meta">{meta.category}</span>
                </button>
              ))}
            </div>
            <div className="polaris-quick-switch-layout-row">
              <button
                type="button"
                className="polaris-quick-switch-option"
                aria-pressed={activeLayout === 'hairline'}
                onClick={() => handleQuickLayoutSelect('hairline')}
              >
                Editorial Hairline
              </button>
              <button
                type="button"
                className="polaris-quick-switch-option"
                aria-pressed={activeLayout === 'card'}
                onClick={() => handleQuickLayoutSelect('card')}
              >
                Classic Cards
              </button>
            </div>
          </m.div>
        )}
      </div>
    );
  };

  return (
    <div className="polaris-app-layout">
      {/* Skip to main content link for screen readers */}
      <a href="#main-content" className="sr-only-focusable">
        Skip to main content
      </a>

      {/* Desktop Left Rail Navigation */}
      <nav className="polaris-left-rail" aria-label="Main Navigation">
        <div className="polaris-rail-header">
          <div className="polaris-brand-mark">
            <StarMarker size={28} />
            <span className="polaris-brand-title">Polaris</span>
          </div>
          <span className="polaris-brand-sub">GATE ECE 2027</span>
        </div>

        <div className="polaris-rail-links">
          {NAV_SECTIONS.map((section) => (
            <div key={section.title} className="polaris-rail-section">
              <span className="polaris-rail-section-title">{section.title}</span>
              <ul className="polaris-rail-list">
                {section.items.map((item) => (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      end={item.to === '/'}
                      className={({ isActive }) =>
                        `polaris-rail-link ${isActive ? 'polaris-rail-link-active' : ''}`
                      }
                    >
                      {item.label}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="polaris-rail-footer">
          {renderQuickSwitcher('desktop')}
          <div className="polaris-sync-row">
            <div className="polaris-sync-indicator" aria-live="polite">
              <span
                className={`polaris-sync-dot ${
                  isSyncSaved
                    ? 'polaris-sync-saved'
                    : isSyncSaving
                    ? 'polaris-sync-saving'
                    : 'polaris-sync-offline'
                }`}
              />
              <span className="polaris-sync-text">{displayedSyncText}</span>
            </div>
            {isSyncPaused && (
              <button
                type="button"
                className="polaris-sync-retry-btn"
                onClick={() => void triggerManualCloudSync()}
              >
                Retry sync
              </button>
            )}
          </div>
        </div>
      </nav>

      {/* Mobile Top Bar */}
      <header className="polaris-mobile-header">
        <div className="polaris-brand-mark">
          <StarMarker size={22} />
          <span className="polaris-brand-title">Polaris</span>
        </div>
        <button
          ref={mobileTriggerRef}
          type="button"
          className="polaris-mobile-menu-trigger"
          onClick={() => (mobileMenuOpen ? closeMobileMenu(true) : setMobileMenuOpen(true))}
          aria-expanded={mobileMenuOpen}
          aria-label="Toggle Navigation Menu"
        >
          {mobileMenuOpen ? 'Close' : 'Menu'}
        </button>
      </header>

      {/* Mobile Bottom Navigation Sheet */}
      {mobileMenuOpen && (
        <m.div
          className="polaris-mobile-overlay"
          initial={shouldAnimate ? { opacity: 0 } : false}
          animate={{ opacity: 1 }}
          transition={shouldAnimate ? POPOVER_TRANSITION : INSTANT_TRANSITION}
          onClick={() => closeMobileMenu(true)}
        >
          <m.div
            ref={mobileSheetRef}
            className="polaris-mobile-sheet"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={handleMobileSheetKeyDown}
            role="dialog"
            aria-label="Mobile Navigation"
            aria-modal="true"
            tabIndex={-1}
            initial={shouldAnimate ? { y: '100%' } : false}
            animate={{ y: 0 }}
            transition={shouldAnimate ? DRAWER_SPRING : INSTANT_TRANSITION}
          >
            <div className="polaris-mobile-sheet-header">
              <span className="polaris-brand-sub">Navigation</span>
              <button
                type="button"
                className="polaris-mobile-sheet-close"
                onClick={() => closeMobileMenu(true)}
                aria-label="Close menu"
              >
                ✕
              </button>
            </div>
            <div className="polaris-mobile-sheet-links">
              {NAV_SECTIONS.map((section) => (
                <div key={section.title} className="polaris-rail-section">
                  <span className="polaris-rail-section-title">{section.title}</span>
                  <ul className="polaris-rail-list">
                    {section.items.map((item) => (
                      <li key={item.to}>
                        <NavLink
                          to={item.to}
                          end={item.to === '/'}
                          onClick={() => closeMobileMenu(false)}
                          className={({ isActive }) =>
                            `polaris-mobile-sheet-link ${isActive ? 'polaris-mobile-sheet-link-active' : ''}`
                          }
                        >
                          {item.label}
                        </NavLink>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            <div className="polaris-mobile-sheet-footer">
              {renderQuickSwitcher('mobile')}
              <span className="polaris-sync-text">{displayedSyncText}</span>
            </div>
          </m.div>
        </m.div>
      )}

      {/* Main Content Viewport */}
      <main id="main-content" className="polaris-main-viewport" tabIndex={-1}>
        <div className="polaris-content-container">
          {cloudSnapshot.configured &&
            cloudSnapshot.uid &&
            (cloudSnapshot.pendingGuestEvents.length > 0 ||
              cloudSnapshot.pendingGuestPairs.length > 0) && (
              <aside
                className="polaris-guest-merge-banner"
                aria-labelledby="polaris-guest-merge-heading"
              >
                <div className="polaris-guest-merge-copy">
                  <h2 id="polaris-guest-merge-heading" className="polaris-guest-merge-title">
                    Add this device’s guest work?
                  </h2>
                  {cloudSnapshot.pendingGuestPairs.length > 0 && (
                    <ul className="polaris-guest-pair-list">
                      {cloudSnapshot.pendingGuestPairs.map((pair) => (
                        <li key={pair.id} className="polaris-guest-pair-item">
                          <p className="polaris-guest-merge-meta">
                            {pair.pairKind === 'habit-parent' ? (
                              <>
                                Habit activity (<strong>{pair.questionRef}</strong>) references{' '}
                                <strong>{pair.parentLabel}</strong> previously kept on this device.
                                Add both this habit and its updates to{' '}
                                <strong>{cloudSnapshot.email || cloudSnapshot.uid}</strong>, or
                                leave both on device?
                              </>
                            ) : (
                              <>
                                Flagged question <strong>{pair.questionRef}</strong> references{' '}
                                <strong>{pair.parentLabel}</strong> previously kept on this device.
                                Add only this mock + flag pair to{' '}
                                <strong>{cloudSnapshot.email || cloudSnapshot.uid}</strong>, or
                                leave both on device?
                              </>
                            )}
                          </p>
                          <div className="polaris-guest-merge-actions">
                            <Button
                              variant="primary"
                              onClick={() =>
                                resolveGuestPairConsent(cloudSnapshot.uid!, pair, true)
                              }
                            >
                              Add pair to account
                            </Button>
                            <Button
                              variant="secondary"
                              onClick={() =>
                                resolveGuestPairConsent(cloudSnapshot.uid!, pair, false)
                              }
                            >
                              Leave pair on device
                            </Button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                  {cloudSnapshot.pendingGuestEvents.length > 0 && (
                    <p className="polaris-guest-merge-meta">
                      {formatGuestEventsSummary(cloudSnapshot.pendingGuestEvents)} Adding includes
                      your saved notes and restored records. Signed-in work will sync to{' '}
                      <strong>{cloudSnapshot.email || cloudSnapshot.uid}</strong>.
                    </p>
                  )}
                </div>
                {cloudSnapshot.pendingGuestEvents.length > 0 && (
                  <div className="polaris-guest-merge-actions">
                    <Button
                      variant="primary"
                      onClick={() =>
                        resolveGuestWorkConsent(
                          cloudSnapshot.uid!,
                          cloudSnapshot.pendingGuestEvents,
                          true,
                        )
                      }
                    >
                      Add to account
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={() =>
                        resolveGuestWorkConsent(
                          cloudSnapshot.uid!,
                          cloudSnapshot.pendingGuestEvents,
                          false,
                        )
                      }
                    >
                      Leave on device
                    </Button>
                  </div>
                )}
              </aside>
            )}
          <Outlet />
        </div>
      </main>
    </div>
  );
};
