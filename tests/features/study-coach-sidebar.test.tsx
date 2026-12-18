import { describe, expect, it, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { storageAdapter, StorageAdapter } from '@/data/storage/storage-adapter';
import { getLocalTodayDate } from '@/domain/days-remaining';
import { weekdayOfIsoDate } from '@/domain/study-planner';
import type { QuestionFlag, TodaySessionRecommendation, WeekdayIndex } from '@/domain/types';
import { StudyCoachSidebar } from '@/features/study-coach/StudyCoachSidebar';
import { buildLocalStudyPlan } from '@/features/study-coach/study-coach-planner';

const recommendation: TodaySessionRecommendation = {
  date: '2026-12-07',
  plannedMinutes: 40,
  reasonKind: 'single-exam-topic',
  title: 'GATE EC: Network Theory',
  subtitle: 'Next unfinished topic in GATE EC',
  ctaLabel: 'Start Session',
  exam: 'gate-ec',
  topicId: 'networks',
};

const flaggedQuestion: QuestionFlag = {
  id: 'flag-1',
  at: '2026-12-06T09:00:00.000Z',
  sourceKind: 'outside-practice',
  sourceId: 'practice-1',
  sourceLabel: 'Q7 Thevenin equivalent',
  exam: 'gate-ec',
  topic: 'network-theory',
  questionRef: 'Q7',
  reviewed: false,
  retryRecordIds: [],
};

function CurrentRoute() {
  const { pathname } = useLocation();
  return <output aria-label="Current route">{pathname}</output>;
}

function renderCoach() {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <StudyCoachSidebar />
      <CurrentRoute />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  localStorage.clear();
  storageAdapter.deleteAccountData();
  storageAdapter.setTrackSelected('gate-ec', true);
});

describe('local study slot plans', () => {
  it.each([5, 15, 40, 95, 240])('uses exactly %i minutes for a plan with a flagged question', (minutes) => {
    const tasks = buildLocalStudyPlan(minutes, recommendation, flaggedQuestion);
    expect(tasks.reduce((total, task) => total + task.minutes, 0)).toBe(minutes);
    expect(tasks.every((task) => task.minutes > 0)).toBe(true);
    expect(tasks[0]?.label).toBe('Retry Q7 Thevenin equivalent');
  });

  it('allocates study, practice, and recall when the mistake queue is empty', () => {
    const tasks = buildLocalStudyPlan(40, recommendation);
    expect(tasks.map((task) => task.kind)).toEqual(['study', 'practice', 'recall']);
    expect(tasks.reduce((total, task) => total + task.minutes, 0)).toBe(40);
  });

  it('confirms a forty-minute plan in Today and starts Focus against that same booking', () => {
    const today = getLocalTodayDate();
    const availability = Object.fromEntries(
      Array.from({ length: 7 }, (_, day) => [day, day === weekdayOfIsoDate(today) ? 40 : 0]),
    ) as Record<WeekdayIndex, number>;
    storageAdapter.setWeeklyAvailability(availability, today);
    storageAdapter.addQuestionFlag({
      sourceKind: 'outside-practice',
      sourceId: 'practice-1',
      sourceLabel: 'Q7 Thevenin equivalent',
      exam: 'gate-ec',
      topic: 'network-theory',
      questionRef: 'Q7',
    });

    const { unmount } = renderCoach();
    fireEvent.click(screen.getByRole('button', { name: 'Open study guide' }));
    expect(screen.getByText(/flagged question ready to revisit/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Plan a study slot' }));
    expect(screen.getByLabelText('Minutes available today')).toHaveValue(40);
    expect(screen.getByText('Plan total').parentElement).toHaveTextContent('40 min');
    expect(screen.getByText('Retry Q7 Thevenin equivalent')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Add plan to Today' }));

    const savedBooking = storageAdapter.getTrackWorkspaceState().bookings.find(
      (booking) => booking.date === today && booking.status === 'confirmed',
    );
    expect(savedBooking).toMatchObject({ plannedMinutes: 40, flagId: expect.any(String) });
    expect(screen.getByText(/Plan added to Today/)).toBeInTheDocument();
    unmount();

    renderCoach();
    fireEvent.click(screen.getByRole('button', { name: 'Open study guide' }));
    fireEvent.click(screen.getByRole('button', { name: 'Plan a study slot' }));
    fireEvent.click(screen.getByRole('button', { name: 'Start Focus' }));

    const activeRun = storageAdapter.getActiveRun();
    expect(activeRun).toMatchObject({
      kind: 'free',
      limitMinutes: 40,
      bookingId: savedBooking?.id,
      flagId: savedBooking?.flagId,
    });
    expect(screen.getByLabelText('Current route')).toHaveTextContent('/focus');
    expect(storageAdapter.getTrackWorkspaceState().bookings.filter((booking) => booking.date === today))
      .toHaveLength(1);
  });

  it('attaches the reviewed task list to an existing booking and restores the exact list after a reload', () => {
    const date = getLocalTodayDate();
    storageAdapter.confirmStudyScheduleDraft([{
      id: 'existing-slot', at: new Date().toISOString(), date, plannedMinutes: 41,
      label: 'Review control systems', reasonKind: 'single-exam-topic', status: 'confirmed',
    }]);
    const { unmount } = renderCoach();
    fireEvent.click(screen.getByRole('button', { name: 'Open study guide' }));
    fireEvent.click(screen.getByRole('button', { name: 'Plan a study slot' }));
    expect(screen.getByLabelText('Minutes available today')).toHaveValue(41);
    const confirm = screen.getByRole('button', { name: 'Add plan to Today' });
    fireEvent.click(confirm);
    fireEvent.click(confirm);
    const [booking] = new StorageAdapter().getTrackWorkspaceState().bookings;
    expect(booking?.id).toBe('existing-slot');
    expect(booking?.tasks?.map((task) => task.kind)).toEqual(['study', 'practice', 'recall']);
    expect(booking?.tasks?.reduce((sum, task) => sum + task.minutes, 0)).toBe(41);
    expect(storageAdapter.getActiveRun()).toBeNull();
    unmount();
    const session = { date, minutes: 39, label: 'Review', bookingId: 'existing-slot', runId: 'one-run' };
    storageAdapter.completeStudySession(session);
    storageAdapter.completeStudySession(session);
    const restored = new StorageAdapter().getTrackWorkspaceState();
    expect(restored.studySessions).toHaveLength(1);
    expect(restored.bookings).toHaveLength(1);
    expect(restored.bookings[0]).toMatchObject({ status: 'completed', loggedMinutes: 39 });
  });

  it('asks for a duration on a rest day and does not invent availability', () => {
    const { container } = renderCoach();
    fireEvent.click(screen.getByRole('button', { name: 'Open study guide' }));
    fireEvent.click(screen.getByRole('button', { name: 'Plan a study slot' }));
    expect(screen.getByText(/enter the time you have/i)).toBeInTheDocument();
    expect(container.querySelector('.study-coach-plan-list')).toBeEmptyDOMElement();
    expect(screen.getByRole('button', { name: 'Add plan to Today' })).toBeDisabled();

    fireEvent.change(screen.getByLabelText('Minutes available today'), { target: { value: '40' } });
    expect(screen.getByText('Plan total').parentElement).toHaveTextContent('40 min');
  });

  it('minimizes the dock and returns keyboard focus to the launcher', () => {
    renderCoach();
    const launcher = screen.getByRole('button', { name: 'Open study guide' });
    fireEvent.click(launcher);
    expect(screen.getByRole('dialog', { name: 'Study guide' })).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Study guide' })).toHaveFocus();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Study guide' })).not.toBeInTheDocument();
    expect(launcher).toHaveFocus();
  });
});
