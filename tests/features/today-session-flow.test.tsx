import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { getExamTracksCatalog } from '@/data/content/exam-tracks-catalog';
import { storageAdapter } from '@/data/storage/storage-adapter';
import { getTopicsForTrack } from '@/domain/exam-tracks';
import { CountdownView } from '@/features/countdown/CountdownView';
import { MissionsView } from '@/features/missions/MissionsView';
import { FocusView } from '@/features/focus/FocusView';
import { StudyPlanPanel } from '@/features/tracker/StudyPlanPanel';

describe('Check 3: Today Decision Engine, Draft->Confirm Schedule & Session Logging', () => {
  beforeEach(() => {
    localStorage.clear();
    storageAdapter.deleteAccountData();
    storageAdapter.setTrackSelected('gate-ec', true);
    storageAdapter.setTrackSelected('rrb-je', true);
  });

  it('creates milestones & weekly availability, previews draft, confirms bookings, and logs a suggested session ONCE across reloads', async () => {
    const catalog = getExamTracksCatalog();

    // 1. Configure planner: add upcoming RRB mock before GATE, confirm draft schedule
    const { unmount: unmountPlan } = render(
      <MemoryRouter>
        <StudyPlanPanel defaultExamDate={null} topicNames={['Number systems and Boolean algebra']} />
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText(/Milestone Exam/i), {
      target: { value: 'rrb-je' },
    });
    fireEvent.change(screen.getByLabelText(/Milestone Kind/i), {
      target: { value: 'mock' },
    });
    fireEvent.change(screen.getByLabelText(/Milestone Label/i), {
      target: { value: 'RRB JE Saturday CBT Mock' },
    });
    fireEvent.change(screen.getByLabelText(/Milestone Date/i), {
      target: { value: '2027-01-15' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Add Milestone/i }));

    expect(screen.getAllByText(/RRB JE Saturday CBT Mock/i).length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByRole('button', { name: /Save Availability/i }));
    fireEvent.click(screen.getByRole('button', { name: /Preview Schedule Draft/i }));
    fireEvent.click(screen.getByRole('button', { name: /Confirm Draft Schedule/i }));

    expect(storageAdapter.getTrackWorkspaceState().bookings.some((b) => b.status === 'confirmed')).toBe(true);
    unmountPlan();

    // Verify Today displays the confirmed milestone booking first
    const { unmount: unmountConfirmedToday } = render(
      <MemoryRouter>
        <CountdownView />
      </MemoryRouter>,
    );
    const confirmedCard = screen.getByRole('region', { name: /Next Study Session/i });
    expect(within(confirmedCard).getByText(/RRB JE Saturday CBT Mock/i)).toBeInTheDocument();
    unmountConfirmedToday();

    // 2. Open-slot shared-topic flow: reset cleanly with GATE EC + RRB JE & only 'boolean' unfinished
    localStorage.clear();
    storageAdapter.deleteAccountData();
    storageAdapter.setTrackSelected('gate-ec', true);
    storageAdapter.setTrackSelected('rrb-je', true);

    const ws = storageAdapter.getTrackWorkspaceState();
    const activeTopicIds = [...ws.topics.keys()].filter((id) => id !== 'boolean');
    for (const tid of activeTopicIds) {
      storageAdapter.setSharedTopicState(tid, 'Studied');
    }

    const { unmount: unmountToday1 } = render(
      <MemoryRouter>
        <Routes>
          <Route path="/" element={<CountdownView />} />
          <Route path="/missions" element={<MissionsView />} />
          <Route path="/focus" element={<div>Focus opened</div>} />
        </Routes>
      </MemoryRouter>,
    );

    const sessionCard = screen.getByRole('region', { name: /Next Study Session/i });
    const missionLink = within(sessionCard).getByRole('link', { name: /Open mission checklist/i });
    expect(missionLink).toHaveAttribute('href', '/missions?topicId=digital-boolean-algebra-kmaps');

    // Start suggested session from Today
    fireEvent.click(missionLink);
    fireEvent.click(screen.getByRole('button', { name: /Accept Mission and Start Timer/i }));
    await waitFor(() => expect(screen.getByText('Focus opened')).toBeInTheDocument());
    unmountToday1();

    const activeRun = storageAdapter.getActiveRun();
    expect(activeRun?.sharedTopicId).toBe('boolean');

    // 3. Complete session in FocusView
    const { unmount: unmountFocus } = render(
      <MemoryRouter>
        <FocusView />
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText(/Logged Minutes/i), {
      target: { value: '45' },
    });
    fireEvent.change(screen.getByLabelText(/Shared Topic Progress/i), {
      target: { value: 'Studying' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Finish and Score Session/i }));
    unmountFocus();

    // Verify shared topic carried into BOTH GATE EC and RRB JE checklists
    const afterFinish = storageAdapter.getTrackWorkspaceState();
    expect(afterFinish.studyStates.get('boolean')).toBe('Studying');
    expect(
      getTopicsForTrack(catalog, afterFinish, 'gate-ec').some((t) => t.id === 'boolean'),
    ).toBe(true);
    expect(
      getTopicsForTrack(catalog, afterFinish, 'rrb-je').some((t) => t.id === 'boolean'),
    ).toBe(true);
    expect(afterFinish.studySessions).toHaveLength(1);
    expect(afterFinish.studySessions[0]?.minutes).toBe(45);

    // 4. Reload simulation & idempotency: re-completing the same runId must NOT duplicate minutes
    storageAdapter.completeStudySession({
      date: afterFinish.studySessions[0]!.date,
      minutes: 45,
      label: afterFinish.studySessions[0]!.label,
      topicId: 'boolean',
      runId: activeRun!.id,
    });

    const { unmount: unmountToday2 } = render(
      <MemoryRouter>
        <CountdownView />
      </MemoryRouter>,
    );
    const updatedState = storageAdapter.getTrackWorkspaceState();
    expect(updatedState.studySessions).toHaveLength(1);
    expect(screen.getByRole('region', { name: 'Weekly study activity' })).toHaveTextContent('45 min logged');
    unmountToday2();
  });
});
