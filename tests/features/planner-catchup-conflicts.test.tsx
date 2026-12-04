import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { storageAdapter } from '@/data/storage/storage-adapter';
import { StudyPlanPanel } from '@/features/tracker/StudyPlanPanel';

describe('Check 4: Missed Sessions Catch-Up & Availability Conflict Preview', () => {
  beforeEach(() => {
    localStorage.clear();
    storageAdapter.deleteAccountData();
    // Fix "today" = Tuesday 2026-12-08 (local midday avoids any DST/midnight quirks)
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 8, 12, 0, 0));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('suggests Thursday catch-up for missed Monday while keeping Tuesday mock prep, respects Decline vs Accept, and asks before moving confirmed Thursday on availability removal', () => {
    storageAdapter.setTrackSelected('gate-ec', true);
    storageAdapter.setTrackSelected('rrb-je', true);

    // Availability: Mon 60, Tue 90, Wed 0 (not free), Thu 60 (free), Fri 0, Sat 0, Sun 0
    storageAdapter.setWeeklyAvailability({
      0: 0,
      1: 60,
      2: 90,
      3: 0,
      4: 60,
      5: 0,
      6: 0,
    });

    // Completed Sunday session whose minutes MUST be preserved across availability edits
    storageAdapter.completeStudySession({
      date: '2026-12-06',
      minutes: 50,
      label: 'Sunday Completed Calculus Recap',
      topicId: 'calculus',
      exam: 'gate-ec',
    });

    // Monday confirmed session (missed vs today = Tuesday 2026-12-08)
    // Tuesday confirmed mock prep (stays booked on Tuesday!)
    storageAdapter.confirmStudyScheduleDraft([
      {
        id: 'bk-mon-missed',
        at: '2026-12-05T08:00:00.000Z',
        date: '2026-12-07',
        plannedMinutes: 60,
        reasonKind: 'shared-topic',
        label: 'Boolean Algebra Catch-Up Block',
        exam: null,
        topicId: 'boolean',
        status: 'confirmed',
      },
      {
        id: 'bk-tue-mock',
        at: '2026-12-05T08:05:00.000Z',
        date: '2026-12-08',
        plannedMinutes: 90,
        reasonKind: 'upcoming-milestone',
        label: 'RRB Mock Prep Tuesday',
        exam: 'rrb-je',
        status: 'confirmed',
      },
    ]);

    // 1. Mount planner: Thursday (2026-12-10) should appear as catch-up suggestion
    const { unmount } = render(
      <MemoryRouter>
        <StudyPlanPanel defaultExamDate={null} topicNames={[]} />
      </MemoryRouter>,
    );

    const catchUpRegion = screen.getByRole('region', { name: /Missed Session Catch-Up/i });
    expect(within(catchUpRegion).getAllByText(/2026-12-10/).length).toBeGreaterThanOrEqual(1);

    // 2. Declining leaves Monday unmoved and Tuesday mock prep untouched
    fireEvent.click(within(catchUpRegion).getByRole('button', { name: /Decline Catch-up/i }));

    let ws = storageAdapter.getTrackWorkspaceState();
    let monBooking = ws.bookings.find((b) => b.id === 'bk-mon-missed');
    let tueBooking = ws.bookings.find((b) => b.id === 'bk-tue-mock');
    expect(monBooking?.date).toBe('2026-12-07');
    expect(tueBooking?.date).toBe('2026-12-08');
    unmount();

    // 3. Seed a fresh catch-up case with a Monday missed booking and click Accept -> moves to Thursday ONCE
    localStorage.clear();
    storageAdapter.deleteAccountData();
    storageAdapter.setWeeklyAvailability({
      0: 0,
      1: 60,
      2: 90,
      3: 0,
      4: 60,
      5: 0,
      6: 0,
    });
    storageAdapter.completeStudySession({
      date: '2026-12-06',
      minutes: 50,
      label: 'Sunday Completed Calculus Recap',
      topicId: 'calculus',
      exam: 'gate-ec',
    });
    storageAdapter.confirmStudyScheduleDraft([
      {
        id: 'bk-mon-missed-2',
        at: '2026-12-05T08:00:00.000Z',
        date: '2026-12-07',
        plannedMinutes: 60,
        reasonKind: 'shared-topic',
        label: 'Boolean Algebra Catch-Up Block',
        exam: null,
        topicId: 'boolean',
        status: 'confirmed',
      },
      {
        id: 'bk-tue-mock-2',
        at: '2026-12-05T08:05:00.000Z',
        date: '2026-12-08',
        plannedMinutes: 90,
        reasonKind: 'upcoming-milestone',
        label: 'RRB Mock Prep Tuesday',
        exam: 'rrb-je',
        status: 'confirmed',
      },
    ]);

    render(
      <MemoryRouter>
        <StudyPlanPanel defaultExamDate={null} topicNames={[]} />
      </MemoryRouter>,
    );

    const catchUp2 = screen.getByRole('region', { name: /Missed Session Catch-Up/i });
    fireEvent.click(within(catchUp2).getByRole('button', { name: /Accept Move to 2026-12-10/i }));

    ws = storageAdapter.getTrackWorkspaceState();
    const moved = ws.bookings.find((b) => b.id === 'bk-mon-missed-2');
    tueBooking = ws.bookings.find((b) => b.id === 'bk-tue-mock-2');
    expect(moved?.date).toBe('2026-12-10'); // Thursday
    expect(moved?.movedFromDate).toBe('2026-12-07');
    expect(moved?.status).toBe('confirmed');
    expect(tueBooking?.date).toBe('2026-12-08'); // Tuesday stays booked for mock prep!
    expect(ws.bookings).toHaveLength(2); // Moved once, not duplicated!

    // 4. Now remove Thursday from availability -> confirmed Thursday booking MUST stay on 2026-12-10
    // while conflict preview asks before moving!
    fireEvent.change(screen.getByLabelText(/Thu \(min\)/i), { target: { value: '0' } });
    fireEvent.change(screen.getByLabelText(/Fri \(min\)/i), { target: { value: '60' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Availability/i }));

    ws = storageAdapter.getTrackWorkspaceState();
    expect(ws.bookings.find((b) => b.id === 'bk-mon-missed-2')?.date).toBe('2026-12-10');
    expect(ws.studySessions).toHaveLength(1);
    expect(ws.studySessions[0]?.minutes).toBe(50);

    const conflictRegion = screen.getByRole('region', { name: /Availability Conflict Preview/i });
    expect(within(conflictRegion).getByText(/Boolean Algebra Catch-Up Block/i)).toBeInTheDocument();
    expect(within(conflictRegion).getAllByText(/2026-12-10/).length).toBeGreaterThanOrEqual(1);

    // Confirm moving the conflicting Thursday booking to free Friday 2026-12-11
    fireEvent.click(within(conflictRegion).getByRole('button', { name: /Move to 2026-12-11/i }));
    ws = storageAdapter.getTrackWorkspaceState();
    expect(ws.bookings.find((b) => b.id === 'bk-mon-missed-2')?.date).toBe('2026-12-11');
    expect(ws.studySessions[0]?.minutes).toBe(50);
  });
});
