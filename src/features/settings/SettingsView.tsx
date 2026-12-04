import React, { useEffect, useRef, useState } from 'react';
import { storageAdapter } from '@/data/storage/storage-adapter';
import {
  clearUserLocalCaches,
  getStoredDeviceLayout,
  setStoredDeviceLayout,
} from '@/data/firestore/local-cache';
import { THEME_REGISTRY } from '@/domain/themes';
import { validateBackupJson } from '@/domain/backup';
import {
  getCloudAccountSnapshot,
  loginWithEmail,
  loginWithGoogle,
  logoutAccount,
  resetPassword,
  retainCloudAccountController,
  subscribeCloudState,
  triggerManualCloudSync,
} from '@/data/firestore/cloud-sync';
import { selectTheme } from '@/ui/selectTheme';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import { FieldError, getFieldValidationProps } from '@/ui/FieldError';
import type { LayoutMode, ThemeCategory, UserTheme } from '@/domain/types';
import './SettingsView.css';

type ThemeFilter = 'all' | ThemeCategory;

const CATEGORY_FILTERS: readonly { id: ThemeFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
  { id: 'study', label: 'Study' },
];

const CATEGORY_LABELS: Record<ThemeCategory, string> = {
  light: 'Light',
  dark: 'Dark',
  study: 'Study',
};

function validateDisplayName(value: string): string | null {
  if (!value.trim()) {
    return 'Display name cannot be empty.';
  }
  return null;
}

export const SettingsView: React.FC = () => {
  const initialProfile = storageAdapter.getProfile();
  const [theme, setTheme] = useState<UserTheme>(initialProfile.theme);
  const [layoutMode, setLayoutMode] = useState<LayoutMode>(
    initialProfile.layoutMode ?? getStoredDeviceLayout() ?? 'hairline',
  );
  const [categoryFilter, setCategoryFilter] = useState<ThemeFilter>('all');
  const [copiedHex, setCopiedHex] = useState<string | null>(null);
  const [copyBlockedHex, setCopyBlockedHex] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const [displayName, setDisplayName] = useState<string>(initialProfile.displayName);
  const [nameError, setNameError] = useState<string | null>(null);
  const [lastExportedAt, setLastExportedAt] = useState<string | null>(storageAdapter.getLastExportedAt());
  const [importMessage, setImportMessage] = useState<{ success: boolean; text: string } | null>(null);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [importConfirmOpen, setImportConfirmOpen] = useState(false);
  const [pendingImportContent, setPendingImportContent] = useState<string | null>(null);
  const [pendingSummary, setPendingSummary] = useState<{
    topics: number;
    mocks: number;
    runs: number;
    attempts: number;
    events: number;
    trackEvents?: number;
    schemaVersion?: 1 | 2;
  } | null>(null);
  const [trackWorkspace, setTrackWorkspace] = useState(() => storageAdapter.getTrackWorkspaceState());
  const [cloudSnapshot, setCloudSnapshot] = useState(() => getCloudAccountSnapshot());
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authEmailError, setAuthEmailError] = useState<string | null>(null);
  const [authPasswordError, setAuthPasswordError] = useState<string | null>(null);
  const [authStatus, setAuthStatus] = useState<{ success: boolean; text: string } | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  useEffect(() => {
    const syncFromStorage = () => {
      const p = storageAdapter.getProfile();
      setTheme(p.theme);
      setLayoutMode(p.layoutMode ?? getStoredDeviceLayout() ?? 'hairline');
      setDisplayName(p.displayName);
      setLastExportedAt(storageAdapter.getLastExportedAt());
      setTrackWorkspace(storageAdapter.getTrackWorkspaceState());
    };
    return storageAdapter.subscribe(syncFromStorage);
  }, []);

  useEffect(() => {
    const release = retainCloudAccountController();
    setCloudSnapshot(getCloudAccountSnapshot());
    const unsub = subscribeCloudState(() => {
      setCloudSnapshot(getCloudAccountSnapshot());
    });
    return () => {
      unsub();
      release();
    };
  }, []);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleLayoutChange = (nextLayout: LayoutMode) => {
    setLayoutMode(nextLayout);
    storageAdapter.updateProfile({ layoutMode: nextLayout });
    setStoredDeviceLayout(nextLayout);
  };

  const handleCopySwatch = async (hex: string) => {
    let copied = false;
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(hex);
        copied = true;
      } catch {
        // Fall through to textarea fallback
      }
    }
    if (!copied && typeof document !== 'undefined') {
      try {
        const textarea = document.createElement('textarea');
        textarea.value = hex;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        try {
          textarea.focus();
          textarea.select();
          copied = document.execCommand('copy');
        } finally {
          if (textarea.parentNode) {
            textarea.parentNode.removeChild(textarea);
          }
        }
      } catch {
        // Ignore clipboard errors in restricted environments
      }
    }
    if (copied) {
      setCopiedHex(hex);
      setCopyBlockedHex(null);
    } else {
      setCopiedHex(null);
      setCopyBlockedHex(hex);
    }
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopiedHex(null);
      setCopyBlockedHex(null);
    }, 2000);
  };

  const visibleThemes =
    categoryFilter === 'all'
      ? THEME_REGISTRY
      : THEME_REGISTRY.filter((meta) => meta.category === categoryFilter);

  const handleNameChange = (e: React.FormEvent) => {
    e.preventDefault();
    const err = validateDisplayName(displayName);
    setNameError(err);
    if (err) {
      return;
    }

    storageAdapter.updateProfile({ displayName: displayName.trim() });
    setImportMessage({ success: true, text: 'Profile display name updated.' });
  };

  const formatBackupStatus = (isoDate: string | null): string => {
    if (!isoDate) return 'Last backup: Never';
    const now = new Date();
    const exported = new Date(isoDate);
    const diffMs = now.getTime() - exported.getTime();
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
    if (diffDays <= 0) return 'Last backup: Today';
    if (diffDays === 1) return 'Last backup: 1 day ago';
    return `Last backup: ${diffDays} days ago`;
  };

  const handleExport = () => {
    const data = storageAdapter.exportUserData();
    storageAdapter.recordExport();
    setLastExportedAt(storageAdapter.getLastExportedAt());
    const jsonString = JSON.stringify(data, null, 2);
    const blob = new Blob([jsonString], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `polaris-backup-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportV2 = () => {
    const data = storageAdapter.exportV2EventsBackup();
    storageAdapter.recordExport();
    setLastExportedAt(storageAdapter.getLastExportedAt());
    const jsonString = JSON.stringify(data, null, 2);
    const blob = new Blob([jsonString], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `polaris-events-v2-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      setImportMessage({ success: false, text: 'Import rejected: Backup file exceeds the 5MB size limit.' });
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      const result = validateBackupJson(content);
      if (!result.ok) {
        setImportMessage({
          success: false,
          text: `Import rejected: ${result.error}`,
        });
        return;
      }

      setPendingImportContent(content);
      setPendingSummary({
        topics: result.summary.topics,
        mocks: result.summary.mocks,
        runs: result.summary.runs,
        attempts: result.summary.attempts,
        events: result.summary.events,
        trackEvents: result.summary.trackEvents,
        schemaVersion: result.schemaVersion,
      });
      setImportConfirmOpen(true);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleConfirmImport = () => {
    if (!pendingImportContent) return;

    const res = storageAdapter.importUserData(pendingImportContent);
    if (res.success) {
      setImportMessage({
        success: true,
        text: `${res.message} (${res.summary?.topicsUpdated ?? 0} topics, ${res.summary?.mocksLoaded ?? 0} mocks, ${res.summary?.newEventsMerged ?? 0} new events merged).`,
      });
    } else {
      setImportMessage({ success: false, text: res.message });
    }
    setImportConfirmOpen(false);
    setPendingImportContent(null);
    setPendingSummary(null);
  };

  const handleDeleteAccount = () => {
    storageAdapter.deleteAccountData();
    clearUserLocalCaches();
    setNameError(null);
    setDeleteConfirmOpen(false);
    setImportMessage({ success: true, text: 'All personal data deleted. Storage reset to initial state.' });
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = authEmail.trim();
    const emailErr =
      !trimmedEmail || !trimmedEmail.includes('@') ? 'Enter a valid email address.' : null;
    const passwordErr =
      !authPassword
        ? 'Enter your password.'
        : authMode === 'signup' && authPassword.length < 6
        ? 'Password must be at least 6 characters long.'
        : null;

    setAuthEmailError(emailErr);
    setAuthPasswordError(passwordErr);
    if (emailErr || passwordErr) return;

    setAuthBusy(true);
    setAuthStatus(null);
    try {
      await loginWithEmail(trimmedEmail, authPassword, authMode === 'signup');
      setAuthPassword('');
      setAuthStatus({
        success: true,
        text:
          authMode === 'signup'
            ? 'Account created and linked to this device.'
            : 'Signed in. Cloud sync is running.',
      });
    } catch (err: unknown) {
      setAuthStatus({
        success: false,
        text: err instanceof Error ? err.message : 'Authentication failed.',
      });
    } finally {
      setAuthBusy(false);
    }
  };

  const handleGoogleLogin = async () => {
    setAuthBusy(true);
    setAuthStatus(null);
    try {
      await loginWithGoogle();
      setAuthStatus({ success: true, text: 'Signed in with Google.' });
    } catch (err: unknown) {
      setAuthStatus({
        success: false,
        text: err instanceof Error ? err.message : 'Google sign-in failed.',
      });
    } finally {
      setAuthBusy(false);
    }
  };

  const handleResetPassword = async () => {
    const trimmedEmail = authEmail.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setAuthEmailError('Enter your account email first to receive a reset link.');
      return;
    }
    setAuthBusy(true);
    setAuthStatus(null);
    try {
      await resetPassword(trimmedEmail);
      setAuthStatus({
        success: true,
        text: `Password reset email sent to ${trimmedEmail}.`,
      });
    } catch (err: unknown) {
      setAuthStatus({
        success: false,
        text: err instanceof Error ? err.message : 'Could not send reset email.',
      });
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = () => {
    clearUserLocalCaches();
    storageAdapter.deleteAccountData();
    setNameError(null);
    setLogoutConfirmOpen(false);
    setImportMessage({ success: true, text: 'Signed out. User session cache cleared while preserving device theme.' });
  };

  return (
    <div className="settings-view">
      <div className="settings-header">
        <h1 className="settings-title">Settings</h1>
        <p className="settings-subtitle">
          Manage your theme, local study data backup, and account preferences.
        </p>
      </div>

      {importMessage && (
        <div
          className={`settings-status-banner ${
            importMessage.success ? 'settings-status-banner--success' : 'settings-status-banner--error'
          }`}
        >
          {importMessage.text}
        </div>
      )}

      <div className="settings-grid" data-grid="fibonacci">
        {/* Left Track (5fr): Style Atlas Theme & Layout Switcher */}
        <section className="settings-section">
          <h2 className="settings-section-title">Appearance & Theme</h2>
          <p className="settings-section-desc">
            Choose a Style Atlas theme across Light, Dark, and Study categories, inspect its palette swatches, or switch layout density.
          </p>

          <div className="settings-controls-bar">
            <div role="group" aria-label="Theme selection" className="settings-control-group">
              <Button
                type="button"
                variant={theme === 'system' ? 'primary' : 'secondary'}
                aria-pressed={theme === 'system'}
                onClick={(event) => selectTheme('system', event)}
              >
                System Default
              </Button>
            </div>

            <div role="group" aria-label="Layout mode" className="settings-control-group">
              <Button
                type="button"
                variant={layoutMode === 'hairline' ? 'primary' : 'secondary'}
                aria-pressed={layoutMode === 'hairline'}
                onClick={() => handleLayoutChange('hairline')}
              >
                Editorial Hairline
              </Button>
              <Button
                type="button"
                variant={layoutMode === 'card' ? 'primary' : 'secondary'}
                aria-pressed={layoutMode === 'card'}
                onClick={() => handleLayoutChange('card')}
              >
                Classic Cards
              </Button>
            </div>
          </div>

          <div
            role="group"
            aria-label="Theme category"
            className="settings-filter-bar"
          >
            {CATEGORY_FILTERS.map((cat) => {
              const isSelected = categoryFilter === cat.id;
              return (
                <Button
                  key={cat.id}
                  type="button"
                  variant={isSelected ? 'primary' : 'secondary'}
                  aria-pressed={isSelected}
                  onClick={() => setCategoryFilter(cat.id)}
                >
                  {cat.label}
                </Button>
              );
            })}

            <div aria-live="polite" className="settings-copied-status font-mono tabular-nums">
              {copiedHex
                ? `Copied ${copiedHex}`
                : copyBlockedHex
                ? `Selected ${copyBlockedHex} (copy unavailable)`
                : ''}
            </div>
          </div>

          <div className="settings-theme-grid">
            {visibleThemes.map((meta) => {
              const isActive = theme === meta.id;
              const accessibleLabel =
                meta.id === 'light'
                  ? 'Polaris Light (Warm Cream Paper)'
                  : meta.id === 'dark'
                  ? 'Polaris Dark (Forest Warm Dark)'
                  : meta.accessibleName;
              const descId = `theme-desc-${meta.id}`;

              return (
                <div
                  key={meta.id}
                  className={`settings-theme-card ${isActive ? 'settings-theme-card--active' : ''}`}
                >
                  <button
                    type="button"
                    aria-pressed={isActive}
                    aria-label={accessibleLabel}
                    aria-describedby={descId}
                    onClick={(event) => selectTheme(meta.id, event)}
                    className={`settings-theme-btn ${isActive ? 'settings-theme-btn--active' : ''}`}
                  >
                    <div className="settings-theme-btn-head">
                      <span className="settings-theme-name">{meta.displayName}</span>
                      <span
                        className={`settings-theme-cat ${isActive ? 'settings-theme-cat--active' : ''}`}
                      >
                        {CATEGORY_LABELS[meta.category]}
                      </span>
                    </div>
                    <div id={descId} className="settings-theme-meta">
                      <span>
                        {meta.fontPairing} · {meta.layoutStyle}
                      </span>{' '}
                      <span>{meta.description}</span>
                    </div>
                  </button>

                  <div className="settings-swatch-grid">
                    {meta.swatches.map((swatch) => (
                      <button
                        key={swatch.role}
                        type="button"
                        aria-label={`Copy ${swatch.label} hex ${swatch.hex}`}
                        onClick={() => handleCopySwatch(swatch.hex)}
                        className="settings-swatch-btn"
                      >
                        <span
                          aria-hidden="true"
                          className="settings-swatch-chip"
                          style={{ backgroundColor: swatch.hex }}
                        />
                        <span className="settings-swatch-hex font-mono tabular-nums">
                          {swatch.hex}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Right Track (8fr): Profile, Backup, Session, Danger Zone */}
        <div className="settings-stack">
          {/* Profile Section */}
          <section className="settings-section">
            <h2 className="settings-section-title settings-section-title--profile">
              Profile
            </h2>

            <form noValidate onSubmit={handleNameChange} className="settings-profile-form">
              <div className="settings-profile-field">
                <label htmlFor="display-name" className="settings-field-label">
                  Display Name
                </label>
                <input
                  id="display-name"
                  type="text"
                  value={displayName}
                  onChange={(e) => {
                    const next = e.target.value;
                    setDisplayName(next);
                    if (nameError) {
                      setNameError(validateDisplayName(next));
                    }
                  }}
                  className="settings-input"
                  {...getFieldValidationProps(nameError, 'display-name-error')}
                />
                <FieldError id="display-name-error" error={nameError} />
              </div>
              <Button type="submit" variant="secondary" className="settings-profile-submit">
                Save
              </Button>
            </form>
          </section>

          {/* Data Export & Import */}
          <section className="settings-section">
            <h2 className="settings-section-title">Data Backup & Transfer</h2>
            <p className="settings-section-desc">
              Export a complete JSON backup of your progress, targets, attempts, and skill event logs.
            </p>

            <div className="settings-backup-actions">
              <Button variant="secondary" onClick={handleExport}>
                Export All Data (JSON)
              </Button>

              <Button variant="secondary" onClick={handleExportV2}>
                Export 7-Track Events (v2 JSON)
              </Button>

              <label className="settings-file-label">
                Import Backup File
                <input
                  type="file"
                  accept=".json"
                  onChange={handleImportFile}
                  className="sr-only"
                />
              </label>
            </div>

            <p className="settings-backup-status font-mono tabular-nums">
              {formatBackupStatus(lastExportedAt)}
            </p>
          </section>

          {trackWorkspace.legacyArchives.size > 0 && (
            <section className="settings-section" aria-labelledby="legacy-archives-heading">
              <h2 id="legacy-archives-heading" className="settings-section-title">
                Original records from earlier Polaris versions
              </h2>
              <p className="settings-section-desc">
                Archived snapshots imported from historical v1 backups are preserved read-only so no older record is lost during 7-track migration.
              </p>
              <div className="settings-archive-list">
                {[...trackWorkspace.legacyArchives.entries()].map(([fieldKey, rawJson]) => (
                  <details key={fieldKey} className="settings-archive-item">
                    <summary className="settings-archive-summary">
                      <span>{fieldKey}</span>
                      <span className="font-mono tabular-nums">
                        {rawJson.length.toLocaleString()} chars
                      </span>
                    </summary>
                    <pre className="settings-archive-pre font-mono">
                      {rawJson.length > 2000 ? `${rawJson.slice(0, 2000)}\n... (truncated preview)` : rawJson}
                    </pre>
                  </details>
                ))}
              </div>
            </section>
          )}

          {/* Account & Cloud Sync */}
          <section className="settings-section" aria-labelledby="account-sync-heading">
            <h2 id="account-sync-heading" className="settings-section-title">
              Account & Cloud Sync
            </h2>

            {!cloudSnapshot.configured ? (
              <p className="settings-section-desc">
                Running in local-only offline guest mode. Your study progress and 7-track logs stay safely on this device, and you can move them anytime with JSON Backup. Set <code>VITE_FIREBASE_*</code> variables to enable optional multi-device sync.
              </p>
            ) : cloudSnapshot.uid ? (
              <div className="settings-cloud-account-box">
                <p className="settings-section-desc">
                  Signed in as <strong>{cloudSnapshot.email || cloudSnapshot.uid}</strong>. Sync status:{' '}
                  <span className="font-mono tabular-nums">{cloudSnapshot.syncStatus}</span>
                </p>
                {authStatus && (
                  <div
                    role="status"
                    className={`settings-status-banner ${
                      authStatus.success ? 'settings-status-banner--success' : 'settings-status-banner--error'
                    }`}
                  >
                    {authStatus.text}
                  </div>
                )}
                <div className="settings-backup-actions">
                  <Button
                    variant="secondary"
                    disabled={authBusy}
                    onClick={() => void triggerManualCloudSync()}
                  >
                    {cloudSnapshot.syncStatus.includes('Retry') ? 'Retry Sync' : 'Sync Now'}
                  </Button>
                  <Button
                    variant="secondary"
                    disabled={authBusy}
                    onClick={() => {
                      setAuthBusy(true);
                      void logoutAccount().finally(() => setAuthBusy(false));
                    }}
                  >
                    Sign Out Account
                  </Button>
                </div>
              </div>
            ) : (
              <div className="settings-cloud-auth-box">
                <p className="settings-section-desc">
                  Sign in with email or Google to keep your 7-track checklist and practice logs synced across devices.
                </p>
                <div className="settings-control-group" role="group" aria-label="Authentication mode">
                  <button
                    type="button"
                    aria-pressed={authMode === 'signin'}
                    onClick={() => {
                      setAuthMode('signin');
                      setAuthStatus(null);
                    }}
                    className={`settings-swatch-btn ${authMode === 'signin' ? 'settings-theme-btn--active' : ''}`}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    aria-pressed={authMode === 'signup'}
                    onClick={() => {
                      setAuthMode('signup');
                      setAuthStatus(null);
                    }}
                    className={`settings-swatch-btn ${authMode === 'signup' ? 'settings-theme-btn--active' : ''}`}
                  >
                    Create Account
                  </button>
                </div>

                {authStatus && (
                  <div
                    role="status"
                    className={`settings-status-banner ${
                      authStatus.success ? 'settings-status-banner--success' : 'settings-status-banner--error'
                    }`}
                  >
                    {authStatus.text}
                  </div>
                )}

                <form noValidate onSubmit={(e) => void handleAuthSubmit(e)} className="settings-cloud-form">
                  <div className="settings-profile-field">
                    <label htmlFor="cloud-auth-email" className="settings-field-label">
                      Email Address
                    </label>
                    <input
                      id="cloud-auth-email"
                      type="email"
                      className="settings-input"
                      value={authEmail}
                      onChange={(e) => {
                        setAuthEmail(e.target.value);
                        if (authEmailError) setAuthEmailError(null);
                      }}
                      {...getFieldValidationProps(authEmailError, 'cloud-auth-email-error')}
                    />
                    <FieldError id="cloud-auth-email-error" error={authEmailError} />
                  </div>

                  <div className="settings-profile-field">
                    <label htmlFor="cloud-auth-password" className="settings-field-label">
                      Password
                    </label>
                    <input
                      id="cloud-auth-password"
                      type="password"
                      className="settings-input"
                      value={authPassword}
                      onChange={(e) => {
                        setAuthPassword(e.target.value);
                        if (authPasswordError) setAuthPasswordError(null);
                      }}
                      {...getFieldValidationProps(authPasswordError, 'cloud-auth-password-error')}
                    />
                    <FieldError id="cloud-auth-password-error" error={authPasswordError} />
                  </div>

                  <div className="settings-backup-actions">
                    <Button type="submit" variant="primary" disabled={authBusy}>
                      {authMode === 'signup' ? 'Create Account' : 'Sign In'}
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={authBusy}
                      onClick={() => void handleResetPassword()}
                    >
                      Reset Password
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={authBusy}
                      onClick={() => void handleGoogleLogin()}
                    >
                      Continue with Google
                    </Button>
                  </div>
                </form>
              </div>
            )}
          </section>

          {/* Account Session / Sign Out */}
          <section className="settings-section">
            <h2 className="settings-section-title">Account Session</h2>
            <p className="settings-section-desc">
              Sign out of this device to wipe local cache and personal data while preserving device theme settings.
            </p>

            <Button variant="secondary" onClick={() => setLogoutConfirmOpen(true)}>
              Sign Out / Clear Cache
            </Button>
          </section>

          {/* Danger Zone: Account Deletion */}
          <section className="settings-section settings-section--danger">
            <h2 className="settings-section-title settings-section-title--danger">
              Reset All Data
            </h2>
            <p className="settings-section-desc">
              Permanently delete all personal study records, attempt history, and reset the tracker to factory defaults.
            </p>

            <Button variant="danger" onClick={() => setDeleteConfirmOpen(true)}>
              Delete and Reset All Data
            </Button>
          </section>
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      <Dialog
        isOpen={deleteConfirmOpen}
        onClose={() => setDeleteConfirmOpen(false)}
        title="Confirm Data Deletion"
      >
        <p className="settings-dialog-danger-copy">
          Warning: This action will permanently erase your targets, custom mock entries, practice attempts, and skill logs. This cannot be undone.
        </p>
        <div className="settings-dialog-actions">
          <Button variant="secondary" onClick={() => setDeleteConfirmOpen(false)}>
            Cancel
          </Button>
          <Button variant="danger" onClick={handleDeleteAccount}>
            Permanently Delete Everything
          </Button>
        </div>
      </Dialog>

      {/* Sign Out Confirmation Modal */}
      <Dialog
        isOpen={logoutConfirmOpen}
        onClose={() => setLogoutConfirmOpen(false)}
        title="Confirm Sign Out"
      >
        <p className="settings-dialog-copy">
          Signing out will wipe all user cache keys from this device while preserving your theme preference.
        </p>
        <div className="settings-dialog-actions">
          <Button variant="secondary" onClick={() => setLogoutConfirmOpen(false)}>
            Cancel
          </Button>
          <Button variant="primary" onClick={handleSignOut}>
            Sign Out
          </Button>
        </div>
      </Dialog>

      {/* Import Confirmation Modal */}
      <Dialog
        isOpen={importConfirmOpen}
        onClose={() => {
          setImportConfirmOpen(false);
          setPendingImportContent(null);
          setPendingSummary(null);
        }}
        title="Confirm Data Import"
      >
        <p className="settings-dialog-lead">
          Review the backup contents to be imported:
        </p>
        {pendingSummary && (
          <ul className="settings-dialog-summary">
            <li>
              Topics progress: <span className="font-mono tabular-nums">{pendingSummary.topics}</span> records
            </li>
            <li>
              Mock tests: <span className="font-mono tabular-nums">{pendingSummary.mocks}</span> entries
            </li>
            <li>
              Focus runs: <span className="font-mono tabular-nums">{pendingSummary.runs}</span> sessions
            </li>
            <li>
              Practice attempts: <span className="font-mono tabular-nums">{pendingSummary.attempts}</span> submissions
            </li>
            <li>
              Skill events: <span className="font-mono tabular-nums">{pendingSummary.events}</span> events (will be safely merged append-only)
            </li>
            {pendingSummary.trackEvents !== undefined && (
              <li>
                Multi-track events: <span className="font-mono tabular-nums">{pendingSummary.trackEvents}</span> records (schema v{pendingSummary.schemaVersion ?? 1})
              </li>
            )}
          </ul>
        )}
        <p className="settings-dialog-notice">
          {pendingSummary?.schemaVersion === 2
            ? 'Notice: Importing a v2 backup merges new 7-track study events, custom topics, and outside practice logs append-only into your workspace without erasing existing records.'
            : 'Notice: Importing replaces your current topics progress, targets, mocks, and attempts. Existing skill events are preserved and new events are appended.'}
        </p>
        <div className="settings-dialog-actions">
          <Button
            variant="secondary"
            onClick={() => {
              setImportConfirmOpen(false);
              setPendingImportContent(null);
              setPendingSummary(null);
            }}
          >
            Cancel
          </Button>
          <Button variant="primary" onClick={handleConfirmImport}>
            Confirm and Apply Import
          </Button>
        </div>
      </Dialog>
    </div>
  );
};
