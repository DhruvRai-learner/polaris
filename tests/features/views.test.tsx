import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { storageAdapter } from '@/data/storage/storage-adapter';
import { CountdownView } from '@/features/countdown/CountdownView';
import { SkillsView } from '@/features/skills/SkillsView';
import { FocusView } from '@/features/focus/FocusView';
import { PracticeView } from '@/features/practice/PracticeView';

describe('Feature Views Integration', () => {
  beforeEach(() => {
    storageAdapter.deleteAccountData();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('CountdownView', () => {
    it('renders target countdown and days remaining cleanly', () => {
      render(
        <BrowserRouter>
          <CountdownView />
        </BrowserRouter>
      );

      expect(screen.getByText('Today')).toBeInTheDocument();
      expect(screen.getByText(/GATE EC 2027/i)).toBeInTheDocument();
      expect(screen.getByRole('region', { name: 'Exam countdown' })).toBeInTheDocument();
      expect(screen.getByText('Daily Pace')).toBeInTheDocument();
      expect(screen.getByText(/Open mission checklist/i)).toBeInTheDocument();
    });

    it('allows toggling target date edit form', () => {
      render(
        <BrowserRouter>
          <CountdownView />
        </BrowserRouter>
      );

      const editBtn = screen.getByRole('button', { name: /Edit Target Date/i });
      fireEvent.click(editBtn);

      expect(screen.getByText(/Target Date Settings/i)).toBeInTheDocument();
      expect(screen.getByLabelText(/Official Window Start Date/i)).toBeInTheDocument();
    });

    it('validates #target-date inline with FieldError and clears error on valid date', () => {
      render(
        <BrowserRouter>
          <CountdownView />
        </BrowserRouter>
      );

      fireEvent.click(screen.getByRole('button', { name: /Edit Target Date/i }));
      const targetInput = screen.getByLabelText(/Official Window Start Date/i) as HTMLInputElement;
      fireEvent.change(targetInput, { target: { value: '' } });
      fireEvent.click(screen.getByRole('button', { name: /Save Target/i }));

      expect(targetInput).toHaveAttribute('aria-invalid', 'true');
      const errId = targetInput.getAttribute('aria-describedby');
      expect(errId).toBeTruthy();
      expect(document.getElementById(errId!)).toHaveTextContent(/Official window start date is required/i);

      fireEvent.change(targetInput, { target: { value: '2027-02-06' } });
      expect(targetInput).not.toHaveAttribute('aria-invalid', 'true');
      fireEvent.click(screen.getByRole('button', { name: /Save Target/i }));
      expect(screen.queryByLabelText(/Official Window Start Date/i)).toBeNull();
    });
  });

  describe('SkillsView', () => {
    it('renders all 6 rolling-window skills at level 1 with no infinite loop', () => {
      render(<SkillsView />);

      expect(screen.getByText('Skills')).toBeInTheDocument();
      expect(screen.getByText('Intelligence')).toBeInTheDocument();
      expect(screen.getByText('Time Management')).toBeInTheDocument();
      expect(screen.getByText('Self-discipline')).toBeInTheDocument();
      expect(screen.getByText('Curiosity')).toBeInTheDocument();
      expect(screen.getByText('Focus')).toBeInTheDocument();
      expect(screen.getByText('Resilience')).toBeInTheDocument();

      // Check level badges (all level 1)
      const levelBadges = screen.getAllByText(/Lvl 1/i);
      expect(levelBadges.length).toBe(6);
    });

    it('formats recent activity kinds in sentence case', () => {
      storageAdapter.appendEvent({
        id: 'ev-sc-1',
        kind: 'study_day',
        at: '2026-11-28T10:00:00.000Z',
        payload: {},
      });
      storageAdapter.appendEvent({
        id: 'ev-sc-2',
        kind: 'run_finished',
        at: '2026-11-28T10:05:00.000Z',
        payload: { outcome: 'beat' },
      });
      storageAdapter.appendEvent({
        id: 'ev-sc-3',
        kind: 'run_started',
        at: '2026-11-28T10:10:00.000Z',
        payload: {},
      });
      storageAdapter.appendEvent({
        id: 'ev-sc-4',
        kind: 'question_answered',
        at: '2026-11-28T10:15:00.000Z',
        payload: { correct: true },
      });
      storageAdapter.appendEvent({
        id: 'ev-sc-5',
        kind: 'mistake_retried',
        at: '2026-11-28T10:20:00.000Z',
        payload: {},
      });

      render(<SkillsView />);

      expect(screen.getByText('Study day')).toBeInTheDocument();
      expect(screen.getByText('Run finished')).toBeInTheDocument();
      expect(screen.getByText('Run started')).toBeInTheDocument();
      expect(screen.getByText('Question answered')).toBeInTheDocument();
      expect(screen.getByText('Mistake retried')).toBeInTheDocument();
      expect(screen.queryByText('STUDY DAY')).toBeNull();
    });
  });

  describe('FocusView', () => {
    it('renders free task launcher when no run is active', () => {
      render(<FocusView />);

      expect(screen.getByText(/Start a Free Study Task/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Start Focus Session/i })).toBeInTheDocument();
    });

    it('starts a run, formats tabular numerals and plain language line, and ticking does not mutate finishedAt', () => {
      render(<FocusView />);

      const startBtn = screen.getByRole('button', { name: /Start Focus Session \(25 min\)/i });
      fireEvent.click(startBtn);

      // Should now show active session
      expect(screen.getByText(/Active Session/i)).toBeInTheDocument();
      expect(screen.getByText(/25 min left/i)).toBeInTheDocument();

      // Run is active
      const run = storageAdapter.getActiveRun();
      expect(run).not.toBeNull();
      expect(run?.finishedAt).toBeUndefined();

      // Advance time by 5 minutes
      act(() => {
        vi.advanceTimersByTime(5 * 60 * 1000);
      });

      // Session remains active and updates time
      expect(screen.getByText(/20 min left/i)).toBeInTheDocument();
      expect(storageAdapter.getActiveRun()?.finishedAt).toBeUndefined();
    });

    it('study checklist toggling updates run without terminating it', () => {
      // Start a mission run
      storageAdapter.startRun({
        id: 'run-mission-test',
        kind: 'mission',
        topicId: 'networks-kcl-kvl-theorems',
        startedAt: new Date().toISOString(),
        deadlineAt: new Date(Date.now() + 60 * 60_000).toISOString(),
        limitMinutes: 60,
        awayMs: 0,
        studyChecklist: {},
      });

      render(<FocusView />);

      expect(screen.getByText(/Mission checklist/i)).toBeInTheDocument();

      // Click the first study step checkbox
      const checkboxes = screen.getAllByRole('checkbox');
      expect(checkboxes.length).toBeGreaterThan(0);

      fireEvent.click(checkboxes[0]!);

      // Verify that active run is STILL ACTIVE and was NOT finished
      const active = storageAdapter.getActiveRun();
      expect(active).not.toBeNull();
      expect(active?.finishedAt).toBeUndefined();
      expect(active?.studyChecklist?.[0]).toBe(true);
    });

    it('offers to mark topic as Mastered upon passing test score', () => {
      storageAdapter.startRun({
        id: 'run-mission-pass',
        kind: 'mission',
        topicId: 'networks-kcl-kvl-theorems',
        startedAt: new Date().toISOString(),
        deadlineAt: new Date(Date.now() + 60 * 60_000).toISOString(),
        limitMinutes: 60,
        awayMs: 0,
        studyChecklist: {},
      });

      render(<FocusView />);

      // Check all checkboxes
      const checkboxes = screen.getAllByRole('checkbox');
      for (const cb of checkboxes) {
        fireEvent.click(cb);
      }

      // Finish session
      const finishBtn = screen.getByRole('button', { name: /Finish and Score Session/i });
      fireEvent.click(finishBtn);

      // Verify "Mission Test Passed!" dialog appears
      expect(screen.getByText(/Mission Test Passed!/i)).toBeInTheDocument();
      expect(screen.getByText(/Would you like to mark this topic as Mastered/i)).toBeInTheDocument();

      // Student decides: Click "Mark as Mastered"
      const markMasteredBtn = screen.getByRole('button', { name: /Mark as Mastered/i });
      fireEvent.click(markMasteredBtn);

      // Topic status is now mastered in repository
      const progress = storageAdapter.getProgress('networks-kcl-kvl-theorems');
      expect(progress?.status).toBe('mastered');
    });

    it('displays timer resumed notice when run was started previously', () => {
      // Simulate run started 10 minutes ago
      storageAdapter.startRun({
        id: 'run-reload-test',
        kind: 'free',
        taskLabel: 'Reload Task',
        startedAt: new Date(Date.now() - 10 * 60_000).toISOString(),
        deadlineAt: new Date(Date.now() + 50 * 60_000).toISOString(),
        limitMinutes: 60,
        awayMs: 0,
      });

      render(<FocusView />);

      expect(screen.getByText(/Resumed active timer/i)).toBeInTheDocument();
      expect(screen.getByText(/Your study progress is saved on this device/i)).toBeInTheDocument();
    });

    it('does not open Mission Test Passed dialog when study steps are unchecked even with passing score', () => {
      storageAdapter.updateProgress('networks-kcl-kvl-theorems', { status: 'in-progress' });
      storageAdapter.startRun({
        id: 'run-mission-unchecked',
        kind: 'mission',
        topicId: 'networks-kcl-kvl-theorems',
        startedAt: new Date().toISOString(),
        deadlineAt: new Date(Date.now() + 60 * 60_000).toISOString(),
        limitMinutes: 60,
        awayMs: 0,
        studyChecklist: {},
      });

      render(<FocusView />);

      // Default score is 75 (>= passPercent), leave all checkboxes unchecked
      const finishBtn = screen.getByRole('button', { name: /Finish and Score Session/i });
      fireEvent.click(finishBtn);

      expect(screen.queryByRole('dialog', { name: /Mission Test Passed!/i })).toBeNull();
      expect(storageAdapter.getRuns()[0]?.credit).toBe('none');
      expect(storageAdapter.getProgress('networks-kcl-kvl-theorems')?.status).toBe('in-progress');
    });

    it('validates #task-minutes and #test-score-input inline with FieldError', () => {
      const { unmount } = render(<FocusView />);

      const minutesInput = screen.getByLabelText(/Target Time Limit \(Minutes\)/i) as HTMLInputElement;
      fireEvent.change(minutesInput, { target: { value: '2' } });
      fireEvent.click(screen.getByRole('button', { name: /Start Focus Session/i }));

      expect(minutesInput).toHaveAttribute('aria-invalid', 'true');
      const minErrId = minutesInput.getAttribute('aria-describedby');
      expect(minErrId).toBeTruthy();
      expect(document.getElementById(minErrId!)).toHaveTextContent(/5 and 240/i);
      expect(storageAdapter.getActiveRun()).toBeNull();

      fireEvent.change(minutesInput, { target: { value: '30' } });
      expect(minutesInput).not.toHaveAttribute('aria-invalid', 'true');
      unmount();

      // Now test #test-score-input during an active mission run
      storageAdapter.startRun({
        id: 'run-mission-score-val',
        kind: 'mission',
        topicId: 'networks-kcl-kvl-theorems',
        startedAt: new Date().toISOString(),
        deadlineAt: new Date(Date.now() + 60 * 60_000).toISOString(),
        limitMinutes: 60,
        awayMs: 0,
        studyChecklist: {},
      });

      render(<FocusView />);
      const scoreInput = screen.getByLabelText(/Short Test Score Percent/i) as HTMLInputElement;
      fireEvent.change(scoreInput, { target: { value: '150' } });
      fireEvent.click(screen.getByRole('button', { name: /Finish and Score Session/i }));

      expect(scoreInput).toHaveAttribute('aria-invalid', 'true');
      const scoreErrId = scoreInput.getAttribute('aria-describedby');
      expect(scoreErrId).toBeTruthy();
      expect(document.getElementById(scoreErrId!)).toHaveTextContent(/0 and 100/i);
      expect(storageAdapter.getActiveRun()).not.toBeNull();

      fireEvent.change(scoreInput, { target: { value: '80' } });
      expect(scoreInput).not.toHaveAttribute('aria-invalid', 'true');
    });
  });

  describe('PracticeView', () => {
    it('renders CBT shortcut legend and questions palette', () => {
      render(<PracticeView />);

      expect(screen.getByText(/PYQ Practice/i)).toBeInTheDocument();
      expect(screen.getByText(/CBT Exam Speed Shortcuts:/i)).toBeInTheDocument();
      expect(screen.getByText(/All Questions \(\d+\)/i)).toBeInTheDocument();
      expect(screen.getByText(/Retry Mistakes \(\d+\)/i)).toBeInTheDocument();
    });

    it('supports CBT keyboard shortcuts to select option and mark review', () => {
      render(<PracticeView />);

      // Press '1' to select option A (label A)
      fireEvent.keyDown(window, { key: '1' });

      // Press 'm' to mark for review
      fireEvent.keyDown(window, { key: 'm' });
      expect(screen.getByText('★ Marked for Review')).toBeInTheDocument();

      // Press 'n' to go to next question
      fireEvent.keyDown(window, { key: 'n' });
      expect(screen.getByText(/Question 2/i)).toBeInTheDocument();

      // Press 'p' to go to previous question
      fireEvent.keyDown(window, { key: 'p' });
      expect(screen.getByText(/Question 1/i)).toBeInTheDocument();
    });

    it('toggles Mistakes Queue and shows empty state when no mistakes recorded', () => {
      render(<PracticeView />);

      const mistakesBtn = screen.getByText(/Retry Mistakes \(\d+\)/i);
      fireEvent.click(mistakesBtn);

      expect(screen.getByText(/No Missed Questions in Queue/i)).toBeInTheDocument();
    });
  });
});
