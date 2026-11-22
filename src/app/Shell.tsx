import React, { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { StarMarker } from '@/ui/StarMarker';
import { storageAdapter, SyncState } from '@/data/storage/storage-adapter';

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

export const Shell: React.FC = () => {
  const [syncState, setSyncState] = useState<SyncState>('Saved');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    return storageAdapter.subscribeSync((status) => {
      setSyncState(status);
    });
  }, []);

  // Theme application
  useEffect(() => {
    const applyTheme = () => {
      const profile = storageAdapter.getProfile();
      let isDark = false;
      if (profile.theme === 'dark') {
        isDark = true;
      } else if (profile.theme === 'light') {
        isDark = false;
      } else {
        isDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
      }

      if (isDark) {
        document.documentElement.setAttribute('data-theme', 'dark');
      } else {
        document.documentElement.removeAttribute('data-theme');
      }
    };

    applyTheme();
    const unsubscribe = storageAdapter.subscribe(applyTheme);

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleMediaChange = () => applyTheme();
    mediaQuery.addEventListener('change', handleMediaChange);

    return () => {
      unsubscribe();
      mediaQuery.removeEventListener('change', handleMediaChange);
    };
  }, []);

  // Close mobile drawer on route change
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  // Handle escape key on mobile menu
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && mobileMenuOpen) {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileMenuOpen]);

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
              <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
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
          <div className="polaris-sync-indicator" aria-live="polite">
            <span
              className={`polaris-sync-dot ${
                syncState === 'Saved'
                  ? 'polaris-sync-saved'
                  : syncState === 'Saving'
                  ? 'polaris-sync-saving'
                  : 'polaris-sync-offline'
              }`}
            />
            <span className="polaris-sync-text">{syncState}</span>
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
          className="polaris-mobile-menu-trigger"
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          aria-expanded={mobileMenuOpen}
          aria-label="Toggle Navigation Menu"
        >
          {mobileMenuOpen ? 'Close' : 'Menu'}
        </button>
      </header>

      {/* Mobile Bottom Navigation Sheet */}
      {mobileMenuOpen && (
        <div
          className="polaris-mobile-overlay"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="polaris-mobile-sheet"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-label="Mobile Navigation"
          >
            <div className="polaris-mobile-sheet-header">
              <span className="polaris-brand-sub">Navigation</span>
              <button
                className="polaris-mobile-sheet-close"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close menu"
              >
                ✕
              </button>
            </div>
            <div className="polaris-mobile-sheet-links">
              {NAV_SECTIONS.map((section) => (
                <div key={section.title} className="polaris-rail-section">
                  <span className="polaris-rail-section-title">{section.title}</span>
                  <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
                    {section.items.map((item) => (
                      <li key={item.to}>
                        <NavLink
                          to={item.to}
                          end={item.to === '/'}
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
              <span className="polaris-sync-text">{syncState}</span>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Viewport */}
      <main id="main-content" className="polaris-main-viewport" tabIndex={-1}>
        <div className="polaris-content-container">
          <Outlet />
        </div>
      </main>
    </div>
  );
};
