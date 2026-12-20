import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CloseIcon } from '@/ui/CloseIcon';
import { CommandSearch } from './CommandSearch';
import { clearDemoDrafts, guestDraftsFor, transferGuestDrafts, listenDrafts, draftVersion, startDraftSync } from '@/data/firestore/draft-sync';
import { getExamTracksCatalog } from '@/data/content/exam-tracks-catalog';
import { StudyCoachSidebar } from '@/features/study-coach/StudyCoachSidebar';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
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

const NAV_ICON_PATHS: Record<string, string> = {
  '/': 'M3 10l9-7 9 7M6 9v12h12V9',
  '/missions': 'M5 21V4m0 1c5-5 9 5 15 0v9c-6 5-10-5-15 0',
  '/focus': 'M12 5a8 8 0 1 0 .01 0ZM9 2h6m-3 7v5l3 2',
  '/practice': 'M3 5c4-1 7 0 9 2 2-2 5-3 9-2v14c-4-1-7 0-9 2-2-2-5-3-9-2ZM12 7v14',
  '/sheets': 'M7 3h8l4 4v14H7ZM14 3v5h5M10 12h6m-6 4h6',
  '/tracker': 'M4 20h17M7 16v-4m5 4V5m5 11V9',
  '/skills': 'm12 3 2.7 5.8L21 10l-4.5 4.4.8 6.3L12 17.5l-5.3 3.2.8-6.3L3 10l6.3-1.2Z',
  '/settings': 'M3 7h8m4 0h6M3 17h3m4 0h11M15 7a2 2 0 1 0-4 0 2 2 0 0 0 4 0ZM10 17a2 2 0 1 0-4 0 2 2 0 0 0 4 0Z',
  appearance: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 0v18',
};

function NavIcon({ name }: { name: string }) {
  return <svg className="polaris-nav-icon" width="20" height="20" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={NAV_ICON_PATHS[name]} />
  </svg>;
}

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => !el.hasAttribute('disabled') && !el.closest('[hidden], [aria-hidden="true"], [inert]'),
  );
}

function HeaderTimer({deadline}:{deadline:string}) {
  const [now,setNow] = useState(Date.now);
  useEffect(()=>{const id = window.setInterval(()=>setNow(Date.now()),1000);return ()=>clearInterval(id);},[]);
  const sec = Math.ceil((Date.parse(deadline)-now)/1000);
  const digits = (value:number)=>String(Math.floor(value)).padStart(2,'0');
  const label = sec>0 ? (sec>=3600 ? Math.floor(sec/3600)+':' : '')+digits(sec/60%60)+':'+digits(sec%60) : 'Check in';
  return <NavLink className="header-timer" to="/focus" aria-label={'Return to Focus, '+label}>
    <NavIcon name="/focus"/><span>{label}</span>
  </NavLink>;
}

export const Shell: React.FC = () => {
  const [syncState, setSyncState] = useState<SyncState>('Saved');
  const [cloudSnapshot, setCloudSnapshot] = useState(() => getCloudAccountSnapshot());
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [workspace,setWorkspace] = useState(()=>storageAdapter.getTrackWorkspaceState());
  useEffect(()=>storageAdapter.subscribe(()=>setWorkspace(storageAdapter.getTrackWorkspaceState())),[]);
  const demo = storageAdapter.isDemo();
  const uid = demo ? null : cloudSnapshot.uid;
  React.useSyncExternalStore(listenDrafts,draftVersion);
  const pendingDrafts = uid ? guestDraftsFor(uid) : [];
  useEffect(()=>uid ? startDraftSync(uid) : undefined,[uid]);
  const pinned = getExamTracksCatalog().tracks.find(t=>t.id===workspace.primaryExam);
  const [railExpanded, setRailExpanded] = useState(false);
  const railRef = useRef<HTMLElement>(null);
  const railToggleRef = useRef<HTMLButtonElement>(null);
  const [quickOpen, setQuickOpen] = useState<'desktop' | 'mobile' | null>(null);
  const [activeTheme, setActiveTheme] = useState<UserTheme>(() => storageAdapter.getProfile().theme);
  const [activeLayout, setActiveLayout] = useState<LayoutMode>(
    () => storageAdapter.getProfile().layoutMode ?? getStoredDeviceLayout() ?? 'hairline',
  );
  const [resolvedThemeId, setResolvedThemeId] = useState<ShippedThemeId>('light');
  const location = useLocation();
  const running = storageAdapter.getRuns().find(r=>!r.finishedAt && r.outcome!=='abandoned');
  const selectedTopic = ['/missions', '/practice'].includes(location.pathname)
    ? new URLSearchParams(location.search).get('topicId') : null;
  const topicRoute = (path: string) => selectedTopic && ['/missions', '/practice'].includes(path)
    ? path + '?topicId=' + encodeURIComponent(selectedTopic) : path;
  const viewportRef = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
    if (viewportRef.current) viewportRef.current.scrollTop = 0;
  }, [location.pathname]);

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

  const collapseRail = useCallback(() => {
    setRailExpanded(false);
    setQuickOpen(open => open === 'desktop' ? null : open);
  }, []);

  useEffect(() => {
    if (!railExpanded) return;
    const dismissOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !railRef.current?.contains(event.target)) collapseRail();
    };
    document.addEventListener('pointerdown', dismissOutside);
    return () => document.removeEventListener('pointerdown', dismissOutside);
  }, [railExpanded, collapseRail]);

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
    syncState === 'Could not save locally' ? syncState :
    cloudSnapshot.configured && cloudSnapshot.uid ? cloudSnapshot.syncStatus :
    syncState === 'Saved' ? 'Saved locally' : syncState;
  const isSyncPaused =
    cloudSnapshot.configured &&
    cloudSnapshot.uid !== null &&
    cloudSnapshot.syncStatus.includes('Retry');
  const isSyncSaving =
    syncState === 'Saving' ||
    (cloudSnapshot.configured && cloudSnapshot.uid !== null && cloudSnapshot.syncStatus === 'Syncing changes');
  const isSyncSaved =
    !isSyncPaused && syncState !== 'Could not save locally' &&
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
    setRailExpanded(false);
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
          {placement === 'desktop' && <NavIcon name="appearance" />}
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

  const logoVariant = resolvedThemeId === 'carbon-obsidian' ? 'white'
    : resolvedThemeId === 'bipolar-monochrome' || resolvedThemeId === 'swiss-tear-sheet' ? 'black'
    : THEME_BY_ID[resolvedThemeId].category === 'dark' ? 'reverse' : 'primary';
  const logo = '/brand/Polaris-horizontal-' + logoVariant + '.svg';

  return (
    <div className="polaris-app-layout">
      {/* Skip to main content link for screen readers */}
      <a href="#main-content" className="sr-only-focusable">
        Skip to main content
      </a>

      {/* Desktop Left Rail Navigation */}
      <div className="polaris-rail-space">
      <nav ref={railRef} className="polaris-left-rail" aria-label="Main Navigation" data-expanded={railExpanded}
        onPointerEnter={event => { if (event.pointerType === 'mouse') setRailExpanded(true); }}
        onPointerLeave={event => {
          if (event.pointerType === 'mouse' && !event.currentTarget.querySelector(':focus-visible')) collapseRail();
        }}
        onFocusCapture={event => { if (event.target.matches(':focus-visible')) setRailExpanded(true); }}
        onBlurCapture={event => { if (!event.currentTarget.contains(event.relatedTarget)) collapseRail(); }}
        onKeyDown={event => {
          if (event.key === 'Escape' && quickOpen !== 'desktop' && railExpanded) {
            event.preventDefault();
            railToggleRef.current?.focus();
            collapseRail();
          }
        }}>
        <div className="polaris-rail-header">
          <button type="button" className="polaris-brand-mark polaris-rail-toggle" ref={railToggleRef}
            aria-expanded={railExpanded} aria-controls="desktop-nav-links"
            aria-label={railExpanded ? 'Collapse navigation' : 'Expand navigation'}
            onClick={() => railExpanded ? collapseRail() : setRailExpanded(true)}>
            <img src={'/brand/Polaris-star-' + logoVariant + '.svg'} width="28" height="28" alt="" />
            <span className="polaris-rail-wordmark">
              <img src={'/brand/Polaris-wordmark-' + logoVariant + '.svg'} width="96" height="30" alt="Polaris" />
              <span className="polaris-brand-sub">{pinned?.name ?? 'Study workspace'}</span>
            </span>
          </button>
        </div>

        <div id="desktop-nav-links" className="polaris-rail-links">
          {NAV_SECTIONS.map((section) => (
            <div key={section.title} className="polaris-rail-section">
              <span className="polaris-rail-section-title">{section.title}</span>
              <ul className="polaris-rail-list">
                {section.items.map((item) => (
                  <li key={item.to}>
                    <NavLink
                      to={topicRoute(item.to)}
                      end={item.to === '/'}
                      aria-label={item.label}
                      onClick={collapseRail}
                      className={({ isActive }) =>
                        `polaris-rail-link ${isActive ? 'polaris-rail-link-active' : ''}`
                      }
                    >
                      <NavIcon name={item.to} />
                      <span className="polaris-rail-label">{item.label}</span>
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
      </div>

      {/* Mobile Top Bar */}
      <header className="polaris-mobile-header">
        <div className="polaris-brand-mark">
          <img className="polaris-logo" src={logo} width="166" height="48" alt="Polaris" />
        </div>
        {running && location.pathname!=='/focus' && <HeaderTimer deadline={running.continuation?.deadlineAt ?? running.deadlineAt}/>}
        <button
          ref={mobileTriggerRef}
          type="button"
          className="polaris-mobile-menu-trigger"
          onClick={() => (mobileMenuOpen ? closeMobileMenu(true) : setMobileMenuOpen(true))}
          aria-expanded={mobileMenuOpen}
          aria-label="Toggle Navigation Menu"
        >
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <path d={mobileMenuOpen ? 'M5 5l14 14M5 19 19 5' : 'M3 7h18M3 16h18'}/>
          </svg>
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
                <CloseIcon />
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
                          to={topicRoute(item.to)}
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
      <main ref={viewportRef} id="main-content" className="polaris-main-viewport" tabIndex={-1}>
        <div className="polaris-content-container">
          <div className="polaris-masthead">
            <img className="polaris-logo" src={logo} width="194" height="56" alt="Polaris" />
            <CommandSearch />
          </div>
          {demo && <div className="demo-bar">Demo · Changes stay in this preview
            <button onClick={()=>{clearDemoDrafts(); storageAdapter.showDemo(false); window.location.assign('/');}}>Exit demo</button>
          </div>}
          {!demo && cloudSnapshot.configured &&
            cloudSnapshot.uid &&
            (pendingDrafts.length > 0 || cloudSnapshot.pendingGuestEvents.length > 0 ||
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
                  {pendingDrafts.length > 0 && <p>{pendingDrafts.length} unfinished practice set(s) with answers and review marks.</p>}
                  {cloudSnapshot.pendingGuestEvents.length > 0 && (
                    <p className="polaris-guest-merge-meta">
                      {formatGuestEventsSummary(cloudSnapshot.pendingGuestEvents)} Adding includes
                      your saved notes and restored records. Signed-in work will sync to{' '}
                      <strong>{cloudSnapshot.email || cloudSnapshot.uid}</strong>.
                    </p>
                  )}
                </div>
                {(pendingDrafts.length > 0 || cloudSnapshot.pendingGuestEvents.length > 0) && (
                  <div className="polaris-guest-merge-actions">
                    <Button
                      variant="primary"
                      onClick={() => {
                        if (pendingDrafts.length) transferGuestDrafts(cloudSnapshot.uid!,true);
                        resolveGuestWorkConsent(cloudSnapshot.uid!,cloudSnapshot.pendingGuestEvents,true);
                      }}
                    >
                      Add to account
                    </Button>
                    <Button
                      onClick={() => {
                        if (pendingDrafts.length) transferGuestDrafts(cloudSnapshot.uid!,false);
                        resolveGuestWorkConsent(cloudSnapshot.uid!,cloudSnapshot.pendingGuestEvents,false);
                      }}
                      variant="secondary"
                    >
                      Leave on device
                    </Button>
                  </div>
                )}
              </aside>
            )}
          {storageAdapter.readOnly ? <section role="alert"><h2>Your data needs attention</h2>
            <p>Polaris could not safely open this workspace. Your original records are unchanged. Check browser storage and reopen this page.</p>
          </section> : demo && location.pathname==='/settings' ? <p>Exit the demo to manage your account and backups.</p> :
            cloudSnapshot.loading && location.pathname==='/practice' ? <p role="status">Opening your practice workspace…</p> :
            <Outlet key={demo?'demo':uid ?? 'guest'} />}
        </div>
      </main>
      <nav className="polaris-phone-nav" aria-label="Study shortcuts">
        {([
          ['/', 'Today'], ['/missions', 'Missions'], ['/practice', 'Practice'], ['/tracker', 'Tracker'],
        ] as const).map(([to, label]) => (
          <NavLink key={to} to={topicRoute(to)} end={to === '/'}>
            <NavIcon name={to} />
            {label}
          </NavLink>
        ))}
      </nav>
      <StudyCoachSidebar />
    </div>
  );
};
