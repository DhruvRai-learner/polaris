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
  setInputValue,
  setMatchMediaState,
} from './helpers/e2e-harness';
import {
  findInputInScope,
  openBlunderBookSection,
  openSyllabusGridTab,
} from './helpers/tracker-ui-helpers';

describe('Core Routes & Invariants E2E — Tiers 1 & 2 Baseline', { timeout: 60000 }, () => {
  beforeEach(() => {
    resetE2EState();
  });

  afterEach(() => {
    resetE2EState();
  });

  // =========================================================================
  // FA-1 Baseline: Theme Engine, Persistence, Offline CSP, Logout Isolation
  // =========================================================================

  it('[FA1-T1.1] Default system theme resolves against prefers-color-scheme and reacts to media-query changes', () => {
    const mm = setMatchMediaState({ dark: false });
    mountApp('/');

    expect(document.documentElement.getAttribute('data-theme')).not.toBe('dark');

    mm.triggerChange({ dark: true });
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');

    mm.triggerChange({ dark: false });
    expect(document.documentElement.getAttribute('data-theme')).not.toBe('dark');
  });

  it('[FA1-T1.2] Selecting Light, Dark, and System Default in SettingsView persists across coldStartReloadApp', async () => {
    const { unmount } = mountApp('/settings');

    const lightBtn = screen.getByRole('button', { name: /Light \(Warm Cream Paper\)/i });
    const darkBtn = screen.getByRole('button', { name: /Dark \(Forest Warm Dark\)/i });
    const systemBtn = screen.getByRole('button', { name: /System Default/i });

    expect(systemBtn).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(darkBtn);
    expect(darkBtn).toHaveAttribute('aria-pressed', 'true');
    expect(lightBtn).toHaveAttribute('aria-pressed', 'false');
    expect(window.localStorage.getItem('polaris.theme.v1')).toBe('dark');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');

    const savedJson = JSON.parse(window.localStorage.getItem('polaris_user_data_v1') || '{}');
    expect(savedJson.profile?.theme).toBe('dark');

    unmount();
    const { storageAdapter: reloadedStorage } = await coldStartReloadApp('/settings');
    expect(reloadedStorage.getProfile().theme).toBe('dark');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(screen.getByRole('button', { name: /Dark \(Forest Warm Dark\)/i })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    fireEvent.click(screen.getByRole('button', { name: /Light \(Warm Cream Paper\)/i }));
    expect(window.localStorage.getItem('polaris.theme.v1')).toBe('light');
    expect(document.documentElement.getAttribute('data-theme')).not.toBe('dark');

    fireEvent.click(screen.getByRole('button', { name: /System Default/i }));
    expect(window.localStorage.getItem('polaris.theme.v1')).toBe('system');
  });

  it('[FA1-T2.4] Offline CSP & asset invariant: zero external http links/scripts and zero UI emojis across routes', () => {
    mountApp('/practice');

    const externalLinks = Array.from(document.querySelectorAll('link[href]')).filter((el) =>
      /^https?:\/\//i.test(el.getAttribute('href') || ''),
    );
    const externalScripts = Array.from(document.querySelectorAll('script[src]')).filter((el) =>
      /^https?:\/\//i.test(el.getAttribute('src') || ''),
    );
    expect(externalLinks).toHaveLength(0);
    expect(externalScripts).toHaveLength(0);

    // Offline KaTeX renders in PracticeView
    expect(document.querySelectorAll('.katex').length).toBeGreaterThan(0);

    // Zero UI emojis across routes
    const emojiPattern = /[\u{1F300}-\u{1FAFF}]/u;
    const routes = [/Today/i, /Missions/i, /Focus/i, /Tracker/i, /Skills/i, /Settings/i];
    for (const routeName of routes) {
      navigateViaShell(routeName);
      expect(emojiPattern.test(document.body.textContent || '')).toBe(false);
    }
  });

  it('[FA1-T2.5] Sign Out / Clear Cache purges all 11 user + 4 tracker cache keys while preserving polaris.theme.v1', () => {
    mountApp('/settings');

    fireEvent.click(screen.getByRole('button', { name: /Dark \(Forest Warm Dark\)/i }));
    expect(window.localStorage.getItem('polaris.theme.v1')).toBe('dark');

    // Seed user & tracker mutations
    storageAdapter.addMock({
      label: 'MT-TEMP',
      date: '2026-12-01',
      score: 65,
      maxScore: 100,
      minutes: 180,
      sillyMistakes: 1,
      conceptMistakes: 2,
      action: 'Review networks',
    });
    storageAdapter.updateSprintTopic(1, { done: 4 });
    window.localStorage.setItem('polaris.lastExportedAt.v1', '2026-12-01T00:00:00.000Z');
    window.localStorage.setItem('polaris.activeRun.v1', 'run-1');
    window.localStorage.setItem('polaris.profile.v1', '{}');
    window.localStorage.setItem('polaris.studyPlan.v1', '{}');

    fireEvent.click(screen.getByRole('button', { name: /Sign Out \/ Clear Cache/i }));
    const dialog = screen.getByRole('dialog', { name: /Confirm Sign Out/i });
    fireEvent.click(within(dialog).getByRole('button', { name: /^Sign Out$/i }));

    for (const key of USER_CACHE_KEYS) {
      expect(window.localStorage.getItem(key)).toBeNull();
    }
    for (const key of TRACKER_CACHE_KEYS) {
      expect(window.localStorage.getItem(key)).toBeNull();
    }
    expect(window.localStorage.getItem('polaris_user_data_v1')).toBeNull();
    expect(window.localStorage.getItem('polaris.theme.v1')).toBe('dark');
    expect(screen.getByText(/Signed out\. User session cache cleared/i)).toBeInTheDocument();
  });

  // =========================================================================
  // FA-3 Baseline: KaTeX Rendering, XSS Sanitization, Malformed LaTeX
  // =========================================================================

  it('[FA3-T1.5] PracticeView renders KaTeX math and Tracker/Blunder safely neutralizes script/onerror XSS payloads', () => {
    mountApp('/practice');

    // Q1 renders V_th and R_th via KaTeX
    expect(document.querySelectorAll('.katex').length).toBeGreaterThan(0);

    // Switch to Q2 (matrix KaTeX) and reveal solution
    fireEvent.click(screen.getByRole('button', { name: 'Go to Question 2' }));
    expect(document.querySelectorAll('.katex').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: /Show Solution and Working/i }));
    expect(document.querySelectorAll('.katex').length).toBeGreaterThan(1);

    // Inject XSS strings into Tracker Blunder Book and verify inert rendering
    navigateViaShell(/Tracker/i);
    openBlunderBookSection();
    fireEvent.click(screen.getByRole('button', { name: /Add Blunder/i }));
    const dialog = screen.getByRole('dialog');
    const titleInput = findInputInScope(dialog, /concept|question reference/i, /nyquist/i);
    const noteInput = findInputInScope(dialog, /what went wrong|prevention/i, /mistake/i);
    setInputValue(titleInput, '<img src=x onerror=alert(1)>');
    setInputValue(noteInput, '<script>alert("xss")</script> Safe Note');
    fireEvent.click(within(dialog).getByRole('button', { name: /Save Blunder/i }));

    expect(document.querySelectorAll('script')).toHaveLength(0);
    expect(document.querySelectorAll('[onerror]')).toHaveLength(0);
    expect(screen.getByText(/Safe Note/)).toBeInTheDocument();
  });

  it('[FA3-T2.4] Malformed LaTeX strings in user notes/inputs do not crash PracticeView or TrackerView', () => {
    storageAdapter.addBlunder({
      subject: 'Networks',
      errorType: 'Formula',
      title: 'Malformed formula',
      note: '$\\invalidmacro{foo$ and $$\\frac{1}{$$',
    });

    mountApp('/tracker');
    openBlunderBookSection();
    expect(screen.getByText(/Malformed formula/i)).toBeInTheDocument();

    navigateViaShell(/Practice/i);
    expect(screen.getByRole('heading', { name: /PYQ Practice/i })).toBeInTheDocument();
  });

  // =========================================================================
  // FA-4 Baseline: Mission Draw Settle, Focus SVG Ring, Reduced Motion
  // =========================================================================

  it('[FA4-T1.5] MissionsView draw transitions through Drawing -> .mission-card--settling -> settled, and FocusView preserves SVG countdown ring', () => {
    vi.useFakeTimers();
    setMatchMediaState({ reducedMotion: false });
    mountApp('/missions?topicId=networks-kcl-kvl-theorems');

    const drawBtn = screen.getByRole('button', { name: /Redraw Another Topic|Draw a Topic/i });
    fireEvent.click(drawBtn);
    expect(screen.getByRole('button', { name: /Drawing Topic Reel\.\.\./i })).toBeDisabled();

    act(() => {
      vi.advanceTimersByTime(800);
    });
    const settlingCard = document.querySelector('.mission-card--settling');
    expect(settlingCard).not.toBeNull();

    act(() => {
      vi.advanceTimersByTime(320);
    });
    expect(document.querySelector('.mission-card--settling')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Accept Mission and Start Timer/i }));
    act(() => {
      vi.advanceTimersByTime(500);
    });

    const svgRing = screen.getByTestId('focus-countdown-ring');
    const svgCircle = screen.getByTestId('focus-countdown-circle');
    expect(svgRing.tagName.toLowerCase()).toBe('svg');
    expect(svgCircle.tagName.toLowerCase()).toBe('circle');
    expect(svgCircle.getAttribute('stroke-dashoffset')).not.toBeNull();
  });

  it('[FA4-T2.1] prefers-reduced-motion: reduce resolves MissionsView draw and accept navigation in 0ms without .mission-card--settling', () => {
    vi.useFakeTimers();
    setMatchMediaState({ reducedMotion: true });
    mountApp('/missions?topicId=networks-kcl-kvl-theorems');

    fireEvent.click(screen.getByRole('button', { name: /Redraw Another Topic|Draw a Topic/i }));
    act(() => {
      vi.advanceTimersByTime(0);
    });

    expect(document.querySelector('.mission-card--settling')).toBeNull();
    expect(screen.queryByRole('button', { name: /Drawing Topic Reel\.\.\./i })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Accept Mission and Start Timer/i }));
    act(() => {
      vi.advanceTimersByTime(0);
    });

    expect(screen.getByTestId('focus-countdown-ring')).toBeInTheDocument();
  });

  // =========================================================================
  // FA-5 Baseline: <400ms Sync Response, Empty Filter Reset, NAT, Par Clamp
  // =========================================================================

  it('[FA5-T1.4] Synchronous UI responses (theme switch, tabs, root-cause chip) update DOM within <400ms', () => {
    mountApp('/settings');

    // Resolve controls first so jsdom's accessibility tree search isn't timed.
    const clickDuration = (control: HTMLElement) => {
      const start = performance.now();
      fireEvent.click(control);
      return performance.now() - start;
    };

    const tTheme = clickDuration(screen.getByRole('button', { name: /Dark \(Forest Warm Dark\)/i }));
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(tTheme).toBeLessThan(400);

    navigateViaShell(/Practice/i);
    const tTab = clickDuration(screen.getByRole('tab', { name: /Subject-wise/i }));
    expect(screen.getByLabelText(/Subject:/i)).toBeInTheDocument();
    expect(tTab).toBeLessThan(400);

    fireEvent.click(screen.getByRole('tab', { name: /Year-wise/i }));
    fireEvent.click(screen.getByRole('button', { name: /Submit and Score/i }));
    const chip = screen.getByTestId('root-cause-conceptual_gap');
    const tChip = clickDuration(chip);
    expect(chip).toHaveAttribute('aria-pressed', 'true');
    expect(tChip).toBeLessThan(400);
  });

  it('[FA5-T2.3] Empty filter combinations in TrackerView & PracticeView display recovery controls that reset cleanly', () => {
    mountApp('/tracker');
    openSyllabusGridTab();

    const tierSelect = screen.getByLabelText(/Tier:/i) as HTMLSelectElement;
    const statusSelect = screen.getByLabelText(/Status:/i) as HTMLSelectElement;
    fireEvent.change(tierSelect, { target: { value: 'Tier 4' } });
    fireEvent.change(statusSelect, { target: { value: 'mastered' } });

    expect(screen.getByText(/No topics match your filters/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Reset filters/i }));
    expect(screen.queryByText(/No topics match your filters/i)).toBeNull();
    expect(tierSelect.value).toBe('All');
    expect(statusSelect.value).toBe('All');

    navigateViaShell(/Practice/i);
    fireEvent.click(screen.getByRole('tab', { name: /Mistakes/i }));
    expect(screen.getByText(/No Missed Questions in Queue/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^All Questions/i }));
    expect(screen.getByRole('button', { name: 'Go to Question 1' })).toBeInTheDocument();
  });

  it('[FA5-T2.5] NAT precision extremes and GateCalculator scientific expressions preserve precision without truncation', () => {
    mountApp('/practice');

    // Q3 is NAT
    fireEvent.click(screen.getByRole('button', { name: 'Go to Question 3' }));
    const natInput = screen.getByLabelText(/Enter numerical value:/i) as HTMLInputElement;

    for (const val of ['1e-12', '-5.0', '0.06', '500.00']) {
      fireEvent.change(natInput, { target: { value: val } });
      expect(natInput.value).toBe(val);
    }

    // Open GateCalculator and test scientific notation & implicit multiplication
    fireEvent.click(screen.getByRole('button', { name: /^Calculator$/i }));
    const calcDialog = screen.getByRole('dialog', { name: /GATE Scientific Calculator/i });

    // 2(3) = 6
    fireEvent.click(within(calcDialog).getByRole('button', { name: '2' }));
    fireEvent.click(within(calcDialog).getByRole('button', { name: '(' }));
    fireEvent.click(within(calcDialog).getByRole('button', { name: '3' }));
    fireEvent.click(within(calcDialog).getByRole('button', { name: ')' }));
    fireEvent.click(within(calcDialog).getByRole('button', { name: '=' }));
    expect(within(calcDialog).getAllByText('6').length).toBeGreaterThanOrEqual(2);

    // AC then fact(5) = 120
    fireEvent.click(within(calcDialog).getByRole('button', { name: 'AC' }));
    fireEvent.click(within(calcDialog).getByRole('button', { name: 'n!' }));
    fireEvent.click(within(calcDialog).getByRole('button', { name: '5' }));
    fireEvent.click(within(calcDialog).getByRole('button', { name: '=' }));
    expect(within(calcDialog).getAllByText('120').length).toBeGreaterThanOrEqual(1);

    // AC then 1.6 * 10^(-19) -> 1.6e-19
    fireEvent.click(within(calcDialog).getByRole('button', { name: 'AC' }));
    fireEvent.click(within(calcDialog).getByRole('button', { name: '1' }));
    fireEvent.click(within(calcDialog).getByRole('button', { name: '.' }));
    fireEvent.click(within(calcDialog).getByRole('button', { name: '6' }));
    fireEvent.click(within(calcDialog).getByRole('button', { name: '×' }));
    fireEvent.click(within(calcDialog).getByRole('button', { name: '10ˣ' }));
    fireEvent.click(within(calcDialog).getByRole('button', { name: '-' }));
    fireEvent.click(within(calcDialog).getByRole('button', { name: '1' }));
    fireEvent.click(within(calcDialog).getByRole('button', { name: '9' }));
    fireEvent.click(within(calcDialog).getByRole('button', { name: '=' }));
    expect(within(calcDialog).getAllByText('1.6e-19').length).toBeGreaterThanOrEqual(1);
  });

  it('[FA5-T2.6] MissionsView par-time limit clamps strictly to [5, parMinutes] (tighten only)', () => {
    mountApp('/missions?topicId=networks-kcl-kvl-theorems');

    const limitInput = screen.getByLabelText(/Target Limit in Minutes/i) as HTMLInputElement;
    expect(limitInput.value).toBe('85');

    // Attempt to loosen past par (999 -> clamped to 85)
    fireEvent.change(limitInput, { target: { value: '999' } });
    expect(limitInput.value).toBe('85');

    // Attempt below minimum (1 -> clamped to 5)
    fireEvent.change(limitInput, { target: { value: '1' } });
    expect(limitInput.value).toBe('5');

    // Valid tightened value (45 -> stays 45)
    fireEvent.change(limitInput, { target: { value: '45' } });
    expect(limitInput.value).toBe('45');
  });

  // =========================================================================
  // FA-6 Baseline: Preserved Core Workflows across All 7 Routes
  // =========================================================================

  it('[FA6-T1.1] Shell navigates all 7 routes via desktop rail & mobile sheet, redirects *, and provides Skip link', () => {
    mountApp('/nonexistent-unknown-route');

    // Unknown route redirects to / (Today)
    expect(screen.getByRole('heading', { name: /^Today$/i })).toBeInTheDocument();

    // Skip link targets #main-content
    const skipLink = screen.getByRole('link', { name: /Skip to main content/i });
    expect(skipLink).toHaveAttribute('href', '#main-content');
    expect(document.getElementById('main-content')).not.toBeNull();

    // Desktop rail navigation across all 7 routes
    const routeChecks: Array<[RegExp, RegExp]> = [
      [/^Missions$/i, /^Missions$/i],
      [/^Focus$/i, /^Focus$/i],
      [/^Practice$/i, /^PYQ Practice$/i],
      [/^Tracker$/i, /^Syllabus Tracker$/i],
      [/^Skills$/i, /^Skills$/i],
      [/^Settings$/i, /^Settings$/i],
      [/^Today$/i, /^Today$/i],
    ];
    for (const [linkName, headingName] of routeChecks) {
      navigateViaShell(linkName);
      expect(screen.getByRole('heading', { name: headingName })).toBeInTheDocument();
    }

    // Mobile sheet navigation
    const mobileTrigger = screen.getByRole('button', { name: /Toggle Navigation Menu/i });
    fireEvent.click(mobileTrigger);
    const mobileSheet = screen.getByRole('dialog', { name: /Mobile Navigation/i });
    fireEvent.click(within(mobileSheet).getByRole('link', { name: /^Practice$/i }));
    expect(screen.queryByRole('dialog', { name: /Mobile Navigation/i })).toBeNull();
    expect(screen.getByRole('heading', { name: /^PYQ Practice$/i })).toBeInTheDocument();
  });

  it('[FA6-T1.2] CountdownView displays days remaining & Required Daily Pace and persists target edits across reload', async () => {
    const { unmount } = mountApp('/');

    expect(screen.getByText('Days Remaining').nextElementSibling).toHaveTextContent(/^\d+$/);
    expect(screen.getByText('Daily Pace').nextElementSibling).toHaveTextContent(/^\d+\.\d{2}/);
    expect(screen.getByText(/lectures \/ day/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Edit Target Date/i }));
    const windowDateInput = screen.getByLabelText(/Official Window Start Date/i);
    const labelInput = screen.getByLabelText(/^Label$/i);
    const paperDayInput = screen.getByLabelText(/Your Specific Paper Day/i);

    fireEvent.change(windowDateInput, { target: { value: '2027-02-07' } });
    fireEvent.change(labelInput, { target: { value: 'ECE Shift 1' } });
    fireEvent.change(paperDayInput, { target: { value: '2027-02-14' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Target/i }));

    expect(screen.getByRole('region', { name: 'Exam countdown' })).toHaveTextContent('Paper day · 14 Feb 2027');

    unmount();
    const { storageAdapter: reloadedStorage } = await coldStartReloadApp('/');
    expect(reloadedStorage.getTarget('gate-ece')?.paperDay).toBe('2027-02-14');
    expect(screen.getByRole('region', { name: 'Exam countdown' })).toHaveTextContent('Paper day · 14 Feb 2027');
  });

  it('[FA6-T1.3] PracticeView scores gate-ec-2024 accurately (4.67 / 6, 4 of 10 scored, 6 unscored) and queues Q2 in Mistakes', () => {
    mountApp('/practice');

    // Q1 (verified MCQ, correct=B, +1)
    fireEvent.click(screen.getByRole('button', { name: /^B(?:\s|$|\d)/i }));

    // Q2 (verified MCQ, answer=A; choose B -> wrong, -0.33)
    fireEvent.click(screen.getByRole('button', { name: 'Go to Question 2' }));
    fireEvent.click(screen.getByRole('button', { name: /^B(?:\s|$|\d)/i }));

    // Q3 (verified NAT, answer=500, +2)
    fireEvent.click(screen.getByRole('button', { name: 'Go to Question 3' }));
    fireEvent.change(screen.getByLabelText(/Enter numerical value:/i), { target: { value: '500' } });

    // Q4 (verified MSQ, answer=[A,B,C], +2)
    fireEvent.click(screen.getByRole('button', { name: 'Go to Question 4' }));
    fireEvent.click(screen.getByRole('button', { name: /^A(?:\s|$|\d)/i }));
    fireEvent.click(screen.getByRole('button', { name: /^B(?:\s|$|\d)/i }));
    fireEvent.click(screen.getByRole('button', { name: /^C(?:\s|$|\d)/i }));

    // Q5 (source-key, unscored)
    fireEvent.click(screen.getByRole('button', { name: 'Go to Question 5' }));
    fireEvent.click(screen.getByRole('button', { name: /^A(?:\s|$|\d)/i }));

    // Q7 (needs-review, unscored)
    fireEvent.click(screen.getByRole('button', { name: 'Go to Question 7' }));
    fireEvent.change(screen.getByLabelText(/Enter numerical value:/i), { target: { value: '0.06' } });

    // Q10 (none, unscored)
    fireEvent.click(screen.getByRole('button', { name: 'Go to Question 10' }));
    fireEvent.click(screen.getByRole('button', { name: /^A(?:\s|$|\d)/i }));

    fireEvent.click(screen.getByRole('button', { name: /Submit and Score/i }));

    expect(screen.getByText('4 of 10 questions scored')).toBeInTheDocument();
    expect(screen.getByText(/4\.67/)).toBeInTheDocument();
    const unscoredCard = screen.getByText('Unscored Questions').parentElement!;
    expect(within(unscoredCard).getByText('6')).toBeInTheDocument();

    // Q2 queued in Mistakes
    expect(screen.getByRole('button', { name: /Retry Mistakes \(1\)/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: /Mistakes/i }));
    expect(screen.getByText(/Question 2/i)).toBeInTheDocument();
  });

  it('[FA6-T1.4] PracticeView CBT shortcuts (1-4, Enter, C, M, N, P) and GateCalculator DEG/memory/AC work cleanly', () => {
    mountApp('/practice');

    // Select option 2 (B) via key '2'
    fireEvent.keyDown(window, { key: '2' });
    expect(storageAdapter.getAttempts()).toHaveLength(0);

    // Mark for review via 'm'
    fireEvent.keyDown(window, { key: 'm' });
    expect(screen.getByRole('button', { name: /★ Marked for Review/i })).toBeInTheDocument();

    // Clear response via 'c'
    fireEvent.keyDown(window, { key: 'c' });

    // Select option 1 (A) then Save & Next via Enter
    fireEvent.keyDown(window, { key: '1' });
    fireEvent.keyDown(window, { key: 'Enter' });
    expect(screen.getByText('Question 2')).toBeInTheDocument();

    // Next via 'n', Previous via 'p'
    fireEvent.keyDown(window, { key: 'n' });
    expect(screen.getByText('Question 3')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'p' });
    expect(screen.getByText('Question 2')).toBeInTheDocument();

    // GateCalculator: 5pi, sin(30) in DEG, M+/MR, AC
    fireEvent.click(screen.getByRole('button', { name: /^Calculator$/i }));
    const calcDialog = screen.getByRole('dialog', { name: /GATE Scientific Calculator/i });

    // 5pi
    fireEvent.click(within(calcDialog).getByRole('button', { name: '5' }));
    fireEvent.click(within(calcDialog).getByRole('button', { name: 'π' }));
    fireEvent.click(within(calcDialog).getByRole('button', { name: '=' }));
    expect(
      within(calcDialog).getAllByText(String(Number((5 * Math.PI).toPrecision(12)))).length,
    ).toBeGreaterThanOrEqual(1);

    // sin(30) in DEG -> 0.5, M+, AC, MR -> 0.5
    fireEvent.click(within(calcDialog).getByRole('button', { name: 'AC' }));
    fireEvent.click(within(calcDialog).getByRole('button', { name: 'sin' }));
    fireEvent.click(within(calcDialog).getByRole('button', { name: '3' }));
    fireEvent.click(within(calcDialog).getByRole('button', { name: '0' }));
    fireEvent.click(within(calcDialog).getByRole('button', { name: ')' }));
    fireEvent.click(within(calcDialog).getByRole('button', { name: '=' }));
    expect(within(calcDialog).getAllByText('0.5').length).toBeGreaterThanOrEqual(1);

    fireEvent.click(within(calcDialog).getByRole('button', { name: 'M+' }));
    fireEvent.click(within(calcDialog).getByRole('button', { name: 'AC' }));
    expect(within(calcDialog).getAllByText('0').length).toBeGreaterThanOrEqual(2);
    fireEvent.click(within(calcDialog).getByRole('button', { name: 'MR' }));
    expect(within(calcDialog).getAllByText('0.5').length).toBeGreaterThanOrEqual(1);
  });

  it('[FA6-T1.5] Missions -> Focus -> Skills loop awards full credit, marks mastered, and updates SkillsView', () => {
    vi.useFakeTimers();
    setMatchMediaState({ reducedMotion: true });
    mountApp('/missions?topicId=networks-kcl-kvl-theorems');

    expect(screen.getByRole('heading', { name: /KCL, KVL, Thevenin & Norton Theorems/i })).toBeInTheDocument();

    const limitInput = screen.getByLabelText(/Target Limit in Minutes/i);
    fireEvent.change(limitInput, { target: { value: '60' } });
    fireEvent.click(screen.getByRole('button', { name: /Accept Mission and Start Timer/i }));
    act(() => {
      vi.advanceTimersByTime(0);
    });

    // Check all 3 study steps in FocusView
    const checkboxes = screen.getAllByRole('checkbox');
    expect(checkboxes.length).toBe(3);
    for (const cb of checkboxes) {
      fireEvent.click(cb);
    }

    // Advance fake clock >1s so finishRun event ID (`ev-${Date.now()}`) differs from run_started
    act(() => {
      vi.advanceTimersByTime(5000);
    });

    fireEvent.click(screen.getByRole('button', { name: /Finish and Score Session/i }));

    const passedDialog = screen.getByRole('dialog', { name: /Mission Test Passed!/i });
    fireEvent.click(within(passedDialog).getByRole('button', { name: /Mark as Mastered/i }));

    expect(storageAdapter.getProgress('networks-kcl-kvl-theorems')?.status).toBe('mastered');
    const finishedRun = storageAdapter.getRuns()[0];
    expect(finishedRun?.credit).toBe('full');

    navigateViaShell(/Skills/i);
    expect(screen.getByText(/RUN FINISHED/i)).toBeInTheDocument();
    expect(screen.getByText(/^Study day$/i)).toBeInTheDocument();
    expect(screen.getByText(/RUN STARTED/i)).toBeInTheDocument();
  });

  it('[FA6-T1.6] SettingsView exports schemaVersion 1 JSON, imports modified backup append-only, and Sign Out preserves theme', async () => {
    const { createObjectURL, revokeObjectURL, capturedBlobs } = mockCreateObjectURL();
    mountApp('/settings');

    fireEvent.click(screen.getByRole('button', { name: /Dark \(Forest Warm Dark\)/i }));
    storageAdapter.appendEvent({
      id: 'ev-existing-1',
      kind: 'study_day',
      at: '2026-11-28T10:00:00.000Z',
      payload: {},
    });

    fireEvent.click(screen.getByRole('button', { name: /Export All Data \(JSON\)/i }));
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledTimes(1);
    expect(capturedBlobs).toHaveLength(1);
    expect(screen.getByText('Last backup: Today')).toBeInTheDocument();

    const exportedData = storageAdapter.exportUserData();
    expect(exportedData.schemaVersion).toBe(1);

    // Modify backup with unseen event & mock, then import via file input
    const incomingBackup = {
      ...exportedData,
      mocks: [
        ...exportedData.mocks,
        {
          id: 'mock-imported-99',
          label: 'MT-99 Imported',
          date: '2026-11-29',
          score: 88,
          maxScore: 100,
          minutes: 180,
          sillyMistakes: 1,
          conceptMistakes: 1,
          action: 'Review DSP',
        },
      ],
      events: [
        {
          id: 'ev-incoming-new-1',
          kind: 'question_answered',
          at: '2026-11-29T12:00:00.000Z',
          payload: { correct: true, marks: 2 },
        },
      ],
    };

    const fileInput = screen.getByLabelText(/Import Backup File/i) as HTMLInputElement;
    const file = createJsonBackupFile(JSON.stringify(incomingBackup), 'backup.json');
    fireEvent.change(fileInput, { target: { files: [file] } });

    const importDialog = await screen.findByRole('dialog', { name: /Confirm Data Import/i });
    fireEvent.click(within(importDialog).getByRole('button', { name: /Confirm and Apply Import/i }));

    expect(screen.getByText(/Personal data imported and verified successfully/i)).toBeInTheDocument();
    // Append-only merge kept ev-existing-1 and added ev-incoming-new-1
    const eventIds = storageAdapter.getEvents().map((e) => e.id);
    expect(eventIds).toContain('ev-existing-1');
    expect(eventIds).toContain('ev-incoming-new-1');
    expect(storageAdapter.getMocks().some((m) => m.label === 'MT-99 Imported')).toBe(true);

    // Sign out wipes user caches while preserving polaris.theme.v1
    fireEvent.click(screen.getByRole('button', { name: /Sign Out \/ Clear Cache/i }));
    const signOutDialog = screen.getByRole('dialog', { name: /Confirm Sign Out/i });
    fireEvent.click(within(signOutDialog).getByRole('button', { name: /^Sign Out$/i }));

    expect(window.localStorage.getItem('polaris.theme.v1')).toBe('dark');
    expect(window.localStorage.getItem('polaris.events.v1')).toBeNull();
  });

  it('[FA6-T2.1] SettingsView and storageAdapter reject backup files exceeding 5MB without mutating state', () => {
    mountApp('/settings');
    const beforeMocks = storageAdapter.getMocks().length;

    const oversizedFile = createJsonBackupFile(5 * 1024 * 1024 + 128, 'huge.json');
    const fileInput = screen.getByLabelText(/Import Backup File/i) as HTMLInputElement;
    fireEvent.change(fileInput, { target: { files: [oversizedFile] } });

    expect(screen.getByText(/5MB/i)).toBeInTheDocument();

    const directResult = storageAdapter.importUserData('x'.repeat(5 * 1024 * 1024 + 128));
    expect(directResult.success).toBe(false);
    expect(directResult.message).toMatch(/5MB/i);
    expect(storageAdapter.getMocks().length).toBe(beforeMocks);
  });

  it('[FA6-T2.2] Wrong schemaVersion and malformed JSON backups are rejected cleanly', async () => {
    mountApp('/settings');
    const fileInput = screen.getByLabelText(/Import Backup File/i) as HTMLInputElement;

    const wrongVersionFile = createJsonBackupFile(JSON.stringify({ schemaVersion: 2 }), 'v2.json');
    fireEvent.change(fileInput, { target: { files: [wrongVersionFile] } });
    expect(await screen.findByText(/Unsupported or invalid backup schema version/i)).toBeInTheDocument();

    const malformedFile = createJsonBackupFile('{broken json', 'broken.json');
    fireEvent.change(fileInput, { target: { files: [malformedFile] } });
    expect(await screen.findByText(/Malformed JSON/i)).toBeInTheDocument();

    const directWrongSchema = storageAdapter.importUserData(JSON.stringify({ schemaVersion: 2 }));
    expect(directWrongSchema.success).toBe(false);
  });

  it('[FA6-T2.3] PracticeView Copy AI Prompt falls back to textarea + execCommand when clipboard.writeText rejects', async () => {
    const { writeText, execCommand } = mockClipboard({ rejectWriteText: true });
    mountApp('/practice');

    fireEvent.click(screen.getByRole('button', { name: /Copy AI Prompt/i }));

    await act(async () => {
      await Promise.resolve();
    });

    expect(writeText).toHaveBeenCalledTimes(1);
    expect(execCommand).toHaveBeenCalledWith('copy');
    expect(screen.getByRole('button', { name: /Copied prompt!/i })).toBeInTheDocument();
  });

  it('[FA6-T2.4] GateCalculator modal isolates CBT keystrokes (1, 2, c, m, n, p, Enter) from PracticeView', () => {
    mountApp('/practice');

    fireEvent.click(screen.getByRole('button', { name: /^Calculator$/i }));
    const calcDialog = screen.getByRole('dialog', { name: /GATE Scientific Calculator/i });

    for (const key of ['1', '2', 'c', 'm', 'n', 'p', 'Enter']) {
      fireEvent.keyDown(window, { key });
    }

    // Close calculator and verify Question 1 is still active, unmarked, and unanswered
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(within(document.body).queryByRole('dialog', { name: /GATE Scientific Calculator/i })).toBeNull();
    expect(calcDialog).not.toBeInTheDocument();

    expect(screen.getByText('Question 1')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /☆ Mark for Review/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Submit and Score/i }));
    expect(screen.getByText('Verified Correct').parentElement).toHaveTextContent('0');
    expect(screen.getByText('Verified Wrong').parentElement).toHaveTextContent('0');
  });

  it('[FA6-T2.5] FocusView handles overdue deadline state and auto-abandons >24h stale runs on reload/tick', async () => {
    vi.useFakeTimers();
    const start = new Date('2026-12-01T10:00:00.000Z');
    vi.setSystemTime(start);

    const { unmount } = mountApp('/focus');
    fireEvent.change(screen.getByLabelText(/Task Description/i), {
      target: { value: 'Overdue recovery drill' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Start Focus Session \(25 min\)/i }));

    // Advance 30 minutes (past 25m deadline)
    act(() => {
      vi.advanceTimersByTime(30 * 60_000);
    });

    expect(screen.getByText('Deadline Passed')).toBeInTheDocument();
    expect(screen.getByText(/^Over by \d+/i)).toBeInTheDocument();
    const finishBtn = screen.getByRole('button', { name: /Finish and Score Session/i });
    expect(finishBtn).toBeEnabled();

    // Advance >24h past deadline and check auto-abandon via coldStartReloadApp
    act(() => {
      vi.advanceTimersByTime(25 * 60 * 60 * 1000);
    });
    unmount();

    const { storageAdapter: reloadedStorage } = await coldStartReloadApp('/focus');
    expect(reloadedStorage.getActiveRun(new Date())).toBeNull();
    expect(reloadedStorage.getRuns()[0]?.outcome).toBe('abandoned');
    expect(
      reloadedStorage
        .getEvents()
        .some((e) => e.kind === 'run_abandoned' && e.payload['reason'] === 'expired_24h'),
    ).toBe(true);
    expect(screen.getByRole('heading', { name: /Start a Free Study Task/i })).toBeInTheDocument();
  });

  it('[FA6-T2.6] Incomplete mission checklist yields credit=none (no mastery dialog when score < pass), and triple-click Accept creates 1 run', () => {
    vi.useFakeTimers();
    setMatchMediaState({ reducedMotion: true });
    mountApp('/missions?topicId=networks-kcl-kvl-theorems');

    const acceptBtn = screen.getByRole('button', { name: /Accept Mission and Start Timer/i });
    // Rapid triple click
    fireEvent.click(acceptBtn);
    fireEvent.click(acceptBtn);
    fireEvent.click(acceptBtn);

    expect(storageAdapter.getRuns()).toHaveLength(1);
    expect(storageAdapter.getEvents().filter((e) => e.kind === 'run_started')).toHaveLength(1);

    act(() => {
      vi.advanceTimersByTime(0);
    });

    // Set failing test score (<66%) and finish without checking any study steps -> credit = 'none', no mastery dialog
    fireEvent.change(screen.getByLabelText(/Short Test Score Percent/i), { target: { value: '40' } });
    fireEvent.click(screen.getByRole('button', { name: /Finish and Score Session/i }));

    expect(screen.queryByRole('dialog', { name: /Mission Test Passed!/i })).toBeNull();
    expect(storageAdapter.getRuns()[0]?.credit).toBe('none');
  });
});
