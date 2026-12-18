import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { storageAdapter } from '@/data/storage/storage-adapter';
import { getLocalTodayDate } from '@/domain/days-remaining';
import { CountdownView } from '@/features/countdown/CountdownView';
import { StudyWeek } from '@/features/countdown/StudyWeek';
import { FocusView } from '@/features/focus/FocusView';

describe('Today and mission redesign', () => {
  beforeEach(() => storageAdapter.deleteAccountData());

  it('starts the confirmed booking and resumes it without creating another run', () => {
    storageAdapter.confirmStudyScheduleDraft([{ id: 'booking-40', at: new Date().toISOString(),
      date: getLocalTodayDate(), reasonKind: 'single-exam-topic', label: 'Network revision',
      status: 'draft', plannedMinutes: 40 }]);
    render(<MemoryRouter><CountdownView /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: /Start my 40-minute session/ }));
    const run = storageAdapter.getActiveRun();
    expect(run).toMatchObject({ bookingId: 'booking-40', limitMinutes: 40 });
    fireEvent.click(screen.getByRole('button', { name: /Resume session/ }));
    expect(storageAdapter.getActiveRun()?.id).toBe(run?.id);
  });

  it('separates rest, planned, unlogged and logged study without drawing placeholder bars', () => {
    storageAdapter.setWeeklyAvailability({ 0: 0, 1: 45, 2: 0, 3: 45, 4: 0, 5: 45, 6: 0 }, '2026-12-07');
    const week = () => <StudyWeek today="2026-12-09" workspace={storageAdapter.getTrackWorkspaceState()} />;
    const { container, rerender } = render(week());
    const days = screen.getAllByRole('listitem');
    expect(days[1]).toHaveTextContent('Mon0 min');
    expect(days[2]).toHaveTextContent('TueRest');
    expect(days[5]).toHaveTextContent('FriPlanned');
    expect(container.querySelectorAll('.week-bar-track span')).toHaveLength(0);
    storageAdapter.completeStudySession({ date: '2026-12-07', minutes: 18, label: 'Practice' });
    storageAdapter.completeStudySession({ date: '2026-12-07', minutes: 22, label: 'Revision' });
    storageAdapter.completeStudySession({ date: '2026-12-05', minutes: 60, label: 'Previous week' });
    rerender(week());
    expect(days[1]).toHaveTextContent('Mon40 min');
    expect(screen.getByRole('region')).toHaveTextContent('40 min logged');
    expect(container.querySelectorAll('.week-bar-track span')).toHaveLength(1);
  });

  it('recovers checked mission steps after a day, confirms a continuation and logs actual time', () => {
    storageAdapter.setSharedTopicState('boolean', 'Studied');
    const deadline = new Date(Date.now() - 26 * 3600000).toISOString();
    storageAdapter.startRun({ id: 'mission-overdue', kind: 'mission', topicId: 'digital-boolean-algebra-kmaps', sharedTopicId: 'boolean',
      startedAt: new Date(Date.now() - 27 * 3600000).toISOString(), deadlineAt: deadline,
      limitMinutes: 60, awayMs: 0, studyChecklist: { 0: true } });
    const first = render(<FocusView />);
    expect(screen.getAllByRole('checkbox')[0]).toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: 'Log time studied' }));
    expect(screen.getByLabelText('Logged Minutes')).toHaveFocus();
    fireEvent.click(screen.getByRole('button', { name: 'Plan remaining steps' }));
    expect(storageAdapter.getActiveRun()?.continuation).toBeUndefined();
    fireEvent.click(within(screen.getByRole('region', { name: 'Deadline options' }))
      .getByRole('button', { name: /Continue for/ }));
    expect(storageAdapter.getActiveRun()?.deadlineAt).toBe(deadline);
    expect(storageAdapter.getActiveRun()?.continuation?.minutes).toBeGreaterThan(0);
    first.unmount();
    render(<FocusView />);
    expect(screen.getAllByRole('checkbox')[0]).toBeChecked();
    fireEvent.change(screen.getByLabelText('Logged Minutes'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Finish and Score Session' }));
    expect(storageAdapter.getTrackWorkspaceState().studySessions).toHaveLength(0);
    fireEvent.change(screen.getByLabelText('Logged Minutes'), { target: { value: '31' } });
    fireEvent.click(screen.getByRole('button', { name: 'Finish and Score Session' }));
    expect(storageAdapter.getTrackWorkspaceState().studySessions[0]?.minutes).toBe(31);
    expect(storageAdapter.getRuns()[0]?.studyChecklist?.[0]).toBe(true);
    expect(storageAdapter.getTrackWorkspaceState().studyStates.get('boolean')).toBe('Studied');
  });
});
