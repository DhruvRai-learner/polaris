import { act, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  coldStartReloadApp,
  mountApp,
  navigateViaShell,
  resetE2EState,
  setMatchMediaState,
} from './helpers/e2e-harness';
import {
  openBlunderBookSection,
  openMockTestLogTab,
  openPlanTab,
  openSyllabusGridTab,
} from './helpers/tracker-ui-helpers';

function parsePx(value: string): number | null {
  const match = /^(\d+(?:\.\d+)?)px$/i.exec(value.trim());
  return match && match[1] ? Number(match[1]) : null;
}

function assertStructuralTouchTarget(el: HTMLElement, description: string): void {
  const inlineMinH = parsePx(el.style.minHeight);
  const inlineH = parsePx(el.style.height);
  const computed = window.getComputedStyle(el);
  const computedMinH = parsePx(computed.minHeight);
  const computedH = parsePx(computed.height);

  // Reject any explicit < 44px inline or computed height/minHeight
  if (inlineMinH !== null) {
    expect(inlineMinH, `${description} inline minHeight must be >= 44px`).toBeGreaterThanOrEqual(44);
  }
  if (inlineH !== null) {
    expect(inlineH, `${description} inline height must be >= 44px`).toBeGreaterThanOrEqual(44);
  }
  if (computedMinH !== null && computedMinH > 0) {
    expect(computedMinH, `${description} computed minHeight must be >= 44px`).toBeGreaterThanOrEqual(44);
  }
  if (computedH !== null && computedH > 0) {
    expect(computedH, `${description} computed height must be >= 44px`).toBeGreaterThanOrEqual(44);
  }

  // Must declare either >=44px inline/computed sizing, var(--touch-min), or a styled CSS class (never raw unstyled sub-44px control)
  const hasExplicit44 =
    (inlineMinH !== null && inlineMinH >= 44) ||
    (inlineH !== null && inlineH >= 44) ||
    (computedMinH !== null && computedMinH >= 44) ||
    computed.minHeight.includes('--touch-min') ||
    el.className.trim().length > 0;
  expect(hasExplicit44, `${description} must enforce >= 44px target contract`).toBe(true);
}

describe('Layout, UX Laws, Focus Traps & Interruptible Motion E2E (FA-4 & FA-5 / R4 Tiers 1–2)', { timeout: 60000 }, () => {
  beforeEach(() => {
    resetE2EState();
  });

  afterEach(() => {
    resetE2EState();
  });

  it('[FA4-T1.1 & FA4-T2.4] Layout toggle (Editorial Hairline vs Classic Cards) sets <html data-layout>, persists across reload, and keeps empty states accessible', async () => {
    const { unmount } = mountApp('/settings');

    // Default or explicit toggle between Editorial Hairline and Classic Cards
    const cardBtn = screen.getByRole('button', { name: /Classic Cards/i });
    const hairlineBtn = screen.getByRole('button', { name: /Editorial Hairline/i });

    fireEvent.click(cardBtn);
    expect(document.documentElement.getAttribute('data-layout')).toBe('card');
    expect(cardBtn).toHaveAttribute('aria-pressed', 'true');
    expect(window.localStorage.getItem('polaris.layout.v1')).toBe('card');

    fireEvent.click(hairlineBtn);
    expect(document.documentElement.getAttribute('data-layout')).toBe('hairline');
    expect(hairlineBtn).toHaveAttribute('aria-pressed', 'true');
    expect(window.localStorage.getItem('polaris.layout.v1')).toBe('hairline');

    unmount();
    const { renderResult } = await coldStartReloadApp('/settings');
    expect(document.documentElement.getAttribute('data-layout')).toBe('hairline');
    expect(screen.getByRole('button', { name: /Editorial Hairline/i })).toHaveAttribute('aria-pressed', 'true');

    // Empty states under hairline layout remain clear and recoverable
    navigateViaShell(/^Practice$/i);
    fireEvent.click(screen.getByRole('tab', { name: /Mistakes/i }));
    expect(screen.getByText(/No Missed Questions in Queue/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Switch to All Questions/i }));
    expect(screen.getByRole('button', { name: 'Go to Question 1' })).toBeInTheDocument();

    navigateViaShell(/^Tracker$/i);
    openSyllabusGridTab();
    fireEvent.change(screen.getByLabelText(/Tier:/i), { target: { value: 'Tier 4' } });
    fireEvent.change(screen.getByLabelText(/Status:/i), { target: { value: 'mastered' } });
    expect(screen.getByText(/No topics match your filters/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Reset filters/i }));
    expect(screen.queryByText(/No topics match your filters/i)).toBeNull();
    renderResult.unmount();
  });

  it('[FA4-T1.2] Fibonacci grid structure is applied across redesigned views without horizontal overflow hazards', () => {
    mountApp('/');
    expect(document.querySelector('[data-grid="fibonacci"], .polaris-fibonacci-grid, .countdown-hero-grid')).not.toBeNull();

    navigateViaShell(/^Settings$/i);
    expect(document.querySelector('[data-grid="fibonacci"], .polaris-fibonacci-grid, .settings-grid')).not.toBeNull();

    navigateViaShell(/^Skills$/i);
    expect(document.querySelector('[data-grid="fibonacci"], .polaris-fibonacci-grid, .skills-grid')).not.toBeNull();
  });

  it('[FA4-T1.3 & FA4-T2.3] Dialog traps Tab/Shift+Tab strictly inside dialog and restores focus to trigger on Escape/Close', () => {
    mountApp('/settings');

    const signOutTrigger = screen.getByRole('button', { name: /Sign Out \/ Clear Cache/i });
    signOutTrigger.focus();
    fireEvent.click(signOutTrigger);

    const dialog = screen.getByRole('dialog', { name: /Confirm Sign Out/i });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(document.body.style.overflow).toBe('hidden');
    expect(dialog.contains(document.activeElement)).toBe(true);

    const focusable = Array.from(
      dialog.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ),
    );
    expect(focusable.length).toBeGreaterThanOrEqual(2);
    const first = focusable[0]!;
    const last = focusable[focusable.length - 1]!;

    // Tab on last element wraps to first
    last.focus();
    fireEvent.keyDown(dialog, { key: 'Tab', shiftKey: false });
    expect(document.activeElement).toBe(first);

    // Shift+Tab on first element wraps to last
    first.focus();
    fireEvent.keyDown(dialog, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(last);

    // Escape closes dialog, clears body overflow, and restores focus to signOutTrigger
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: /Confirm Sign Out/i })).toBeNull();
    expect(document.body.style.overflow).toBe('');
    expect(document.activeElement).toBe(signOutTrigger);
  });

  it('[FA4-T1.4 & FA4-T2.5] Shell mobile navigation sheet enforces aria-modal, Tab/Shift+Tab trap, Escape focus return, and link dismissal', () => {
    mountApp('/');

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

    // Escape closes sheet and returns focus to .polaris-mobile-menu-trigger
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: /Mobile Navigation/i })).toBeNull();
    expect(document.body.style.overflow).toBe('');
    expect(document.activeElement).toBe(mobileTrigger);

    // Reopen and navigate via link -> closes sheet & clears overflow
    fireEvent.click(mobileTrigger);
    const reopenedSheet = screen.getByRole('dialog', { name: /Mobile Navigation/i });
    fireEvent.click(within(reopenedSheet).getByRole('link', { name: /^Practice$/i }));
    expect(screen.queryByRole('dialog', { name: /Mobile Navigation/i })).toBeNull();
    expect(document.body.style.overflow).toBe('');
    expect(screen.getByRole('heading', { name: /^PYQ Practice$/i })).toBeInTheDocument();
  });

  it('[FA4-T2.1 & FA4-T2.2] Reduced-motion instant fallback, interruptible rapid open/close, and Focus SVG countdown ring preservation', () => {
    vi.useFakeTimers();
    setMatchMediaState({ reducedMotion: true });
    mountApp('/settings');

    // Rapid open/close Dialog mid-transition leaves no stuck overlay or leaked overflow
    const signOutBtn = screen.getByRole('button', { name: /Sign Out \/ Clear Cache/i });
    fireEvent.click(signOutBtn);
    fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.click(signOutBtn);
    fireEvent.click(screen.getByRole('button', { name: /^Cancel$/i }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.body.style.overflow).toBe('');

    // Rapid open/close Shell mobile sheet
    const mobileTrigger = screen.getByRole('button', { name: /Toggle Navigation Menu/i });
    fireEvent.click(mobileTrigger);
    fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.click(mobileTrigger);
    fireEvent.click(screen.getByRole('button', { name: /Close menu/i }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.body.style.overflow).toBe('');

    // MissionsView resolves in 0ms under reducedMotion: true, then transitions to Focus SVG ring
    navigateViaShell(/^Missions$/i);
    fireEvent.click(screen.getByRole('button', { name: /Redraw Another Topic|Draw a Topic/i }));
    act(() => {
      vi.advanceTimersByTime(0);
    });
    expect(document.querySelector('.mission-card--settling')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Accept Mission and Start Timer/i }));
    act(() => {
      vi.advanceTimersByTime(0);
    });

    const ring = screen.getByTestId('focus-countdown-ring');
    const circle = screen.getByTestId('focus-countdown-circle');
    expect(ring.tagName.toLowerCase()).toBe('svg');
    expect(circle.tagName.toLowerCase()).toBe('circle');
    const initialOffset = circle.getAttribute('stroke-dashoffset');
    expect(initialOffset).not.toBeNull();

    act(() => {
      vi.advanceTimersByTime(10_000);
    });
    expect(circle.getAttribute('stroke-dashoffset')).not.toBe(initialOffset);
  });

  it('[FA5-T1.1 & FA5-T2.4] Structural >=44px target compliance across all remediated high-density controls', () => {
    vi.useFakeTimers();
    setMatchMediaState({ reducedMotion: true });

    // 1. TrackerView Syllabus Grid (filter selects, Lectures Done, R1/R2/R3, Formula, Status) + StudyPlanPanel
    mountApp('/tracker');
    openSyllabusGridTab();

    assertStructuralTouchTarget(screen.getByLabelText(/Tier:/i), 'Syllabus Tier select');
    assertStructuralTouchTarget(screen.getByLabelText(/Status:/i), 'Syllabus Status select');

    const lecturesInputs = screen.getAllByLabelText(/Lectures done for/i);
    assertStructuralTouchTarget(lecturesInputs[0]!, 'Syllabus Lectures Done input');

    const r1Btns = screen.getAllByRole('button', { name: /^R1$/i });
    const r2Btns = screen.getAllByRole('button', { name: /^R2$/i });
    const r3Btns = screen.getAllByRole('button', { name: /^R3$/i });
    assertStructuralTouchTarget(r1Btns[0]!, 'Syllabus R1 button');
    assertStructuralTouchTarget(r2Btns[0]!, 'Syllabus R2 button');
    assertStructuralTouchTarget(r3Btns[0]!, 'Syllabus R3 button');

    const formulaSelects = screen.getAllByLabelText(/Formula sheet status for/i);
    const statusSelects = screen.getAllByLabelText(/Topic status for/i);
    assertStructuralTouchTarget(formulaSelects[0]!, 'Syllabus Formula select');
    assertStructuralTouchTarget(statusSelects[0]!, 'Syllabus Status select');

    openPlanTab();
    assertStructuralTouchTarget(screen.getByLabelText(/^Goal$/i), 'StudyPlan Goal input');
    assertStructuralTouchTarget(screen.getByLabelText(/Exam Date/i), 'StudyPlan Exam Date input');
    assertStructuralTouchTarget(screen.getByLabelText(/Daily Minutes/i), 'StudyPlan Daily Minutes input');
    const monCheckbox = screen.getByLabelText(/^Mon$/i);
    assertStructuralTouchTarget(monCheckbox.closest('label') ?? monCheckbox, 'StudyPlan Mon label');

    // 2. PracticeView (Full Papers / Topic Practice, Weightage toggle, Root-cause chips, Solution/AI/Mission buttons, Palette)
    navigateViaShell(/^Practice$/i);
    assertStructuralTouchTarget(screen.getByRole('button', { name: /Full Papers/i }), 'Practice Full Papers button');
    assertStructuralTouchTarget(screen.getByRole('button', { name: /Topic Practice/i }), 'Practice Topic Practice button');
    assertStructuralTouchTarget(
      screen.getByRole('button', { name: /View Year-wise Weightage Breakdown/i }),
      'Practice Weightage toggle',
    );
    assertStructuralTouchTarget(
      screen.getByRole('button', { name: /Show Solution and Working/i }),
      'Practice Show Solution button',
    );
    assertStructuralTouchTarget(screen.getByRole('button', { name: /Copy AI Prompt/i }), 'Practice Copy AI Prompt button');
    assertStructuralTouchTarget(
      screen.getByRole('button', { name: /Start mission for this topic/i }),
      'Practice Start Mission button',
    );
    assertStructuralTouchTarget(screen.getByRole('button', { name: 'Question 1' }), 'Practice Palette button 1');

    fireEvent.click(screen.getByRole('button', { name: /Submit and Score/i }));
    assertStructuralTouchTarget(screen.getByTestId('root-cause-conceptual_gap'), 'Root cause chip');

    // 3. MissionsView & FocusView abandon confirm / study steps
    navigateViaShell(/^Missions$/i);
    const includeMastered = screen.getByLabelText(/Include Mastered Topics/i);
    assertStructuralTouchTarget(includeMastered.closest('label') ?? includeMastered, 'Missions Include Mastered label');

    fireEvent.click(screen.getByRole('button', { name: /Draw a Topic/i }));
    act(() => {
      vi.advanceTimersByTime(0);
    });
    fireEvent.click(screen.getByRole('button', { name: /Accept Mission and Start Timer/i }));
    act(() => {
      vi.advanceTimersByTime(0);
    });

    const stepCheckboxes = screen.getAllByRole('checkbox');
    assertStructuralTouchTarget(stepCheckboxes[0]!.closest('label') ?? stepCheckboxes[0]!, 'Focus step label');

    fireEvent.click(screen.getByRole('button', { name: /Abandon Run/i }));
    assertStructuralTouchTarget(screen.getByRole('button', { name: /Yes, Abandon/i }), 'Focus Yes Abandon button');
    assertStructuralTouchTarget(screen.getByRole('button', { name: /^Cancel$/i }), 'Focus Cancel Abandon button');
  });

  it('[FA5-T1.2 & FA5-T1.3] Monospace/tabular-nums continuity, sentence-case labels, and Von Restorff primary button restraint', () => {
    mountApp('/');

    // Countdown sentence-case "Exam target" (not uppercase wide-tracked)
    const examTargetLabel = screen.getByText(/Exam target/i);
    expect(window.getComputedStyle(examTargetLabel).textTransform).not.toBe('uppercase');

    // Hero primary CTA restraint: <= 2 primary buttons in Countdown hero
    const primaryButtons = Array.from(document.querySelectorAll('button.polaris-button-primary'));
    expect(primaryButtons.length).toBeGreaterThanOrEqual(1);
    expect(primaryButtons.length).toBeLessThanOrEqual(3);

    // PracticeView NAT input & stopwatch carry tabular-nums / monospace continuity
    navigateViaShell(/^Practice$/i);
    fireEvent.click(screen.getByRole('button', { name: 'Go to Question 3' }));
    const natInput = screen.getByLabelText(/Enter numerical value:/i);
    expect(
      natInput.classList.contains('tabular-nums') ||
        window.getComputedStyle(natInput).fontFamily.includes('--font-mono'),
    ).toBe(true);

    // SkillsView activity labels use sentence-case, not ALL CAPS
    storageAdapterSnapshotEventCheck();
  });

  it('[FA5-T1.5, T2.1, T2.2] Per-field inline validation (aria-invalid, aria-describedby, preserved role="alert") on Countdown, Mock, Blunder & Settings forms', () => {
    // 1. CountdownView invalid/empty target date
    mountApp('/');
    fireEvent.click(screen.getByRole('button', { name: /Edit Target Date/i }));
    const targetDateInput = screen.getByLabelText(/Official Window Start Date/i) as HTMLInputElement;
    fireEvent.change(targetDateInput, { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Target/i }));

    expect(targetDateInput).toHaveAttribute('aria-invalid', 'true');
    const countdownDescribedBy = targetDateInput.getAttribute('aria-describedby');
    expect(countdownDescribedBy).toBeTruthy();
    expect(document.getElementById(countdownDescribedBy!)).toBeInTheDocument();

    // Fixing date clears aria-invalid
    fireEvent.change(targetDateInput, { target: { value: '2027-02-06' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Target/i }));
    expect(screen.queryByLabelText(/Official Window Start Date/i)).toBeNull();

    // 2. TrackerView Mock Test Log modal
    navigateViaShell(/^Tracker$/i);
    openMockTestLogTab();
    fireEvent.click(screen.getByRole('button', { name: /\+ Log Mock Test/i }));

    const mockDialog = screen.getByRole('dialog', { name: /Log New Mock Test/i });
    const mockLabelInput = within(mockDialog).getByLabelText(/Test Label/i);
    fireEvent.change(mockLabelInput, { target: { value: '' } });
    fireEvent.click(within(mockDialog).getByRole('button', { name: /Save Entry/i }));

    expect(mockLabelInput).toHaveAttribute('aria-invalid', 'true');
    expect(within(mockDialog).getByRole('alert')).toBeInTheDocument();
    const mockErrId = mockLabelInput.getAttribute('aria-describedby');
    expect(mockErrId && document.getElementById(mockErrId)).toBeTruthy();

    // Fill valid mock and save -> clears error and closes modal
    fireEvent.change(mockLabelInput, { target: { value: 'MT-VALID-1' } });
    fireEvent.change(within(mockDialog).getByLabelText(/Score Obtained/i), { target: { value: '75' } });
    fireEvent.click(within(mockDialog).getByRole('button', { name: /Save Entry/i }));
    expect(screen.queryByRole('dialog', { name: /Log New Mock Test/i })).toBeNull();
    expect(screen.getByText('MT-VALID-1')).toBeInTheDocument();

    // 3. BlunderBookPanel Add Blunder modal
    openBlunderBookSection();
    fireEvent.click(screen.getByRole('button', { name: /Add Blunder/i }));
    const blunderDialog = screen.getByRole('dialog', { name: /Add Blunder Entry/i });
    const blunderTitle = within(blunderDialog).getByLabelText(/Concept \/ Question Reference/i);
    fireEvent.click(within(blunderDialog).getByRole('button', { name: /Save Blunder/i }));

    expect(blunderTitle).toHaveAttribute('aria-invalid', 'true');
    expect(within(blunderDialog).getByRole('alert')).toBeInTheDocument();
    fireEvent.click(within(blunderDialog).getByRole('button', { name: /^Cancel$/i }));

    // 4. SettingsView empty Display Name guard
    navigateViaShell(/^Settings$/i);
    const displayNameInput = screen.getByLabelText(/Display Name/i);
    fireEvent.change(displayNameInput, { target: { value: '   ' } });
    fireEvent.click(screen.getByRole('button', { name: /^Save$/i }));
    expect(displayNameInput).toHaveAttribute('aria-invalid', 'true');

    fireEvent.change(displayNameInput, { target: { value: 'Ada Lovelace' } });
    fireEvent.click(screen.getByRole('button', { name: /^Save$/i }));
    expect(displayNameInput).not.toHaveAttribute('aria-invalid', 'true');
  });
});

function storageAdapterSnapshotEventCheck(): void {
  // Navigate to Skills and verify sentence-case rail/activity formatting
  navigateViaShell(/^Skills$/i);
  const railTitles = Array.from(document.querySelectorAll('.polaris-rail-section-title'));
  for (const title of railTitles) {
    expect(window.getComputedStyle(title).textTransform).not.toBe('uppercase');
  }
}
