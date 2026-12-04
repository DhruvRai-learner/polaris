import { act, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TRACKER_CACHE_KEYS, USER_CACHE_KEYS } from '@/data/firestore/local-cache';
import { storageAdapter } from '@/data/storage/storage-adapter';
import {
  createJsonBackupFile,
  mockCreateObjectURL,
  mountApp,
  navigateViaShell,
  resetE2EState,
  setMatchMediaState,
} from './helpers/e2e-harness';
import { openSyllabusGridTab } from './helpers/tracker-ui-helpers';

describe('Workflows Core Pairwise E2E — Tier 3 Baseline (P3, P4, P6)', { timeout: 60000 }, () => {
  beforeEach(() => {
    resetE2EState();
  });

  afterEach(() => {
    resetE2EState();
  });

  it('[P3] Focus completion + Mark as Mastered syncs to TrackerView and increases SkillsView points/events', () => {
    vi.useFakeTimers();
    setMatchMediaState({ reducedMotion: true });
    mountApp('/missions?topicId=networks-kcl-kvl-theorems');

    expect(
      screen.getByRole('heading', { name: /KCL, KVL, Thevenin & Norton Theorems/i }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Accept Mission and Start Timer/i }));
    act(() => {
      vi.advanceTimersByTime(0);
    });

    expect(screen.getByTestId('focus-countdown-ring')).toBeInTheDocument();

    // Check all study steps
    const steps = screen.getAllByRole('checkbox');
    expect(steps.length).toBe(3);
    for (const step of steps) {
      fireEvent.click(step);
    }

    // Advance fake clock >1s so finishRun event ID (`ev-${Date.now()}`) differs from run_started
    act(() => {
      vi.advanceTimersByTime(5000);
    });

    // Default testScorePercent is 75 (>= 66 passPercent)
    fireEvent.click(screen.getByRole('button', { name: /Finish and Score Session/i }));
    const masteryDialog = screen.getByRole('dialog', { name: /Mission Test Passed!/i });
    fireEvent.click(within(masteryDialog).getByRole('button', { name: /Mark as Mastered/i }));

    // Verify in TrackerView
    navigateViaShell(/Tracker/i);
    openSyllabusGridTab();
    const statusSelect = screen.getByLabelText(
      /Topic status for KCL, KVL, Thevenin & Norton Theorems/i,
    ) as HTMLSelectElement;
    expect(statusSelect.value).toBe('mastered');

    // Verify in SkillsView
    navigateViaShell(/Skills/i);
    expect(screen.getByText(/RUN STARTED/i)).toBeInTheDocument();
    expect(screen.getByText(/RUN FINISHED/i)).toBeInTheDocument();
    expect(screen.getByText(/^Study day$/i)).toBeInTheDocument();

    const events = storageAdapter.getEvents();
    expect(events.some((e) => e.kind === 'study_day')).toBe(true);
    expect(events.some((e) => e.kind === 'run_finished' && e.payload['credit'] === 'full')).toBe(
      true,
    );
  });

  it('[P4] Calculator modal isolates CBT keystrokes (2/Enter/C/M/N/P), restores focus on Escape, and feeds Q3 NAT +2 marks', () => {
    mountApp('/practice');

    // Navigate to Q3 (NAT, answer = 500, +2 marks)
    fireEvent.keyDown(window, { key: 'n' });
    fireEvent.keyDown(window, { key: 'n' });
    expect(screen.getByText('Question 3')).toBeInTheDocument();

    const calcTrigger = screen.getByRole('button', { name: /^Calculator$/i });
    calcTrigger.focus();
    fireEvent.click(calcTrigger);

    const calcDialog = screen.getByRole('dialog', { name: /GATE Scientific Calculator/i });

    // Operate calculator via keyboard: 250 * 2 = 500
    for (const key of ['2', '5', '0', '*', '2', 'Enter']) {
      fireEvent.keyDown(window, { key });
    }
    expect(within(calcDialog).getAllByText('500').length).toBeGreaterThanOrEqual(2);

    // Press CBT keys while modal is open: must NOT navigate or mark Q3
    for (const key of ['c', 'm', 'n', 'p']) {
      fireEvent.keyDown(window, { key });
    }

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: /GATE Scientific Calculator/i })).toBeNull();
    expect(document.activeElement).toBe(calcTrigger);

    // Still on Q3 and unmarked
    expect(screen.getByText('Question 3')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /☆ Mark for Review/i })).toBeInTheDocument();

    // Enter 500 into NAT input and submit
    const natInput = screen.getByLabelText(/Enter numerical value:/i);
    fireEvent.change(natInput, { target: { value: '500' } });
    fireEvent.click(screen.getByRole('button', { name: /Submit and Score/i }));

    expect(screen.getByText('Verified Correct').parentElement).toHaveTextContent('1');
    expect(screen.getByText('Scored Marks').parentElement).toHaveTextContent('2 / 6');
  });

  it('[P6] Theme persists across Sign Out (11+4 key wipe) and Backup Export/Import restores data append-only', async () => {
    const { capturedBlobs } = mockCreateObjectURL();
    mountApp('/settings');

    // Select Dark theme
    fireEvent.click(screen.getByRole('button', { name: /Dark \(Forest Warm Dark\)/i }));
    expect(window.localStorage.getItem('polaris.theme.v1')).toBe('dark');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');

    // Record progress, mock, and event
    storageAdapter.updateProgress('networks-kcl-kvl-theorems', {
      status: 'mastered',
      lecturesDone: 10,
    });
    storageAdapter.addMock({
      label: 'MT-P6-Pairwise',
      date: '2026-11-29',
      score: 79,
      maxScore: 100,
      minutes: 180,
      sillyMistakes: 2,
      conceptMistakes: 2,
      action: 'Review Bode plots',
    });
    storageAdapter.appendEvent({
      id: 'ev-p6-1',
      kind: 'study_day',
      at: '2026-11-29T09:00:00.000Z',
      payload: {},
    });

    // Export backup
    fireEvent.click(screen.getByRole('button', { name: /Export All Data \(JSON\)/i }));
    expect(capturedBlobs).toHaveLength(1);
    const exportedJson = JSON.stringify(storageAdapter.exportUserData());

    // Sign out
    fireEvent.click(screen.getByRole('button', { name: /Sign Out \/ Clear Cache/i }));
    const signOutDialog = screen.getByRole('dialog', { name: /Confirm Sign Out/i });
    fireEvent.click(within(signOutDialog).getByRole('button', { name: /^Sign Out$/i }));

    // Verify all 11 USER_CACHE_KEYS + 4 TRACKER_CACHE_KEYS wiped, polaris.theme.v1 preserved
    for (const key of USER_CACHE_KEYS) {
      expect(window.localStorage.getItem(key)).toBeNull();
    }
    for (const key of TRACKER_CACHE_KEYS) {
      expect(window.localStorage.getItem(key)).toBeNull();
    }
    expect(window.localStorage.getItem('polaris.theme.v1')).toBe('dark');

    // Add a post-signout event, then import backup to verify append-only merge + restoration
    storageAdapter.appendEvent({
      id: 'ev-p6-local-after-signout',
      kind: 'study_day',
      at: '2026-11-29T11:00:00.000Z',
      payload: {},
    });

    const fileInput = screen.getByLabelText(/Import Backup File/i) as HTMLInputElement;
    fireEvent.change(fileInput, {
      target: { files: [createJsonBackupFile(exportedJson, 'p6-backup.json')] },
    });

    const importDialog = await screen.findByRole('dialog', { name: /Confirm Data Import/i });
    fireEvent.click(within(importDialog).getByRole('button', { name: /Confirm and Apply Import/i }));

    expect(storageAdapter.getProgress('networks-kcl-kvl-theorems')?.status).toBe('mastered');
    expect(storageAdapter.getMocks().some((m) => m.label === 'MT-P6-Pairwise')).toBe(true);
    const mergedEventIds = storageAdapter.getEvents().map((e) => e.id);
    expect(mergedEventIds).toContain('ev-p6-1');
    expect(mergedEventIds).toContain('ev-p6-local-after-signout');
    expect(window.localStorage.getItem('polaris.theme.v1')).toBe('dark');
  });
});
