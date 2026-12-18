import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, within } from '@testing-library/react';
import { getLocalTodayDate } from '@/domain/days-remaining';
import { evaluateHabitDay } from '@/domain/habits';
import { coldStartReloadApp, mountApp, resetE2EState } from './helpers/e2e-harness';

describe('Habits tracking & progressive overload E2E flows', () => {
  beforeEach(() => {
    resetE2EState();
    vi.useFakeTimers();
    // Monday 2026-12-07 10:00Z
    vi.setSystemTime(new Date('2026-12-07T10:00:00.000Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
    resetE2EState();
  });

  it('confirms a quick-added practice target on a rest day and clears the notice', () => {
    vi.setSystemTime(new Date('2026-12-06T12:00:00'));
    mountApp('/');
    fireEvent.click(screen.getByRole('button', { name: 'Quick-add: Solve 5 questions' }));
    expect(screen.getByText("Added 'Exam practice' — scheduled for your next study day")).toBeVisible();
    act(() => vi.advanceTimersByTime(5100));
    expect(screen.queryByText(/scheduled for your next study day/)).not.toBeInTheDocument();
  });

  it('Check 1 & Check 4: creates everyday reading habit on Today, checks off Monday, reloads, fixes past day on Habit history via keyboard, and leaves Today with zero credit', async () => {
    const firstRender = mountApp('/');

    // Today's study session remains accessible right above Habits
    expect(screen.getByRole('region', { name: 'Next Study Session' })).toBeInTheDocument();

    // Open Add Habit dialog as guest
    fireEvent.click(screen.getByRole('button', { name: '+ Add habit' }));
    const dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /Read beyond the syllabus/i }));
    fireEvent.click(within(dialog).getByRole('button', { name: /^Custom days$/i }));
    fireEvent.click(within(dialog).getByRole('button', { name: /Every evening \(All 7 days\)/i }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save Habit' }));

    // Also add 10-question all-exam habit started today (Monday 2026-12-07)
    fireEvent.click(screen.getByRole('button', { name: '+ Add habit' }));
    const dialog2 = screen.getByRole('dialog');
    fireEvent.click(within(dialog2).getByRole('button', { name: /Exam practice/i }));
    fireEvent.change(within(dialog2).getByLabelText(/Daily Target/i), { target: { value: '10' } });
    fireEvent.click(within(dialog2).getByRole('button', { name: 'Save Habit' }));

    // Check off Read beyond the syllabus on Monday
    const habitsCard = screen.getByRole('region', { name: 'Habits' });
    fireEvent.click(within(habitsCard).getByRole('button', { name: 'Check off' }));
    expect(within(habitsCard).getByText('1/1 · Checked off')).toBeInTheDocument();

    // Unmount before cold-start reload Today -> verify Monday check-in and study session card persist
    firstRender.unmount();
    const { storageAdapter: reloadedStorage, renderResult } = await coldStartReloadApp('/');
    expect(screen.getByRole('region', { name: 'Next Study Session' })).toBeInTheDocument();
    expect(screen.getByText('1/1 · Checked off')).toBeInTheDocument();

    // Now test late-entry correction on Tuesday 2026-12-08
    // First log 6 GATE questions on Monday 2026-12-07 and undo Monday reading so Monday shows 6/10 Partial and No check-in on Tuesday
    reloadedStorage.addOutsidePracticeLog({
      exam: 'gate-ec',
      stage: '',
      label: 'Monday GATE 6Q',
      date: '2026-12-07',
      type: 'Questions',
      count: 6,
    });
    const readHabit = [...reloadedStorage.getTrackWorkspaceState().habits.values()].find(
      (h) => h.title === 'Read beyond the syllabus',
    )!;
    reloadedStorage.setHabitCheckin(readHabit.id, '2026-12-07', false);

    renderResult.unmount();
    vi.setSystemTime(new Date('2026-12-08T10:00:00.000Z'));

    const { renderResult: tueRender } = await coldStartReloadApp('/');
    expect(getLocalTodayDate()).toBe('2026-12-08');

    // Navigate from Today to Habit history link
    const histLink = screen.getByRole('link', { name: 'Habit history' });
    fireEvent.click(histLink);

    expect(screen.getByRole('heading', { name: /Habit History & Daily Routines/i })).toBeInTheDocument();

    // Select past Monday 2026-12-07 using keyboard-accessible recent date pill
    const mondayPill = screen.getByRole('button', { name: /Mon\s*12-07/i });
    act(() => {
      mondayPill.focus();
    });
    expect(mondayPill).toHaveFocus();
    fireEvent.click(mondayPill);

    expect(screen.getByText('6/10 · Partial')).toBeInTheDocument();
    expect(screen.getByText('No check-in')).toBeInTheDocument();

    // Enter 4 RRB questions dated Monday and check off Monday reading
    fireEvent.click(screen.getByRole('button', { name: 'Log practice for 2026-12-07' }));
    fireEvent.change(screen.getByLabelText('Exam Track (2026-12-07)'), {
      target: { value: 'rrb-je' },
    });
    fireEvent.change(screen.getByLabelText('Questions Attempted'), { target: { value: '4' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save 2026-12-07 practice' }));

    fireEvent.click(screen.getByRole('button', { name: 'Check off for 2026-12-07' }));

    tueRender.unmount();
    const { storageAdapter: postReloadStorage, renderResult: postRender } =
      await coldStartReloadApp('/tracker?tab=habits');
    const finalWs = postReloadStorage.getTrackWorkspaceState();
    const qHabitFinal = [...finalWs.habits.values()].find((h) => h.title === 'Exam practice')!;
    const readHabitFinal = [...finalWs.habits.values()].find(
      (h) => h.title === 'Read beyond the syllabus',
    )!;

    expect(evaluateHabitDay(qHabitFinal, finalWs, '2026-12-07').statusLabel).toBe(
      '10/10 · Complete',
    );
    expect(evaluateHabitDay(readHabitFinal, finalWs, '2026-12-07').statusLabel).toBe(
      '1/1 · Checked off',
    );
    // Tuesday gets zero credit from Monday's late entries
    expect(evaluateHabitDay(qHabitFinal, finalWs, '2026-12-08').recorded).toBe(0);
    expect(evaluateHabitDay(readHabitFinal, finalWs, '2026-12-08').recorded).toBe(0);
    postRender.unmount();
  });

  it('Check 5 & Check 2: shows Progressive Overload controls after 4/5 scheduled days, accepts 6 for next due day, and preserves custom vs study-plan schedule changes', async () => {
    vi.setSystemTime(new Date('2026-12-04T12:00:00.000Z'));
    const { renderResult: r1 } = await coldStartReloadApp('/');

    // Create 5-question practice habit starting Monday 2026-11-30
    fireEvent.click(screen.getByRole('button', { name: '+ Add habit' }));
    const dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /Exam practice/i }));
    fireEvent.change(within(dialog).getByLabelText('Start date:'), {
      target: { value: '2026-11-30' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save Habit' }));

    r1.unmount();

    const { storageAdapter, renderResult: rSeed } = await coldStartReloadApp('/');
    rSeed.unmount();
    for (const [d, count] of [
      ['2026-11-30', 5],
      ['2026-12-01', 5],
      ['2026-12-02', 3],
      ['2026-12-03', 5],
      ['2026-12-04', 5],
    ] as const) {
      storageAdapter.addOutsidePracticeLog({
        exam: 'gate-ec',
        stage: '',
        label: `Practice ${d}`,
        date: d,
        type: 'Questions',
        count,
      });
    }

    const { renderResult: r2 } = await coldStartReloadApp('/');
    expect(screen.getByText(/4 of last 5 scheduled days met\./i)).toBeInTheDocument();
    const acceptBtn = screen.getByRole('button', { name: 'Accept 6 for 2026-12-07' });
    fireEvent.click(acceptBtn);

    // Suggestion resolves once accepted for next due date
    expect(screen.queryByText(/4 of last 5 scheduled days met\./i)).not.toBeInTheDocument();

    const { storageAdapter: wsStorage, renderResult: planRender } =
      await coldStartReloadApp('/tracker?tab=plan');
    const habit = [...wsStorage.getTrackWorkspaceState().habits.values()][0]!;
    expect(evaluateHabitDay(habit, wsStorage.getTrackWorkspaceState(), '2026-12-04').targetValue).toBe(5);
    expect(evaluateHabitDay(habit, wsStorage.getTrackWorkspaceState(), '2026-12-07').targetValue).toBe(6);

    r2.unmount();

    // Swap Friday (0 min) -> Saturday (60 min) effective next week
    fireEvent.change(screen.getByLabelText('Fri (min)'), { target: { value: '0' } });
    fireEvent.change(screen.getByLabelText('Sat (min)'), { target: { value: '60' } });
    fireEvent.change(screen.getByLabelText('Apply study-day changes from'), {
      target: { value: '2026-12-07' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save Availability' }));
    expect(screen.getByRole('status')).toHaveTextContent(/2026-12-07/);

    const wsAfterSwap = wsStorage.getTrackWorkspaceState();
    const swHabit = [...wsAfterSwap.habits.values()][0]!;
    expect(evaluateHabitDay(swHabit, wsAfterSwap, '2026-12-04').due).toBe(true);
    expect(evaluateHabitDay(swHabit, wsAfterSwap, '2026-12-11').due).toBe(false);
    expect(evaluateHabitDay(swHabit, wsAfterSwap, '2026-12-12').due).toBe(true);

    planRender.unmount();
  });

  it('Check 6 (7-track practice logger): Habit history lets a student log dated practice under any of the 7 exam tracks', async () => {
    const { renderResult } = await coldStartReloadApp('/tracker?tab=habits');
    fireEvent.click(screen.getByRole('button', { name: '+ Add habit' }));
    const dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /Exam practice/i }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save Habit' }));

    fireEvent.click(screen.getByRole('button', { name: 'Log practice for 2026-12-07' }));
    const select = screen.getByLabelText('Exam Track (2026-12-07)');
    const optionValues = Array.from((select as HTMLSelectElement).options).map((o) => o.value);
    expect(optionValues).toEqual([
      'gate-ec',
      'rrb-je',
      'upsc-ese',
      'ssc-telecom',
      'isro-sc',
      'drdo-b',
      'barc',
    ]);
    renderResult.unmount();
  });
});
