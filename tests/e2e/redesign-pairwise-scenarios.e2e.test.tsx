import { act, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TRACKER_CACHE_KEYS, USER_CACHE_KEYS } from '@/data/firestore/local-cache';
import { storageAdapter } from '@/data/storage/storage-adapter';
import {
  coldStartReloadApp,
  createJsonBackupFile,
  mockClipboard,
  mockCreateObjectURL,
  mountApp,
  navigateViaShell,
  resetE2EState,
  setMatchMediaState,
} from './helpers/e2e-harness';
import {
  openBlunderBookSection,
  openMockTestLogTab,
  openSprintSection,
  openSyllabusGridTab,
} from './helpers/tracker-ui-helpers';

describe('Redesign Pairwise & Real-World Scenarios E2E (Tier 3 & Tier 4)', { timeout: 60000 }, () => {
  beforeEach(() => {
    resetE2EState();
  });

  afterEach(() => {
    resetE2EState();
  });

  // =========================================================================
  // Tier 3 — Cross-Feature Pairwise Combinations (P1, P2, P5, P6, P7, P8)
  // =========================================================================

  it('[P1] Theme Switch (editorial-ivory -> carbon-obsidian) + KaTeX Matrix + Active Recall Blur-to-Reveal', () => {
    mountApp('/settings');

    // Switch to editorial-ivory
    fireEvent.click(screen.getByRole('button', { name: /Editorial Ivory & Burgundy/i }));
    expect(document.documentElement.getAttribute('data-theme')).toBe('editorial-ivory');
    expect(document.documentElement.getAttribute('data-theme-category')).toBe('study');

    // Navigate to Practice Q2 (matrix KaTeX) and reveal Active Recall step
    navigateViaShell(/^Practice$/i);
    fireEvent.click(screen.getByRole('button', { name: 'Go to Question 2' }));
    expect(document.querySelectorAll('.katex').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: /Show Solution and Working/i }));
    const revealAllBtn = screen.getByRole('button', { name: /^Reveal All$/i });
    fireEvent.click(revealAllBtn);
    expect(document.querySelectorAll('.katex').length).toBeGreaterThan(1);

    // Switch to carbon-obsidian via Shell quick switcher without leaving /practice
    const nav = screen.getByRole('navigation', { name: /Main Navigation/i });
    const quickTrigger = within(nav).getByRole('button', {
      name: /theme|style|appearance|quick switch/i,
    });
    fireEvent.click(quickTrigger);
    fireEvent.click(screen.getByRole('button', { name: /Carbon Obsidian/i }));

    expect(document.documentElement.getAttribute('data-theme')).toBe('carbon-obsidian');
    expect(document.documentElement.getAttribute('data-theme-category')).toBe('dark');
    expect(document.querySelectorAll('.katex').length).toBeGreaterThan(1);
    expect(screen.getByText('Question 2')).toBeInTheDocument();
  });

  it('[P2] [[Wikilink]] navigation from BlunderBookPanel -> /missions?topicId -> Accept Mission -> /focus SVG ring', () => {
    vi.useFakeTimers();
    setMatchMediaState({ reducedMotion: true });

    storageAdapter.addBlunder({
      subject: 'Networks',
      errorType: 'Conceptual',
      title: 'Dependent Source Rth Blunder',
      note: 'Review [[networks-kcl-kvl-theorems]] before re-attempting.',
    });

    mountApp('/tracker');
    openBlunderBookSection();

    fireEvent.click(screen.getByRole('button', { name: 'Dependent Source Rth Blunder' }));
    const wikilinkBtn = screen.getByRole('button', {
      name: 'KCL, KVL, Thevenin & Norton Theorems',
    });
    fireEvent.click(wikilinkBtn);

    expect(window.location.pathname).toBe('/missions');
    expect(window.location.search).toContain('topicId=networks-kcl-kvl-theorems');
    expect(screen.getByRole('heading', { name: /KCL, KVL, Thevenin & Norton Theorems/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Accept Mission and Start Timer/i }));
    act(() => {
      vi.advanceTimersByTime(0);
    });

    expect(window.location.pathname).toBe('/focus');
    expect(screen.getByTestId('focus-countdown-ring')).toBeInTheDocument();
  });

  it('[P5] Editorial Hairline layout + Shell mobile navigation sheet focus trap + prefers-reduced-motion: reduce', () => {
    setMatchMediaState({ reducedMotion: true });
    mountApp('/settings');

    fireEvent.click(screen.getByRole('button', { name: /Editorial Hairline/i }));
    expect(document.documentElement.getAttribute('data-layout')).toBe('hairline');

    const mobileTrigger = screen.getByRole('button', { name: /Toggle Navigation Menu/i });
    fireEvent.click(mobileTrigger);

    const sheet = screen.getByRole('dialog', { name: /Mobile Navigation/i });
    expect(sheet).toHaveAttribute('aria-modal', 'true');
    expect(document.body.style.overflow).toBe('hidden');

    const focusable = Array.from(
      sheet.querySelectorAll<HTMLElement>('button:not([disabled]), a[href]'),
    );
    expect(focusable.length).toBeGreaterThanOrEqual(2);
    focusable[focusable.length - 1]!.focus();
    fireEvent.keyDown(sheet, { key: 'Tab', shiftKey: false });
    expect(document.activeElement).toBe(focusable[0]);

    fireEvent.click(within(sheet).getByRole('link', { name: /^Practice$/i }));
    expect(screen.queryByRole('dialog', { name: /Mobile Navigation/i })).toBeNull();
    expect(document.body.style.overflow).toBe('');
    expect(document.documentElement.getAttribute('data-layout')).toBe('hairline');
    expect(screen.getByRole('heading', { name: /^PYQ Practice$/i })).toBeInTheDocument();
  });

  it('[P6-StyleAtlas] Fountain-Pen theme persists across Sign Out (11+4 key wipe) and Backup Export/Import restores data append-only', async () => {
    const { capturedBlobs } = mockCreateObjectURL();
    mountApp('/settings');

    fireEvent.click(screen.getByRole('button', { name: /Fountain-Pen Notebook/i }));
    expect(window.localStorage.getItem('polaris.theme.v1')).toBe('fountain-pen');
    expect(document.documentElement.getAttribute('data-theme')).toBe('fountain-pen');
    expect(document.documentElement.getAttribute('data-theme-category')).toBe('study');

    storageAdapter.updateProgress('networks-kcl-kvl-theorems', {
      status: 'mastered',
      lecturesDone: 8,
      notes: 'SOI summary with [[networks-two-port-mpt]]',
    });
    storageAdapter.appendEvent({
      id: 'ev-p6-atlas-1',
      kind: 'study_day',
      at: '2026-11-29T09:00:00.000Z',
      payload: {},
    });

    fireEvent.click(screen.getByRole('button', { name: /Export All Data \(JSON\)/i }));
    expect(capturedBlobs).toHaveLength(1);
    const exportedJson = JSON.stringify(storageAdapter.exportUserData());

    // Sign Out wipes 11+4 keys while preserving fountain-pen theme
    fireEvent.click(screen.getByRole('button', { name: /Sign Out \/ Clear Cache/i }));
    const signOutDialog = screen.getByRole('dialog', { name: /Confirm Sign Out/i });
    fireEvent.click(within(signOutDialog).getByRole('button', { name: /^Sign Out$/i }));

    for (const key of [...USER_CACHE_KEYS, ...TRACKER_CACHE_KEYS]) {
      expect(window.localStorage.getItem(key)).toBeNull();
    }
    expect(window.localStorage.getItem('polaris.theme.v1')).toBe('fountain-pen');
    expect(document.documentElement.getAttribute('data-theme')).toBe('fountain-pen');

    // Import exported backup -> user data + append-only event restored
    const fileInput = screen.getByLabelText(/Import Backup File/i) as HTMLInputElement;
    fireEvent.change(fileInput, {
      target: { files: [createJsonBackupFile(exportedJson, 'p6-atlas.json')] },
    });
    const importDialog = await screen.findByRole('dialog', { name: /Confirm Data Import/i });
    fireEvent.click(within(importDialog).getByRole('button', { name: /Confirm and Apply Import/i }));

    expect(storageAdapter.getProgress('networks-kcl-kvl-theorems')?.status).toBe('mastered');
    expect(storageAdapter.getEvents().some((e) => e.id === 'ev-p6-atlas-1')).toBe(true);
    expect(window.localStorage.getItem('polaris.theme.v1')).toBe('fountain-pen');
  });

  it('[P7] Mistake Queue + Mistake/Trap Callout + Root-Cause Chip + Retry Resolution -> Resilience Skill Points', () => {
    mountApp('/practice');

    // Answer Q1 incorrectly (A instead of B) and submit
    fireEvent.click(screen.getByRole('button', { name: /^A(?:\s|$|\d)/i }));
    fireEvent.click(screen.getByRole('button', { name: /Submit and Score/i }));

    expect(screen.getByTestId('mistake-root-cause-panel')).toBeInTheDocument();
    const chip = screen.getByTestId('root-cause-conceptual_gap');
    fireEvent.click(chip);
    expect(chip).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(screen.getByRole('button', { name: /Show Solution and Working/i }));
    expect(screen.getByText(/Mistake \/ Trap Warning/i)).toBeInTheDocument();

    // Switch to Mistakes tab, retry Q1 with B -> resolves from queue and logs mistake_retried
    fireEvent.click(screen.getByRole('tab', { name: /Mistakes/i }));
    expect(screen.getByText(/Question 1/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^B(?:\s|$|\d)/i }));
    fireEvent.click(screen.getByRole('button', { name: /Submit and Score/i }));

    expect(storageAdapter.getMissedQuestionIds()).not.toContain('gate-ec-2024-q1');
    expect(
      storageAdapter
        .getEvents()
        .some((e) => e.kind === 'mistake_retried' && e.payload['correct'] === true),
    ).toBe(true);
  });

  it('[P8] Inline validation + Dialog focus trap + Escape focus return in TrackerView Mock modal', () => {
    mountApp('/tracker');
    openMockTestLogTab();

    const triggerBtn = screen.getByRole('button', { name: /\+ Log Mock Test/i });
    triggerBtn.focus();
    fireEvent.click(triggerBtn);

    const dialog = screen.getByRole('dialog', { name: /Log New Mock Test/i });
    expect(dialog).toHaveAttribute('aria-modal', 'true');

    // Submit empty label -> inline validation + role="alert"
    const labelInput = within(dialog).getByLabelText(/Test Label/i);
    fireEvent.change(labelInput, { target: { value: '' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /Save Entry/i }));

    expect(labelInput).toHaveAttribute('aria-invalid', 'true');
    expect(within(dialog).getByRole('alert')).toBeInTheDocument();

    // Focus stays trapped inside dialog
    const focusable = Array.from(
      dialog.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ),
    );
    const last = focusable[focusable.length - 1]!;
    last.focus();
    fireEvent.keyDown(dialog, { key: 'Tab', shiftKey: false });
    expect(document.activeElement).toBe(focusable[0]);

    // Escape closes and returns focus to triggerBtn
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: /Log New Mock Test/i })).toBeNull();
    expect(document.activeElement).toBe(triggerBtn);
  });

  // =========================================================================
  // Tier 4 — Real-World Application Scenarios (S2, S3, S4, S5-StyleAtlas)
  // =========================================================================

  it('[S2] Style Atlas Study-Theme + 0-Card Hairline + Smart-Notes Active Recall + [[Wikilink]] Deep Study Loop', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
    setMatchMediaState({ reducedMotion: true });
    mockClipboard();

    const { unmount } = mountApp('/settings');

    // 1. Filter by Study, select Fountain-Pen Notebook, enable Editorial Hairline, copy swatch
    const filterGroup = screen.getByRole('group', { name: /theme category/i });
    fireEvent.click(within(filterGroup).getByRole('button', { name: /^Study$/i }));
    fireEvent.click(screen.getByRole('button', { name: /Fountain-Pen Notebook/i }));
    fireEvent.click(screen.getByRole('button', { name: /Editorial Hairline/i }));

    expect(document.documentElement.getAttribute('data-theme')).toBe('fountain-pen');
    expect(document.documentElement.getAttribute('data-layout')).toBe('hairline');

    fireEvent.click(screen.getByRole('button', { name: /#6e3b1e/i }));
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.getByText(/Copied #6e3b1e/i)).toBeInTheDocument();

    // 2. Practice Mode: open Q1, use ActiveRecall Reveal All / Hide All, fill Feynman Gap-Check, jump to Mission
    navigateViaShell(/^Practice$/i);
    fireEvent.click(screen.getByRole('button', { name: /Show Solution and Working/i }));

    fireEvent.click(screen.getByRole('button', { name: /^Reveal All$/i }));
    expect(screen.getByRole('button', { name: /^Hide All$/i })).toBeInTheDocument();

    const feynmanInput = screen.getByLabelText(/Feynman Gap-Check/i);
    fireEvent.change(feynmanInput, {
      target: { value: 'Thevenin resistance equals open-circuit voltage over short-circuit current.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Feynman|Check Understanding/i }));

    fireEvent.click(screen.getByRole('button', { name: /Start mission for this topic/i }));
    expect(window.location.pathname).toBe('/missions');
    expect(window.location.search).toContain('topicId=networks-kcl-kvl-theorems');

    // 3. Mission -> Focus -> Mastery
    expect(screen.getByText(/Permanent \/ Atomic/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Accept Mission and Start Timer/i }));
    act(() => {
      vi.advanceTimersByTime(0);
    });
    for (const cb of screen.getAllByRole('checkbox')) {
      fireEvent.click(cb);
    }
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    fireEvent.click(screen.getByRole('button', { name: /Finish and Score Session/i }));
    const masteryDialog = screen.getByRole('dialog', { name: /Mission Test Passed!/i });
    fireEvent.click(within(masteryDialog).getByRole('button', { name: /Mark as Mastered/i }));

    // 4. Cold-start reload verifies theme, layout, and mastery persistence
    unmount();
    const { storageAdapter: reloadedStorage, renderResult } = await coldStartReloadApp('/settings');
    expect(document.documentElement.getAttribute('data-theme')).toBe('fountain-pen');
    expect(document.documentElement.getAttribute('data-layout')).toBe('hairline');
    expect(reloadedStorage.getProgress('networks-kcl-kvl-theorems')?.status).toBe('mastered');
    renderResult.unmount();
  });

  it('[S3] Exam Mode Timed Simulation -> Post-Submit Unlock -> Remediation & Resilience Recovery', async () => {
    const { execCommand } = mockClipboard({ rejectWriteText: true });
    mountApp('/practice');

    // Switch to Exam Mode -> verify Active Recall & AI Prompt strictly locked
    fireEvent.click(screen.getByRole('button', { name: /^Exam Mode$/i }));
    expect(screen.queryByRole('button', { name: /Show Solution and Working/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Reveal All$/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Copy AI Prompt/i })).toBeNull();

    // Q1 wrong (A), Q2 right (A), Q3 NAT (500), Q4 MSQ (A,B,C), Q5 Mark for review
    fireEvent.click(screen.getByRole('button', { name: /^A(?:\s|$|\d)/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Go to Question 2' }));
    fireEvent.click(screen.getByRole('button', { name: /^A(?:\s|$|\d)/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Go to Question 3' }));
    fireEvent.change(screen.getByLabelText(/Enter numerical value:/i), { target: { value: '500' } });
    fireEvent.click(screen.getByRole('button', { name: 'Go to Question 4' }));
    fireEvent.click(screen.getByRole('button', { name: /^A(?:\s|$|\d)/i }));
    fireEvent.click(screen.getByRole('button', { name: /^B(?:\s|$|\d)/i }));
    fireEvent.click(screen.getByRole('button', { name: /^C(?:\s|$|\d)/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Go to Question 5' }));
    fireEvent.keyDown(window, { key: 'm' });

    fireEvent.click(screen.getByRole('button', { name: /Submit and Score/i }));
    expect(screen.getByText(/4\.67/)).toBeInTheDocument();

    // Post-submit unlock on Q1: ActiveRecall + Mistake/Trap + root-cause chip + AI prompt fallback
    fireEvent.click(screen.getByRole('button', { name: 'Go to Question 1' }));
    fireEvent.click(screen.getByRole('button', { name: /Show Solution and Working/i }));
    expect(screen.getByText(/Mistake \/ Trap Warning/i)).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('root-cause-misread_trap'));
    expect(screen.getByTestId('root-cause-misread_trap')).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(screen.getByRole('button', { name: /Copy AI Prompt/i }));
    await act(async () => {
      await Promise.resolve();
    });
    expect(execCommand).toHaveBeenCalledWith('copy');
    expect(screen.getByRole('button', { name: /Copied prompt!/i })).toBeInTheDocument();

    // Retry Q1 in Mistakes tab with B -> logs mistake_retried and shows in SkillsView
    fireEvent.click(screen.getByRole('tab', { name: /Mistakes/i }));
    fireEvent.click(screen.getByRole('button', { name: /^B(?:\s|$|\d)/i }));
    fireEvent.click(screen.getByRole('button', { name: /Submit and Score/i }));

    navigateViaShell(/^Skills$/i);
    expect(screen.getByText(/Mistake retried|MISTAKE RETRIED/i)).toBeInTheDocument();
  });

  it('[S4] Keyboard-Only Accessibility & prefers-reduced-motion Study Session', () => {
    vi.useFakeTimers();
    setMatchMediaState({ reducedMotion: true });
    mountApp('/');

    // Mobile sheet open -> Tab trap -> Escape focus return
    const mobileTrigger = screen.getByRole('button', { name: /Toggle Navigation Menu/i });
    mobileTrigger.focus();
    fireEvent.click(mobileTrigger);
    const sheet = screen.getByRole('dialog', { name: /Mobile Navigation/i });
    expect(sheet).toHaveAttribute('aria-modal', 'true');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(document.activeElement).toBe(mobileTrigger);

    // Missions instant draw & accept in 0ms
    navigateViaShell(/^Missions$/i);
    fireEvent.click(screen.getByRole('button', { name: /Draw a Topic/i }));
    act(() => {
      vi.advanceTimersByTime(0);
    });
    expect(document.querySelector('.mission-card--settling')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Accept Mission and Start Timer/i }));
    act(() => {
      vi.advanceTimersByTime(0);
    });
    expect(screen.getByTestId('focus-countdown-ring')).toBeInTheDocument();

    // Practice keyboard-only CBT flow + Calculator Escape focus return
    navigateViaShell(/^Practice$/i);
    fireEvent.keyDown(window, { key: '2' }); // Q1 -> B
    fireEvent.keyDown(window, { key: 'm' }); // Mark
    fireEvent.keyDown(window, { key: 'n' }); // Q2
    fireEvent.keyDown(window, { key: '1' }); // Q2 -> A
    fireEvent.keyDown(window, { key: 'p' }); // Back to Q1
    expect(screen.getByText('Question 1')).toBeInTheDocument();

    const calcBtn = screen.getByRole('button', { name: /^Calculator$/i });
    calcBtn.focus();
    fireEvent.click(calcBtn);
    expect(screen.getByRole('dialog', { name: /GATE Scientific Calculator/i })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(document.activeElement).toBe(calcBtn);
  });

  it('[S5-StyleAtlas] Multi-Device Transfer, Legacy Backup Migration, Sign-Out Isolation (vintage-engineering kept) & Factory Reset', async () => {
    mockCreateObjectURL();
    mountApp('/settings');

    // Select vintage-engineering theme, edit Tracker Syllabus Grid Smart-Note + Sprint note
    fireEvent.click(screen.getByRole('button', { name: /Vintage Engineering Atlas/i }));
    expect(window.localStorage.getItem('polaris.theme.v1')).toBe('vintage-engineering');

    navigateViaShell(/^Tracker$/i);
    openSyllabusGridTab();
    const editNoteBtns = screen.getAllByRole('button', { name: /Edit Note/i });
    fireEvent.click(editNoteBtns[0]!);
    const noteDialog = screen.getByRole('dialog');
    fireEvent.change(within(noteDialog).getByLabelText(/Core Claim in Own Words/i), {
      target: { value: 'S5 Atlas atomic claim' },
    });
    fireEvent.click(within(noteDialog).getByRole('button', { name: /Save Note/i }));

    openSprintSection();
    const initialDay1Note = storageAdapter.getSprintTopics().find((t) => t.day === 1)?.note ?? '';
    act(() => {
      storageAdapter.updateSprintTopic(1, { done: 4, note: 'S5 Vintage Sprint Note' });
    });

    navigateViaShell(/^Settings$/i);
    fireEvent.click(screen.getByRole('button', { name: /Export All Data \(JSON\)/i }));
    const atlasBackupJson = JSON.stringify(storageAdapter.exportUserData());

    // Sign Out wipes 11+4 keys while preserving vintage-engineering theme
    fireEvent.click(screen.getByRole('button', { name: /Sign Out \/ Clear Cache/i }));
    const signOutDialog = screen.getByRole('dialog', { name: /Confirm Sign Out/i });
    fireEvent.click(within(signOutDialog).getByRole('button', { name: /^Sign Out$/i }));

    for (const key of [...USER_CACHE_KEYS, ...TRACKER_CACHE_KEYS]) {
      expect(window.localStorage.getItem(key)).toBeNull();
    }
    expect(window.localStorage.getItem('polaris.theme.v1')).toBe('vintage-engineering');
    expect(document.documentElement.getAttribute('data-theme')).toBe('vintage-engineering');

    // Invalid imports rejected
    const fileInput = screen.getByLabelText(/Import Backup File/i) as HTMLInputElement;
    fireEvent.change(fileInput, {
      target: { files: [createJsonBackupFile(5 * 1024 * 1024 + 100, 'big.json')] },
    });
    expect(screen.getByText(/5MB/i)).toBeInTheDocument();

    fireEvent.change(fileInput, {
      target: { files: [createJsonBackupFile(JSON.stringify({ schemaVersion: 99 }), 'v99.json')] },
    });
    expect(await screen.findByText(/Unsupported or invalid backup schema version/i)).toBeInTheDocument();

    fireEvent.change(fileInput, {
      target: { files: [createJsonBackupFile('{corrupt', 'bad.json')] },
    });
    expect(await screen.findByText(/Malformed JSON/i)).toBeInTheDocument();

    // Import exported Atlas backup -> restores Smart-Note & Sprint note
    fireEvent.change(fileInput, {
      target: { files: [createJsonBackupFile(atlasBackupJson, 'atlas-backup.json')] },
    });
    const importDialog = await screen.findByRole('dialog', { name: /Confirm Data Import/i });
    fireEvent.click(within(importDialog).getByRole('button', { name: /Confirm and Apply Import/i }));
    expect(storageAdapter.getSprintTopics().find((t) => t.day === 1)?.note).toBe(
      'S5 Vintage Sprint Note',
    );

    // Factory Reset wipes everything back to initial state
    fireEvent.click(screen.getByRole('button', { name: /Delete and Reset All Data/i }));
    const deleteDialog = screen.getByRole('dialog', { name: /Confirm Data Deletion/i });
    fireEvent.click(within(deleteDialog).getByRole('button', { name: /Permanently Delete Everything/i }));
    expect(screen.getByText(/All personal data deleted/i)).toBeInTheDocument();
    expect(storageAdapter.getSprintTopics().find((t) => t.day === 1)?.note).toBe(initialDay1Note);
  });
});
