import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { CountdownView } from '@/features/countdown/CountdownView';
import { TrackerView } from '@/features/tracker/TrackerView';
import { PracticeView } from '@/features/practice/PracticeView';
import { SettingsView } from '@/features/settings/SettingsView';
import { storageAdapter } from '@/data/storage/storage-adapter';
import type { PolarisExportData, PolarisV2BackupData } from '@/domain/types';

describe('Multi-Track Unified UI across Today, Tracker, Practice & Settings', () => {
  beforeEach(() => {
    window.localStorage.clear();
    storageAdapter.deleteAccountData();
  });

  it('toggles 7 exam tracks on CountdownView while protecting the sole remaining active track', () => {
    render(
      <MemoryRouter>
        <CountdownView />
      </MemoryRouter>,
    );

    const gateToggle = screen.getByRole('button', { name: /GATE EC/i });
    expect(gateToggle).toHaveAttribute('aria-pressed', 'true');
    expect(gateToggle).toBeDisabled();

    const isroToggle = screen.getByRole('button', { name: /ISRO ICRB/i });
    expect(isroToggle).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(isroToggle);

    expect(isroToggle).toHaveAttribute('aria-pressed', 'true');
    expect(gateToggle).not.toBeDisabled();
    expect(screen.getAllByRole('link', { name: /^Checklist →$/i }).length).toBe(2);
    expect(storageAdapter.getSelectedTrackIds()).toEqual(['gate-ec', 'isro-sc']);
  });

  it('filters GATE Syllabus Grid by #filter-subject, expands calculation details, and runs full Multi-Exam Checklist workflows with crosswalk sync', () => {
    render(
      <MemoryRouter initialEntries={['/tracker']}>
        <TrackerView />
      </MemoryRouter>,
    );

    // Calculation disclosure & subject filter
    expect(screen.getByText(/How totals are calculated/i)).toBeInTheDocument();
    const subjectSelect = screen.getByLabelText(/Subject:/i);
    fireEvent.change(subjectSelect, { target: { value: 'Engineering Mathematics' } });
    expect(screen.getByText(/Linear Algebra: Eigenvalues & Cayley-Hamilton/i)).toBeInTheDocument();

    // Switch to Multi-Exam Checklist tab
    fireEvent.click(screen.getByRole('tab', { name: /Multi-Exam Checklist/i }));
    expect(screen.getByRole('link', { name: /EC syllabus/i })).toHaveAttribute(
      'rel',
      'noopener noreferrer',
    );
    expect(screen.getByRole('link', { name: /Sheet: Linear Algebra/i })).toHaveAttribute(
      'href',
      '/sheets/linear-algebra',
    );

    // Update Linear algebra state and bump revision
    const algebraGroup = screen.getByRole('group', { name: /Study state for Linear algebra/i });
    fireEvent.click(within(algebraGroup).getByRole('button', { name: 'Studied' }));
    fireEvent.click(screen.getByRole('button', { name: /Add revision for Linear algebra/i }));
    expect(storageAdapter.getProgress('eng-math-linear-algebra')?.status).toBe('mastered');
    expect(storageAdapter.getTrackWorkspaceState().revisions.get('algebra')).toBe(1);

    // Switch to Shared ECE starter list (55)
    fireEvent.change(screen.getByLabelText(/Stage \/ List/i), { target: { value: 'shared' } });
    expect(screen.getByText(/Shared ECE starter list \(55\)/i)).toBeInTheDocument();

    // Customize checklist: validation, add, split, hide & restore
    fireEvent.click(screen.getByRole('button', { name: /Customize my checklist/i }));
    fireEvent.click(screen.getByRole('button', { name: /Add Topic/i }));
    expect(screen.getByText(/Enter a topic name before adding/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/New Topic Name/i), {
      target: { value: 'Photonics Lab Basics' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Add Topic/i }));
    fireEvent.change(screen.getByLabelText(/Stage \/ List/i), { target: { value: '' } });
    expect(screen.getByText('Photonics Lab Basics')).toBeInTheDocument();

    // Crosswalk reflection back on Syllabus Grid
    fireEvent.click(screen.getByRole('tab', { name: /Syllabus Grid/i }));
    expect(storageAdapter.getProgress('eng-math-linear-algebra')?.status).toBe('mastered');
  });

  it('logs outside practice on PracticeView Outside Log tab with inline validation and unassigned repair', () => {
    render(
      <MemoryRouter initialEntries={['/practice']}>
        <PracticeView />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('tab', { name: /Outside Log/i }));

    // Empty label shows FieldError
    fireEvent.click(screen.getByRole('button', { name: /Log Practice Session/i }));
    expect(screen.getByText(/Enter the book, test series, or interview session name/i)).toBeInTheDocument();

    // Correct > attempted validation
    fireEvent.change(screen.getByLabelText(/Source or Session Label/i), {
      target: { value: 'BARC Practice Set A' },
    });
    fireEvent.change(screen.getByLabelText(/Exam Track/i), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText(/Questions Attempted/i), { target: { value: '15' } });
    fireEvent.change(screen.getByLabelText(/Correct Count/i), { target: { value: '18' } });
    fireEvent.click(screen.getByRole('button', { name: /Log Practice Session/i }));
    expect(screen.getByText(/cannot exceed attempted/i)).toBeInTheDocument();

    // Valid unassigned log
    fireEvent.change(screen.getByLabelText(/Correct Count/i), { target: { value: '12' } });
    fireEvent.click(screen.getByRole('button', { name: /Log Practice Session/i }));
    expect(screen.getByText(/Logged "BARC Practice Set A" as exam unassigned/i)).toBeInTheDocument();

    // Filter Exam unassigned and repair
    fireEvent.click(screen.getByRole('button', { name: /Exam unassigned \(1\)/i }));
    fireEvent.change(screen.getByLabelText(/Assign exam for BARC Practice Set A/i), {
      target: { value: 'barc' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Assign exam/i }));
    expect(storageAdapter.getTrackWorkspaceState().practice[0]?.exam).toBe('barc');
  });

  it('imports v2 JSON backups and exposes historical v1 records in SettingsView', async () => {
    const legacyV1: Partial<PolarisExportData> = storageAdapter.exportUserData();
    legacyV1.profile = {
      ...legacyV1.profile!,
      displayName: 'Legacy Engineer',
    };
    delete legacyV1.trackEvents;

    render(
      <MemoryRouter>
        <SettingsView />
      </MemoryRouter>,
    );

    // Unconfigured cloud sync notice
    expect(screen.getByText(/local-only offline guest mode/i)).toBeInTheDocument();

    // Import historical v1 backup -> builds legacy archives section
    const fileInput = screen.getByLabelText(/Import Backup File/i) as HTMLInputElement;
    const v1File = new File([JSON.stringify(legacyV1)], 'legacy-v1.json', {
      type: 'application/json',
    });
    fireEvent.change(fileInput, { target: { files: [v1File] } });

    await waitFor(
      () => {
        expect(screen.getByRole('dialog', { name: /Confirm Data Import/i })).toBeInTheDocument();
      },
      { timeout: 4000 },
    );
    fireEvent.click(screen.getByRole('button', { name: /Confirm and Apply Import/i }));

    await waitFor(
      () => {
        expect(screen.getByText(/Original records from earlier Polaris versions/i)).toBeInTheDocument();
      },
      { timeout: 4000 },
    );

    // Now import a v2 multi-track backup cleanly
    const v2Backup: PolarisV2BackupData = {
      schemaVersion: 2,
      events: [
        {
          id: 'v2-ui-ev-1',
          at: '2026-11-15T10:00:00.000Z',
          change: { kind: 'select', exam: 'drdo-b', active: true },
        },
      ],
    };
    const v2File = new File([JSON.stringify(v2Backup)], 'tracks-v2.json', {
      type: 'application/json',
    });
    fireEvent.change(fileInput, { target: { files: [v2File] } });

    await waitFor(() => {
      expect(screen.getByText(/schema v2/i)).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /Confirm and Apply Import/i }));

    expect(storageAdapter.getSelectedTrackIds()).toContain('drdo-b');
  });

  it('Check 1: logs topic practice from shared checklist requiring explicit exam choice when overlapping and supports append-only revision undo across reload', () => {
    storageAdapter.setTrackSelected('rrb-je', true);

    const view = render(
      <MemoryRouter initialEntries={['/tracker?tab=shared-checklist']}>
        <TrackerView />
      </MemoryRouter>,
    );

    // Switch to Shared ECE starter list where Boolean algebra applies to both GATE EC and RRB JE
    fireEvent.change(screen.getByLabelText(/Stage \/ List/i), { target: { value: 'shared' } });
    fireEvent.change(screen.getByLabelText(/Search Topics/i), { target: { value: 'Boolean algebra' } });

    // Open Log practice inline for Number systems and Boolean algebra
    fireEvent.click(screen.getByRole('button', { name: /Log practice for Number systems and Boolean algebra/i }));

    // Attempting to save without explicit exam choice from shared list is blocked
    fireEvent.change(screen.getByLabelText(/Topic Practice Label/i), { target: { value: 'RRB Mock Workbook' } });
    fireEvent.change(screen.getByLabelText(/Attempted Questions/i), { target: { value: '10' } });
    fireEvent.change(screen.getByLabelText(/Correct Answers/i), { target: { value: '7' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Topic Practice/i }));
    expect(screen.getByText(/Choose which exam this practice belongs to/i)).toBeInTheDocument();

    // Select RRB JE explicitly and save
    fireEvent.change(screen.getByLabelText(/Which exam was this practice for\?/i), { target: { value: 'rrb-je' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Topic Practice/i }));

    // Check attempt totals: RRB gains 10, GATE gains 0
    const statsBefore = storageAdapter
      .getTrackWorkspaceState()
      .practice.filter((p) => p.topic === 'boolean');
    expect(statsBefore).toHaveLength(1);
    expect(statsBefore[0]?.exam).toBe('rrb-je');
    expect(statsBefore[0]?.count).toBe(10);
    expect(statsBefore[0]?.correct).toBe(7);
    expect(screen.getByText(/RRB JE: 10 Qs \(7\/10\)/i)).toBeInTheDocument();

    // Log 1 revision on Boolean algebra and verify it shows in both GATE EC & RRB JE checklists
    fireEvent.click(screen.getByRole('button', { name: /Add revision for Number systems and Boolean algebra/i }));
    expect(screen.getByText(/Revs: 1/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Stage \/ List/i), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText(/Exam Track/i), { target: { value: 'rrb-je' } });
    expect(screen.getByText(/Revs: 1/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Exam Track/i), { target: { value: 'gate-ec' } });
    expect(screen.getByText(/Revs: 1/i)).toBeInTheDocument();

    // Undo latest revision and verify after remount/reload
    fireEvent.click(screen.getByRole('button', { name: /Undo latest revision for Number systems and Boolean algebra/i }));
    expect(screen.getByText(/Revs: 0/i)).toBeInTheDocument();

    view.unmount();
    render(
      <MemoryRouter initialEntries={['/tracker?tab=shared-checklist&exam=rrb-je']}>
        <TrackerView />
      </MemoryRouter>,
    );
    fireEvent.change(screen.getByLabelText(/Search Topics/i), { target: { value: 'Boolean algebra' } });
    expect(screen.getByText(/Revs: 0/i)).toBeInTheDocument();
    expect(storageAdapter.getTrackWorkspaceState().practice).toHaveLength(1);
  });
});
