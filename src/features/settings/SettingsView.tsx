import React, { useState } from 'react';
import { storageAdapter } from '@/data/storage/storage-adapter';
import { clearUserLocalCaches, setStoredDeviceTheme } from '@/data/firestore/local-cache';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import type { UserTheme } from '@/domain/types';

export const SettingsView: React.FC = () => {
  const profile = storageAdapter.getProfile();
  const [theme, setTheme] = useState<UserTheme>(profile.theme);
  const [displayName, setDisplayName] = useState<string>(profile.displayName);
  const [lastExportedAt, setLastExportedAt] = useState<string | null>(storageAdapter.getLastExportedAt());
  const [importMessage, setImportMessage] = useState<{ success: boolean; text: string } | null>(null);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [importConfirmOpen, setImportConfirmOpen] = useState(false);
  const [pendingImportContent, setPendingImportContent] = useState<string | null>(null);
  const [pendingSummary, setPendingSummary] = useState<Record<string, number> | null>(null);

  const handleThemeChange = (newTheme: UserTheme) => {
    setTheme(newTheme);
    storageAdapter.updateProfile({ theme: newTheme });
    setStoredDeviceTheme(newTheme);
  };

  const handleNameChange = (e: React.FormEvent) => {
    e.preventDefault();
    storageAdapter.updateProfile({ displayName: displayName.trim() || 'Aspirant' });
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
      try {
        const parsed = JSON.parse(content);
        if (!parsed || parsed.schemaVersion !== 1) {
          setImportMessage({
            success: false,
            text: 'Import rejected: Unsupported or invalid backup schema version. Expected schemaVersion 1.',
          });
          return;
        }

        setPendingImportContent(content);
        setPendingSummary({
          topics: Object.keys(parsed.topicProgress ?? {}).length,
          mocks: Array.isArray(parsed.mocks) ? parsed.mocks.length : 0,
          runs: Array.isArray(parsed.runs) ? parsed.runs.length : 0,
          attempts: Array.isArray(parsed.attempts) ? parsed.attempts.length : 0,
          events: Array.isArray(parsed.events) ? parsed.events.length : 0,
        });
        setImportConfirmOpen(true);
      } catch (err: any) {
        setImportMessage({ success: false, text: `Import rejected: Malformed JSON (${err.message}).` });
      }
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
    setDeleteConfirmOpen(false);
    setImportMessage({ success: true, text: 'All personal data deleted. Storage reset to initial state.' });
  };

  const handleSignOut = () => {
    clearUserLocalCaches();
    storageAdapter.deleteAccountData();
    setLogoutConfirmOpen(false);
    setImportMessage({ success: true, text: 'Signed out. User session cache cleared while preserving device theme.' });
  };

  return (
    <div className="settings-view">
      <div style={{ borderBottom: '1px solid var(--line)', paddingBottom: 'var(--space-4)', marginBottom: 'var(--space-6)' }}>
        <h1 style={{ fontSize: 'var(--font-h1-size)', marginBottom: 'var(--space-1)' }}>
          Settings
        </h1>
        <p style={{ color: 'var(--muted)', fontSize: 'var(--font-body-size)' }}>
          Manage your theme, local study data backup, and account preferences.
        </p>
      </div>

      {importMessage && (
        <div
          style={{
            padding: 'var(--space-4)',
            backgroundColor: importMessage.success ? 'var(--sage)' : 'var(--paper)',
            border: `1px solid ${importMessage.success ? 'var(--green)' : 'var(--wrong)'}`,
            borderRadius: 'var(--radius-md)',
            marginBottom: 'var(--space-6)',
            color: importMessage.success ? 'var(--correct-text)' : 'var(--wrong-text)',
          }}
        >
          {importMessage.text}
        </div>
      )}

      {/* Profile Section */}
      <div
        style={{
          backgroundColor: 'var(--surface)',
          border: '1px solid var(--line)',
          borderRadius: 'var(--radius-lg)',
          padding: 'var(--space-6)',
          marginBottom: 'var(--space-6)',
          maxWidth: '680px',
        }}
      >
        <h2 style={{ fontSize: 'var(--font-h2-size)', marginBottom: 'var(--space-4)' }}>
          Profile
        </h2>

        <form onSubmit={handleNameChange} style={{ display: 'flex', gap: 'var(--space-3)', alignItems: 'flex-end' }}>
          <div style={{ flex: 1 }}>
            <label
              htmlFor="display-name"
              style={{ display: 'block', fontSize: 'var(--font-small-size)', marginBottom: 'var(--space-1)' }}
            >
              Display Name
            </label>
            <input
              id="display-name"
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              style={{ width: '100%' }}
            />
          </div>
          <Button type="submit" variant="secondary">
            Save
          </Button>
        </form>
      </div>

      {/* Theme Switcher */}
      <div
        style={{
          backgroundColor: 'var(--surface)',
          border: '1px solid var(--line)',
          borderRadius: 'var(--radius-lg)',
          padding: 'var(--space-6)',
          marginBottom: 'var(--space-6)',
          maxWidth: '680px',
        }}
      >
        <h2 style={{ fontSize: 'var(--font-h2-size)', marginBottom: 'var(--space-2)' }}>
          Appearance & Theme
        </h2>
        <p style={{ color: 'var(--muted)', fontSize: 'var(--font-small-size)', marginBottom: 'var(--space-4)' }}>
          Choose between warm editorial cream paper or warm forest dark.
        </p>

        <div
          role="group"
          aria-label="Theme selection"
          style={{ display: 'flex', gap: 'var(--space-3)', flexWrap: 'wrap' }}
        >
          <Button
            variant={theme === 'light' ? 'primary' : 'secondary'}
            aria-pressed={theme === 'light'}
            onClick={() => handleThemeChange('light')}
          >
            Light (Warm Cream Paper)
          </Button>
          <Button
            variant={theme === 'dark' ? 'primary' : 'secondary'}
            aria-pressed={theme === 'dark'}
            onClick={() => handleThemeChange('dark')}
          >
            Dark (Forest Warm Dark)
          </Button>
          <Button
            variant={theme === 'system' ? 'primary' : 'secondary'}
            aria-pressed={theme === 'system'}
            onClick={() => handleThemeChange('system')}
          >
            System Default
          </Button>
        </div>
      </div>

      {/* Data Export & Import */}
      <div
        style={{
          backgroundColor: 'var(--surface)',
          border: '1px solid var(--line)',
          borderRadius: 'var(--radius-lg)',
          padding: 'var(--space-6)',
          marginBottom: 'var(--space-6)',
          maxWidth: '680px',
        }}
      >
        <h2 style={{ fontSize: 'var(--font-h2-size)', marginBottom: 'var(--space-2)' }}>
          Data Backup & Transfer
        </h2>
        <p style={{ color: 'var(--muted)', fontSize: 'var(--font-small-size)', marginBottom: 'var(--space-4)' }}>
          Export a complete JSON backup of your progress, targets, attempts, and skill event logs.
        </p>

        <div style={{ display: 'flex', gap: 'var(--space-4)', flexWrap: 'wrap', alignItems: 'center' }}>
          <Button variant="secondary" onClick={handleExport}>
            Export All Data (JSON)
          </Button>

          <label
            className="settings-file-label"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              minHeight: '44px',
              padding: 'var(--space-2) var(--space-5)',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--line)',
              backgroundColor: 'var(--surface)',
              color: 'var(--ink)',
              fontSize: 'var(--font-body-size)',
              cursor: 'pointer',
              fontWeight: 500,
            }}
          >
            Import Backup File
            <input
              type="file"
              accept=".json"
              onChange={handleImportFile}
              className="sr-only"
            />
          </label>
        </div>

        <p style={{ fontSize: 'var(--font-label-size)', color: 'var(--muted)', marginTop: 'var(--space-3)', marginBottom: 0 }}>
          {formatBackupStatus(lastExportedAt)}
        </p>
      </div>

      {/* Account Session / Sign Out */}
      <div
        style={{
          backgroundColor: 'var(--surface)',
          border: '1px solid var(--line)',
          borderRadius: 'var(--radius-lg)',
          padding: 'var(--space-6)',
          marginBottom: 'var(--space-6)',
          maxWidth: '680px',
        }}
      >
        <h2 style={{ fontSize: 'var(--font-h2-size)', marginBottom: 'var(--space-2)' }}>
          Account Session
        </h2>
        <p style={{ color: 'var(--muted)', fontSize: 'var(--font-small-size)', marginBottom: 'var(--space-4)' }}>
          Sign out of this device to wipe local cache and personal data while preserving device theme settings.
        </p>

        <Button variant="secondary" onClick={() => setLogoutConfirmOpen(true)}>
          Sign Out / Clear Cache
        </Button>
      </div>

      {/* Danger Zone: Account Deletion */}
      <div
        style={{
          backgroundColor: 'var(--surface)',
          border: '1px solid var(--wrong)',
          borderRadius: 'var(--radius-lg)',
          padding: 'var(--space-6)',
          maxWidth: '680px',
        }}
      >
        <h2 style={{ fontSize: 'var(--font-h2-size)', color: 'var(--wrong-text)', marginBottom: 'var(--space-2)' }}>
          Reset All Data
        </h2>
        <p style={{ color: 'var(--muted)', fontSize: 'var(--font-small-size)', marginBottom: 'var(--space-4)' }}>
          Permanently delete all personal study records, attempt history, and reset the tracker to factory defaults.
        </p>

        <Button variant="danger" onClick={() => setDeleteConfirmOpen(true)}>
          Delete and Reset All Data
        </Button>
      </div>

      {/* Delete Confirmation Modal */}
      <Dialog
        isOpen={deleteConfirmOpen}
        onClose={() => setDeleteConfirmOpen(false)}
        title="Confirm Data Deletion"
      >
        <p style={{ color: 'var(--wrong-text)', marginBottom: 'var(--space-4)' }}>
          Warning: This action will permanently erase your targets, custom mock entries, practice attempts, and skill logs. This cannot be undone.
        </p>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-3)' }}>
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
        <p style={{ color: 'var(--ink)', marginBottom: 'var(--space-4)' }}>
          Signing out will wipe all user cache keys from this device while preserving your theme preference.
        </p>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-3)' }}>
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
        <p style={{ color: 'var(--ink)', marginBottom: 'var(--space-3)', fontSize: 'var(--font-body-size)' }}>
          Review the backup contents to be imported:
        </p>
        {pendingSummary && (
          <ul style={{ paddingLeft: 'var(--space-5)', marginBottom: 'var(--space-4)', fontSize: 'var(--font-small-size)', color: 'var(--muted)' }}>
            <li>Topics progress: {pendingSummary.topics} records</li>
            <li>Mock tests: {pendingSummary.mocks} entries</li>
            <li>Focus runs: {pendingSummary.runs} sessions</li>
            <li>Practice attempts: {pendingSummary.attempts} submissions</li>
            <li>Skill events: {pendingSummary.events} events (will be safely merged append-only)</li>
          </ul>
        )}
        <p style={{ color: 'var(--muted)', fontSize: 'var(--font-small-size)', marginBottom: 'var(--space-5)' }}>
          Notice: Importing replaces your current topics progress, targets, mocks, and attempts. Existing skill events are preserved and new events are appended.
        </p>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-3)' }}>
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
