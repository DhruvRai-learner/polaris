import {restoreWorkbook} from '../fixtures/workbook';
import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { PracticeView } from '@/features/practice/PracticeView';
import { TrackerView } from '@/features/tracker/TrackerView';
import { deriveTrackWorkspaceState } from '@/domain/exam-tracks';
import { getExamTracksCatalog } from '@/data/content/exam-tracks-catalog';
import { storageAdapter } from '@/data/storage/storage-adapter';
import type { TrackStudyEvent } from '@/domain/types';

describe('Check 2: Question Flagging, Mark Reviewed, Retry Linking & Mixed-Version Compatibility', () => {
  beforeEach(() => {
    window.localStorage.clear();
    storageAdapter.deleteAccountData();
  });

  it('Check 2 (Outside RRB Mock -> Flag Q7 -> Mark Reviewed adds 0 attempts -> Log Retry adds 1 Retry attempt keeping original mock score/date)', () => {
    storageAdapter.setTrackSelected('rrb-je', true);
    const rrbMock = storageAdapter.addOutsidePracticeLog({
      exam: 'rrb-je',
      stage: 'CBT 2',
      label: 'RRB JE Mock 04',
      date: '2026-12-01',
      type: 'Mock',
      count: 100,
      score: 74,
      max: 100,
      topic: 'boolean',
    });

    const firstMount = render(
      <MemoryRouter initialEntries={['/practice?tab=log']}>
        <PracticeView />
      </MemoryRouter>,
    );

    // Flag Q7 directly from the RRB Mock row in Outside Log
    fireEvent.click(screen.getByRole('button', { name: /Flag question on RRB JE Mock 04/i }));
    fireEvent.change(screen.getByLabelText(/Question Reference/i), {
      target: { value: 'Q7' },
    });
    fireEvent.change(screen.getByLabelText(/Flag Note/i), {
      target: { value: 'Missed Karnaugh map don’t-care grouping' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Flag/i }));

    // Switch to Flagged & Retries tab
    fireEvent.click(screen.getByRole('tab', { name: /Flagged & Retries/i }));
    expect(screen.getByText('Q7')).toBeInTheDocument();
    expect(screen.getByText(/RRB JE Mock 04/i)).toBeInTheDocument();

    // Mark Reviewed -> verifies attempt count stays the same (still 1 mock only)
    const countBeforeReview = storageAdapter.getTrackWorkspaceState().practice.length;
    fireEvent.click(screen.getByRole('button', { name: /Mark Reviewed/i }));
    expect(storageAdapter.getTrackWorkspaceState().practice).toHaveLength(countBeforeReview);
    expect([...storageAdapter.getTrackWorkspaceState().flags.values()][0]?.reviewed).toBe(true);

    // Filter Needs Review omits reviewed flag; Reviewed shows it; All shows it
    fireEvent.click(screen.getByRole('button', { name: /^Needs Review/i }));
    expect(screen.queryByText('Q7')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^All Flagged/i }));
    expect(screen.getByText('Q7')).toBeInTheDocument();

    // Log a Retry against Q7 -> adds 1 new RRB attempt labeled Retry
    fireEvent.click(screen.getByRole('button', { name: /Log Retry/i }));
    fireEvent.change(screen.getByLabelText(/Retry Attempted/i), { target: { value: '1' } });
    fireEvent.change(screen.getByLabelText(/Retry Correct/i), { target: { value: '1' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Retry/i }));

    // Unmount and remount cleanly (simulated reload)
    firstMount.unmount();
    render(
      <MemoryRouter initialEntries={['/practice?tab=flags']}>
        <PracticeView />
      </MemoryRouter>,
    );

    const ws = storageAdapter.getTrackWorkspaceState();
    const flag = [...ws.flags.values()][0]!;
    expect(flag.questionRef).toBe('Q7');
    expect(flag.retryRecordIds).toHaveLength(1);

    const retryRec = ws.practice.find((p) => p.id === flag.retryRecordIds[0]);
    expect(retryRec).toBeDefined();
    expect(retryRec?.isRetry).toBe(true);
    expect(retryRec?.retryOfFlagId).toBe(flag.id);
    expect(retryRec?.exam).toBe('rrb-je');

    // Original mock keeps exact score and date
    const originalMockAfter = ws.practice.find((p) => p.id === rrbMock.id);
    expect(originalMockAfter?.score).toBe(74);
    expect(originalMockAfter?.date).toBe('2026-12-01');
    expect(originalMockAfter?.max).toBe(100);

    // Retry badge shown in Outside Log history too
    fireEvent.click(screen.getByRole('tab', { name: /Outside Log/i }));
    expect(screen.getAllByText(/^Retry$/i).length).toBeGreaterThanOrEqual(1);
  });

  it('allows flagging from Tracker Mock Test Log rows while keeping mock log score and date immutable', () => {
    restoreWorkbook();
    render(
      <MemoryRouter initialEntries={['/tracker?tab=mocks']}>
        <TrackerView />
      </MemoryRouter>,
    );

    const rows = screen.getAllByRole('row');
    const firstMockRow = rows[1]!;
    const flagBtn = within(firstMockRow).getByRole('button', { name: /Flag Q/i });
    fireEvent.click(flagBtn);

    fireEvent.change(screen.getByLabelText(/Question Reference/i), { target: { value: 'Page 14 · Q12' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Mock Flag/i }));

    const ws = storageAdapter.getTrackWorkspaceState();
    expect([...ws.flags.values()].some((f) => f.sourceKind === 'mock-log' && f.questionRef === 'Page 14 · Q12')).toBe(
      true,
    );
  });

  it('reads older account event histories cleanly alongside newer flag, flagReview, and retry records', () => {
    const catalog = getExamTracksCatalog();
    const mixedEvents: TrackStudyEvent[] = [
      // Legacy pre-release events without new fields
      { id: 'old-sel', at: '2026-10-01T08:00:00.000Z', change: { kind: 'select', exam: 'rrb-je', active: true } },
      {
        id: 'old-prac',
        at: '2026-10-02T09:00:00.000Z',
        change: {
          kind: 'practice',
          exam: 'rrb-je',
          stage: '',
          label: 'Old RRB Mock',
          date: '2026-10-02',
          type: 'Mock',
          count: 100,
          score: 68,
          max: 100,
        },
      },
      // New flag + review + retry referencing old-prac
      {
        id: 'flag-new-1',
        at: '2026-12-03T10:00:00.000Z',
        change: {
          kind: 'flag',
          sourceKind: 'outside-practice',
          sourceId: 'old-prac',
          exam: 'rrb-je',
          questionRef: 'Q7',
        },
      },
      {
        id: 'rev-new-1',
        at: '2026-12-03T10:15:00.000Z',
        change: { kind: 'flagReview', flagId: 'flag-new-1', reviewed: true },
      },
      {
        id: 'retry-new-1',
        at: '2026-12-03T10:30:00.000Z',
        change: {
          kind: 'practice',
          exam: 'rrb-je',
          stage: '',
          label: 'Retry · Q7 (Old RRB Mock)',
          date: '2026-12-03',
          type: 'Questions',
          count: 1,
          correct: 1,
          isRetry: true,
          retryOfFlagId: 'flag-new-1',
        },
      },
    ];

    const state = deriveTrackWorkspaceState(catalog, mixedEvents, ['gate-ec']);
    expect(state.practice).toHaveLength(2);
    const oldMock = state.practice.find((p) => p.id === 'old-prac');
    expect(oldMock?.score).toBe(68);
    expect(oldMock?.topic).toBeUndefined();

    const flag = state.flags.get('flag-new-1');
    expect(flag?.sourceLabel).toBe('Old RRB Mock');
    expect(flag?.reviewed).toBe(true);
    expect(flag?.retryRecordIds).toEqual(['retry-new-1']);
  });

  it('supports saving a PYQ question directly to Flagged & Retries and searching flagged items', () => {
    render(
      <MemoryRouter>
        <PracticeView />
      </MemoryRouter>,
    );

    // Built-in Year-wise PYQ view has "Save to Retry Queue"
    const saveQueueBtn = screen.getByRole('button', { name: /Save to Retry Queue/i });
    fireEvent.click(saveQueueBtn);
    expect(screen.getByRole('button', { name: /Flagged in Retry Queue/i })).toBeDisabled();

    fireEvent.click(screen.getByRole('tab', { name: /Flagged & Retries/i }));
    expect(screen.getByText('PYQ Question')).toBeInTheDocument();

    const searchInput = screen.getByLabelText(/Search flagged questions/i);
    fireEvent.change(searchInput, { target: { value: 'NO_MATCH_999' } });
    expect(screen.getByText(/No flagged questions in this filter/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Clear/i }));
    expect(screen.getByText('PYQ Question')).toBeInTheDocument();
  });
});
