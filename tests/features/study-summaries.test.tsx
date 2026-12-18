import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { storageAdapter } from '@/data/storage/storage-adapter';
import { HabitWeek } from '@/features/habits/HabitWeek';
import { countTopicProgress, StudyMetrics } from '@/ui/StudyMetrics';
import { contentLoader } from '@/data/content/loader';

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-08T12:00:00'));
  storageAdapter.deleteAccountData();
});
afterEach(() => { vi.useRealTimers(); });

it('reports the scheduled share for each date and distinguishes upcoming and unscheduled days', () => {
  const monday = '2026-12-07';
  for (const title of ['Read', 'Recall']) {
    storageAdapter.createHabit({ title, habitKind: 'manual', startedDate: monday,
      scheduleMode: 'custom', customWeekdays: [1, 2, 4] });
  }
  const habit = [...storageAdapter.getTrackWorkspaceState().habits.values()][0]!;
  storageAdapter.setHabitCheckin(habit.id, monday, true);
  const select = vi.fn();
  render(<HabitWeek today="2026-12-08" selectedDate="2026-12-08"
    workspace={storageAdapter.getTrackWorkspaceState()} onSelect={select} />);
  const days = screen.getAllByRole('listitem');
  expect(days).toHaveLength(7);
  expect(days[0]).toHaveTextContent('Rest');
  expect(days[1]).toHaveTextContent('50%');
  expect(days[2]).toHaveTextContent('0%');
  expect(days[2]!.querySelector('time')).toHaveAttribute('aria-current', 'date');
  expect(within(days[4]!).getByRole('button')).toBeDisabled();
  expect(days[4]).toHaveTextContent('Due');
  fireEvent.click(within(days[1]!).getByRole('button', {name: /1 of 2 complete/}));
  expect(select).toHaveBeenCalledWith(monday);
});

it('uses actual topic totals, the active mistake queue and the target date for the four metrics', () => {
  const topics = contentLoader.getSyllabus('gate-ece')!.topics.slice(0, 2);
  storageAdapter.updateProgress(topics[0]!.id, { status: 'mastered', lecturesDone: 1 });
  storageAdapter.recordMistake('q1');
  storageAdapter.recordMistake('q1');
  const counts = countTopicProgress(topics, storageAdapter.getAllProgress());
  expect(counts.mastered).toBe(1);
  const { rerender } = render(<StudyMetrics counts={counts} remainingDays={2}
    mistakeCount={storageAdapter.getMissedQuestionIds().length} />);
  expect(screen.getAllByRole('term')).toHaveLength(4);
  expect(screen.getByText('Syllabus Mastery').nextElementSibling).toHaveTextContent('1 / 2 topics');
  expect(screen.getByText('Mistake Queue').nextElementSibling).toHaveTextContent('1 question');
  expect(screen.getByText('Daily Pace').nextElementSibling).toHaveTextContent(
    ((counts.lectures - counts.lecturesDone) / 2).toFixed(2)
  );
  rerender(<StudyMetrics counts={counts} remainingDays={null} mistakeCount={0} />);
  expect(screen.getByText('Days Remaining').nextElementSibling).toHaveTextContent('Unset');
  expect(screen.getByText('Daily Pace').nextElementSibling).toHaveTextContent('Unavailable');
});
