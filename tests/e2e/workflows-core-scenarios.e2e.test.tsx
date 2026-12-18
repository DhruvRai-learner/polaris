import { act, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TRACKER_CACHE_KEYS, USER_CACHE_KEYS } from '@/data/firestore/local-cache';
import { storageAdapter } from '@/data/storage/storage-adapter';
import {
  coldStartReloadApp,
  createJsonBackupFile,
  mockCreateObjectURL,
  mountApp,
  navigateViaShell,
  resetE2EState,
  setInputValue,
  setMatchMediaState,
} from './helpers/e2e-harness';
import {
  findInputInScope,
  openBlunderBookSection,
  openMockTestLogTab,
  openSprintSection,
  openSyllabusGridTab,
} from './helpers/tracker-ui-helpers';

describe('Workflows Core Scenarios E2E — Tier 4 Baseline (S1, S5, S6)', { timeout: 60000 }, () => {
  beforeEach(() => {
    resetE2EState();
  });

  afterEach(() => {
    resetE2EState();
  });

  it('[S1] Daily GATE ECE Full Prep Loop across all 7 routes (/ -> /missions -> /focus -> /practice -> /tracker -> /skills -> /settings)', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
    setMatchMediaState({ reducedMotion: true });
    mockCreateObjectURL();

    const { unmount } = mountApp('/');

    // 1. Today (/): edit exam paper day & verify pace updates
    fireEvent.click(screen.getByRole('button', { name: /Edit Target Date/i }));
    fireEvent.change(screen.getByLabelText(/Your Specific Paper Day/i), {
      target: { value: '2027-02-14' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Target/i }));
    expect(screen.getByRole('region', { name: 'Exam countdown' })).toHaveTextContent('Paper day · 14 Feb 2027');
    expect(screen.getByText(/lectures \/ day/i)).toBeInTheDocument();

    // 2. Missions (/missions): draw topic, tighten par time, accept
    navigateViaShell(/^Missions$/i);
    fireEvent.click(screen.getByRole('button', { name: /Draw a Topic/i }));
    act(() => {
      vi.advanceTimersByTime(0);
    });

    const missionHeading = screen.getByRole('heading', { level: 2 }).textContent || '';
    expect(missionHeading.length).toBeGreaterThan(0);

    const limitInput = screen.getByLabelText(/Target Limit in Minutes/i);
    fireEvent.change(limitInput, { target: { value: '45' } });
    fireEvent.click(screen.getByRole('button', { name: /Accept Mission and Start Timer/i }));
    act(() => {
      vi.advanceTimersByTime(0);
    });

    // 3. Focus (/focus): verify SVG ring, check all steps, finish & mark mastered
    expect(screen.getByTestId('focus-countdown-ring')).toBeInTheDocument();
    for (const cb of screen.getAllByRole('checkbox')) {
      fireEvent.click(cb);
    }
    fireEvent.click(screen.getByRole('button', { name: /Finish and Score Session/i }));
    const masteryDialog = screen.getByRole('dialog', { name: /Mission Test Passed!/i });
    fireEvent.click(within(masteryDialog).getByRole('button', { name: /Mark as Mastered/i }));

    // 4. Practice (/practice): solve gate-ec-2024 (Q1 right, Q2 wrong, Q3 NAT via Calc, Q4 MSQ, Q7/Q10 unverified)
    navigateViaShell(/^Practice$/i);
    fireEvent.click(screen.getByRole('button', { name: /^B(?:\s|$|\d)/i })); // Q1 right

    fireEvent.click(screen.getByRole('button', { name: 'Go to Question 2' }));
    fireEvent.click(screen.getByRole('button', { name: /^B(?:\s|$|\d)/i })); // Q2 wrong

    fireEvent.click(screen.getByRole('button', { name: 'Go to Question 3' }));
    fireEvent.click(screen.getByRole('button', { name: /^Calculator$/i }));
    const calcDialog = screen.getByRole('dialog', { name: /GATE Scientific Calculator/i });
    fireEvent.click(within(calcDialog).getByRole('button', { name: '2' }));
    fireEvent.click(within(calcDialog).getByRole('button', { name: '5' }));
    fireEvent.click(within(calcDialog).getByRole('button', { name: '0' }));
    fireEvent.click(within(calcDialog).getByRole('button', { name: '×' }));
    fireEvent.click(within(calcDialog).getByRole('button', { name: '2' }));
    fireEvent.click(within(calcDialog).getByRole('button', { name: '=' }));
    expect(within(calcDialog).getAllByText('500').length).toBeGreaterThanOrEqual(2);
    fireEvent.keyDown(window, { key: 'Escape' });

    fireEvent.change(screen.getByLabelText(/Enter numerical value:/i), { target: { value: '500' } });

    fireEvent.click(screen.getByRole('button', { name: 'Go to Question 4' }));
    fireEvent.click(screen.getByRole('button', { name: /^A(?:\s|$|\d)/i }));
    fireEvent.click(screen.getByRole('button', { name: /^B(?:\s|$|\d)/i }));
    fireEvent.click(screen.getByRole('button', { name: /^C(?:\s|$|\d)/i }));

    fireEvent.click(screen.getByRole('button', { name: 'Go to Question 7' }));
    fireEvent.change(screen.getByLabelText(/Enter numerical value:/i), { target: { value: '0.06' } });

    fireEvent.click(screen.getByRole('button', { name: 'Go to Question 10' }));
    fireEvent.click(screen.getByRole('button', { name: /^A(?:\s|$|\d)/i }));

    fireEvent.click(screen.getByRole('button', { name: /Submit and Score/i }));
    expect(screen.getByText('4 of 10 questions scored')).toBeInTheDocument();
    expect(screen.getByText(/4\.67/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Retry Mistakes \(1\)/i })).toBeInTheDocument();

    // 5. Tracker (/tracker): verify mastery, log MT-11, add blunder
    navigateViaShell(/^Tracker$/i);
    openSyllabusGridTab();
    const masteredSelect = screen.getByLabelText(
      new RegExp(`Topic status for ${missionHeading.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i'),
    ) as HTMLSelectElement;
    expect(masteredSelect.value).toBe('mastered');

    openMockTestLogTab();
    fireEvent.click(screen.getByRole('button', { name: /\+ Log Mock Test/i }));
    const mockDialog = screen.getByRole('dialog', { name: /Log New Mock Test/i });
    fireEvent.change(within(mockDialog).getByLabelText(/Test Label/i), {
      target: { value: 'MT-11' },
    });
    fireEvent.change(within(mockDialog).getByLabelText(/Score Obtained/i), {
      target: { value: '82' },
    });
    fireEvent.click(within(mockDialog).getByRole('button', { name: /Save Entry/i }));
    expect(screen.getByText('MT-11')).toBeInTheDocument();

    openBlunderBookSection();
    fireEvent.click(screen.getByRole('button', { name: /Add Blunder/i }));
    const blunderDialog = screen.getByRole('dialog');
    setInputValue(findInputInScope(blunderDialog, /concept|question reference/i, /nyquist/i), 'S1 Sign Error');
    setInputValue(
      findInputInScope(blunderDialog, /what went wrong|prevention/i, /mistake/i),
      'Double check eigenvalue trace',
    );
    fireEvent.click(within(blunderDialog).getByRole('button', { name: /Save Blunder/i }));
    expect(screen.getByText('S1 Sign Error')).toBeInTheDocument();

    // 6. Skills (/skills): verify events & skill stream populated
    navigateViaShell(/^Skills$/i);
    expect(screen.getAllByText(/QUESTION ANSWERED/i).length).toBeGreaterThanOrEqual(4);
    expect(screen.getByText(/RUN FINISHED/i)).toBeInTheDocument();
    expect(screen.getByText(/^Study day$/i)).toBeInTheDocument();

    // 7. Settings (/settings): export backup and verify cold-start persistence
    navigateViaShell(/^Settings$/i);
    fireEvent.click(screen.getByRole('button', { name: /Export All Data \(JSON\)/i }));
    expect(screen.getByText('Last backup: Today')).toBeInTheDocument();

    unmount();
    const { storageAdapter: reloadedStorage } = await coldStartReloadApp('/tracker');
    expect(reloadedStorage.getTarget('gate-ece')?.paperDay).toBe('2027-02-14');
    expect(reloadedStorage.getMocks().some((m) => m.label === 'MT-11')).toBe(true);
    expect(reloadedStorage.getBlunders().some((b) => b.title === 'S1 Sign Error')).toBe(true);
    expect(reloadedStorage.getAttempts()).toHaveLength(1);
  });

  it('[S5] Multi-device transfer, sign-out isolation, invalid import rejection, and factory reset', async () => {
    mockCreateObjectURL();
    mountApp('/settings');

    // Customize theme and create tracker state
    fireEvent.click(screen.getByRole('button', { name: /Dark \(Forest Warm Dark\)/i }));
    navigateViaShell(/^Tracker$/i);
    openSprintSection();
    const initialDay1Note = storageAdapter.getSprintTopics().find((t) => t.day === 1)?.note ?? '';
    act(() => {
      storageAdapter.updateSprintTopic(1, {
        done: 5,
        note: 'S5 KVL loop sign blunder',
      });
    });

    navigateViaShell(/^Settings$/i);
    fireEvent.click(screen.getByRole('button', { name: /Export All Data \(JSON\)/i }));
    const backupJson = JSON.stringify(storageAdapter.exportUserData());

    // Sign Out / Clear Cache -> verify 11+4 keys wiped, polaris.theme.v1 preserved
    fireEvent.click(screen.getByRole('button', { name: /Sign Out \/ Clear Cache/i }));
    const signOutDialog = screen.getByRole('dialog', { name: /Confirm Sign Out/i });
    fireEvent.click(within(signOutDialog).getByRole('button', { name: /^Sign Out$/i }));

    for (const key of [...USER_CACHE_KEYS, ...TRACKER_CACHE_KEYS]) {
      expect(window.localStorage.getItem(key)).toBeNull();
    }
    expect(window.localStorage.getItem('polaris.theme.v1')).toBe('dark');

    // Invalid imports: >5MB, schemaVersion: 99, malformed JSON
    const fileInput = screen.getByLabelText(/Import Backup File/i) as HTMLInputElement;

    fireEvent.change(fileInput, {
      target: { files: [createJsonBackupFile(5 * 1024 * 1024 + 256, 'too-big.json')] },
    });
    expect(screen.getByText(/5MB/i)).toBeInTheDocument();

    fireEvent.change(fileInput, {
      target: { files: [createJsonBackupFile(JSON.stringify({ schemaVersion: 99 }), 'v99.json')] },
    });
    expect(await screen.findByText(/Unsupported or invalid backup schema version/i)).toBeInTheDocument();

    fireEvent.change(fileInput, {
      target: { files: [createJsonBackupFile('{malformed', 'bad.json')] },
    });
    expect(await screen.findByText(/Malformed JSON/i)).toBeInTheDocument();

    // State remains clean (factory seed) after invalid attempts
    expect(storageAdapter.getSprintTopics().find((t) => t.day === 1)?.note).toBe(initialDay1Note);

    // Import valid backup
    fireEvent.change(fileInput, {
      target: { files: [createJsonBackupFile(backupJson, 'valid.json')] },
    });
    const importDialog = await screen.findByRole('dialog', { name: /Confirm Data Import/i });
    fireEvent.click(within(importDialog).getByRole('button', { name: /Confirm and Apply Import/i }));

    expect(storageAdapter.getSprintTopics().find((t) => t.day === 1)?.note).toBe(
      'S5 KVL loop sign blunder',
    );

    // Factory Reset: Delete and Reset All Data
    fireEvent.click(screen.getByRole('button', { name: /Delete and Reset All Data/i }));
    const deleteDialog = screen.getByRole('dialog', { name: /Confirm Data Deletion/i });
    fireEvent.click(within(deleteDialog).getByRole('button', { name: /Permanently Delete Everything/i }));

    expect(screen.getByText(/All personal data deleted/i)).toBeInTheDocument();
    expect(storageAdapter.getSprintTopics().find((t) => t.day === 1)?.note).toBe(initialDay1Note);
    expect(window.localStorage.getItem('polaris_user_data_v1')).toBeNull();
  });

  it('[S6] Overdue focus recovery on reload and >24h stale mission auto-abandon safeguard', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-01T10:00:00.000Z'));

    const { unmount } = mountApp('/focus');

    // Start a 25-minute free task
    fireEvent.change(screen.getByLabelText(/Task Description/i), {
      target: { value: 'Solve 10 PYQs on Thevenin theorem' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Start Focus Session \(25 min\)/i }));
    expect(screen.getByTestId('focus-countdown-ring')).toBeInTheDocument();

    // Simulate reload after 5 seconds -> Resumed active timer notice
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    unmount();

    const {
      renderResult: { unmount: unmountReloaded },
      storageAdapter: reloadedStorage,
    } = await coldStartReloadApp('/focus');
    expect(screen.getByText(/Resumed active timer/i)).toBeInTheDocument();

    // Advance past 25m deadline -> Deadline Passed, Over by, quote, finish enabled
    act(() => {
      vi.advanceTimersByTime(30 * 60_000);
    });
    expect(screen.getByText('Deadline Passed')).toBeInTheDocument();
    expect(screen.getByText(/^Over by \d+/i)).toBeInTheDocument();

    const finishBtn = screen.getByRole('button', { name: /Finish and Score Session/i });
    expect(finishBtn).toBeEnabled();
    fireEvent.click(finishBtn);

    expect(reloadedStorage.getEvents().some((e) => e.kind === 'study_day')).toBe(true);
    unmountReloaded();

    // Start a second mission run and advance >24h past deadline -> automatic stale abandon
    setMatchMediaState({ reducedMotion: true });
    const {
      renderResult: { unmount: unmountMission },
    } = await coldStartReloadApp('/missions?topicId=networks-kcl-kvl-theorems');
    fireEvent.click(screen.getByRole('button', { name: /Accept Mission and Start Timer/i }));
    act(() => {
      vi.advanceTimersByTime(0);
    });
    expect(screen.getByTestId('focus-countdown-ring')).toBeInTheDocument();
    unmountMission();

    act(() => {
      vi.advanceTimersByTime(26 * 60 * 60 * 1000);
    });

    const { storageAdapter: finalStorage } = await coldStartReloadApp('/focus');
    expect(finalStorage.getActiveRun(new Date())).toBeNull();
    expect(
      finalStorage
        .getEvents()
        .some((e) => e.kind === 'run_abandoned' && e.payload['reason'] === 'expired_24h'),
    ).toBe(true);
    expect(screen.getByRole('heading', { name: /Start a Free Study Task/i })).toBeInTheDocument();
  });
});
