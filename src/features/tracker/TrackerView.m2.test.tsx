import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { TrackerView } from './TrackerView';
import { storageAdapter } from '@/data/storage/storage-adapter';
import { SUBJECT_WEIGHTAGES } from '@/domain/gate-tracker-data';

describe('TrackerView M2 Integration', () => {
  beforeEach(() => {
    window.localStorage.clear();
    storageAdapter.deleteAccountData();
  });

  it('preserves existing Syllabus Grid, Mock Test Log, and 30-Day Plan tabs', () => {
    render(<TrackerView />);

    const syllabusTab = screen.getByRole('tab', { name: /Syllabus Grid/i });
    const mocksTab = screen.getByRole('tab', { name: /Mock Test Log/i });
    const planTab = screen.getByRole('tab', { name: /30-Day Plan/i });

    expect(syllabusTab).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText(/11 Subjects and 39 Topics/i)).toBeInTheDocument();
    expect(screen.getByLabelText('Tier:')).toBeInTheDocument();

    fireEvent.click(mocksTab);
    expect(mocksTab).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('Mock Test History and Diagnostics')).toBeInTheDocument();
    expect(screen.getByText('MT-01')).toBeInTheDocument();
    expect(screen.queryByText('—')).not.toBeInTheDocument();

    fireEvent.click(planTab);
    expect(planTab).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('30-Day Study Rhythm & Presets')).toBeInTheDocument();
  }, 30000);

  it('renders Trajectory & Weightages with 2025-2027 progression, all 11 subjects, and zero-division guard', () => {
    storageAdapter.updateSprintTopic(39, { done: 0, total: 0 });
    storageAdapter.updateSprintTopic(40, { done: 0, total: 0 });

    render(<TrackerView />);
    fireEvent.click(screen.getByRole('tab', { name: /Trajectory & Weightages/i }));

    expect(screen.getByText(/21\.33 \/ 100/)).toBeInTheDocument();
    expect(screen.getByText(/37\.33 \/ 100/)).toBeInTheDocument();
    expect(screen.getByText(/65\.00\+ \/ 100/)).toBeInTheDocument();
    expect(screen.getByText(/Score 307/)).toBeInTheDocument();
    expect(screen.getByText(/Score 483/)).toBeInTheDocument();
    expect(screen.getByText(/\+16\.00 YoY gain/)).toBeInTheDocument();
    expect(screen.getByText(/\+27\.67 marks to goal/)).toBeInTheDocument();

    for (const sub of SUBJECT_WEIGHTAGES) {
      expect(screen.getByText(sub.subject)).toBeInTheDocument();
    }

    const coaRow = screen.getByText('Computer Organisation and Architecture').closest('tr');
    expect(coaRow).not.toBeNull();
    if (coaRow) {
      expect(within(coaRow).getByText('0 / 0 (0%)')).toBeInTheDocument();
    }
    expect(screen.queryByText(/NaN|Infinity/)).not.toBeInTheDocument();

    const sortSelect = screen.getByLabelText('Sort subjects by');
    fireEvent.change(sortSelect, { target: { value: 'deltaDesc' } });
    const bodyRows = screen.getAllByRole('row');
    const firstDataRow = bodyRows[1];
    expect(firstDataRow).toBeDefined();
    if (firstDataRow) {
      expect(within(firstDataRow).getByText('Analog Circuits')).toBeInTheDocument();
    }
  }, 30000);

  it('supports 40-Day Sprint filtering, presets, and empty state', () => {
    render(<TrackerView />);
    fireEvent.click(screen.getByRole('tab', { name: /40-Day Sprint/i }));

    expect(screen.getByText(/Showing 40 of 40 topics/)).toBeInTheDocument();
    expect(screen.getByText('88.0% (154/175)')).toBeInTheDocument();

    const formulaCard = screen.getByText('Formula Sheets Updated').closest('div');
    expect(formulaCard).not.toBeNull();
    if (formulaCard) {
      expect(within(formulaCard).getByText('6')).toBeInTheDocument();
    }

    // Search by "day 16"
    const searchInput = screen.getByLabelText('Search');
    fireEvent.change(searchInput, { target: { value: 'day 16' } });
    expect(screen.getByText(/Showing 1 of 40 topics/)).toBeInTheDocument();
    expect(screen.getByText('Day 16')).toBeInTheDocument();

    // Empty state on impossible filter combination
    fireEvent.change(screen.getByLabelText('Tier'), { target: { value: 'Tier 4' } });
    expect(screen.getByText('No sprint topics match your filters')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Reset filters'));
    expect(screen.getByText(/Showing 40 of 40 topics/)).toBeInTheDocument();

    // Quick presets
    fireEvent.click(screen.getByText('Pending Only'));
    expect(screen.getByText(/Showing 33 of 40 topics/)).toBeInTheDocument();
    fireEvent.click(screen.getByText('Has Notes'));
    expect(screen.getByText(/Showing 11 of 40 topics/)).toBeInTheDocument();
    fireEvent.click(screen.getByText('All (40)'));
    expect(screen.getByText(/Showing 40 of 40 topics/)).toBeInTheDocument();
  }, 30000);

  it('supports 40-Day Sprint inline updates, validation errors, edit modal, and persistence', () => {
    const { unmount } = render(<TrackerView />);
    fireEvent.click(screen.getByRole('tab', { name: /40-Day Sprint/i }));

    const formulaCard = screen.getByText('Formula Sheets Updated').closest('div');
    const day1Row = screen.getByText('Day 1').closest('tr');
    expect(day1Row).not.toBeNull();
    if (!day1Row) return;

    const rowQueries = within(day1Row);

    // Inline edits on Day 1: pp, r1, formula -> Updated, note, and cor > att error
    const ppCheckbox = rowQueries.getByLabelText(
      'PracticePaper PYQ completed for Day 1',
    ) as HTMLInputElement;
    expect(ppCheckbox.checked).toBe(false);
    fireEvent.click(ppCheckbox);
    expect(ppCheckbox.checked).toBe(true);

    const r1Button = rowQueries.getByText('R1');
    expect(r1Button).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(r1Button);
    expect(r1Button).toHaveAttribute('aria-pressed', 'true');

    const formulaSelect = rowQueries.getByLabelText('Formula sheet status for Day 1');
    fireEvent.change(formulaSelect, { target: { value: 'Updated' } });
    if (formulaCard) {
      expect(within(formulaCard).getByText('7')).toBeInTheDocument();
    }

    const noteInput = rowQueries.getByLabelText('Blunder note for Day 1');
    fireEvent.change(noteInput, { target: { value: 'Check ratio inversion trap' } });

    // Trigger cor > att validation error on Day 1 (att is 0) on commit
    const corInput = rowQueries.getByLabelText('PYQs correct for Day 1') as HTMLInputElement;
    fireEvent.change(corInput, { target: { value: '5' } });
    expect(corInput.value).toBe('5');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    fireEvent.blur(corInput);
    expect(screen.getByRole('alert')).toHaveTextContent('PYQs correct cannot exceed PYQs attempted.');
    expect(corInput.value).toBe('0');

    // Open Edit modal for Day 1 and update status (also clears inlineError)
    fireEvent.click(rowQueries.getByText('Edit'));
    const editDialog = screen.getByRole('dialog');
    fireEvent.change(within(editDialog).getByLabelText('Status'), {
      target: { value: 'Mastered' },
    });
    fireEvent.click(within(editDialog).getByText('Save Changes'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    // Remount and confirm persistence
    unmount();
    render(<TrackerView />);
    fireEvent.click(screen.getByRole('tab', { name: /40-Day Sprint/i }));
    const remountedDay1Row = screen.getByText('Day 1').closest('tr');
    expect(remountedDay1Row).not.toBeNull();
    if (remountedDay1Row) {
      const rq = within(remountedDay1Row);
      expect(
        (rq.getByLabelText('PracticePaper PYQ completed for Day 1') as HTMLInputElement).checked,
      ).toBe(true);
      expect(rq.getByText('R1')).toHaveAttribute('aria-pressed', 'true');
      expect((rq.getByLabelText('Blunder note for Day 1') as HTMLInputElement).value).toBe(
        'Check ratio inversion trap',
      );
      expect((rq.getByLabelText('Status for Day 1') as HTMLSelectElement).value).toBe('Mastered');
    }
  }, 30000);

  it('supports 74 Test Series provider switching, readiness bars, score validation, and Blunder Book sync', () => {
    const { unmount } = render(<TrackerView />);
    fireEvent.click(screen.getByRole('tab', { name: /Test Series/i }));

    expect(screen.getByRole('button', { name: 'Made Easy (49)' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByText('No tests logged')).toBeInTheDocument();
    expect(screen.getByText('0 / 1 (0%)')).toBeInTheDocument();
    expect(screen.getByText('0 / 24 (0%)')).toBeInTheDocument();
    expect(screen.getByText('0 / 12 (0%)')).toBeInTheDocument();
    expect(screen.getByText('0 / 8 (0%)')).toBeInTheDocument();
    expect(screen.getByText('0 / 4 (0%)')).toBeInTheDocument();

    // Switch to NPTEL (25)
    fireEvent.click(screen.getByRole('button', { name: 'NPTEL (25)' }));
    expect(screen.getByText('0 / 14 (0%)')).toBeInTheDocument();
    expect(screen.getByText('0 / 11 (0%)')).toBeInTheDocument();

    // Switch back to Made Easy and log ME-TW-01
    fireEvent.click(screen.getByRole('button', { name: 'Made Easy (49)' }));
    const meTw01Row = screen.getByText('ME-TW-01').closest('tr');
    expect(meTw01Row).not.toBeNull();
    fireEvent.click(within(meTw01Row!).getByRole('button', { name: 'Log Score for ME-TW-01' }));

    const dialog = screen.getByRole('dialog');
    const marksInput = within(dialog).getByLabelText(/Marks Obtained/i);

    // Reject > maxMarks (25)
    fireEvent.change(marksInput, { target: { value: '26' } });
    fireEvent.submit(dialog.querySelector('form')!);
    expect(within(dialog).getByRole('alert')).toHaveTextContent(
      'Marks obtained cannot exceed maximum marks (25).',
    );

    // Reject < -33
    fireEvent.change(marksInput, { target: { value: '-34' } });
    fireEvent.submit(dialog.querySelector('form')!);
    expect(within(dialog).getByRole('alert')).toHaveTextContent(
      'Marks obtained cannot be below -33.',
    );

    // Valid submission
    fireEvent.change(marksInput, { target: { value: '20' } });
    fireEvent.change(within(dialog).getByLabelText('Silly Errors'), { target: { value: '1' } });
    fireEvent.change(within(dialog).getByLabelText('Conceptual Errors'), {
      target: { value: '2' },
    });
    fireEvent.change(within(dialog).getByLabelText('Blunder Action Note'), {
      target: { value: 'Fix nodal sign' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save Test Log' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText('1 / 24 (4%)')).toBeInTheDocument();
    expect(screen.getByText('80.0% (1 logged)')).toBeInTheDocument();
    expect(screen.getByText('20 / 25')).toBeInTheDocument();

    // Verify persistence and Blunder Book derivation on remount
    unmount();
    render(<TrackerView />);
    fireEvent.click(screen.getByRole('tab', { name: /Test Series/i }));
    expect(screen.getByText('1 / 24 (4%)')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /Blunder Book/i }));
    expect(screen.getByText('ME-TW-01: Network Test 1')).toBeInTheDocument();
    expect(screen.getByText('Fix nodal sign')).toBeInTheDocument();
  }, 30000);

  it('supports Blunder Book filtering, resolving, custom creation validation, and deletion', () => {
    const { unmount } = render(<TrackerView />);
    const blunderTab = screen.getByRole('tab', { name: /Blunder Book/i });
    expect(within(blunderTab).getByText('21')).toBeInTheDocument();

    fireEvent.click(blunderTab);
    expect(screen.getByText(/Active: 21 \| Resolved: 0 \| Total: 21/)).toBeInTheDocument();

    // Derived topic card can be resolved and has NO Delete button
    const resolveButtons = screen.getAllByRole('button', { name: 'Mark Resolved' });
    const firstResolveBtn = resolveButtons[0];
    expect(firstResolveBtn).toBeDefined();
    const firstCard = firstResolveBtn!.closest('article');
    expect(firstCard).not.toBeNull();
    if (firstCard) {
      expect(within(firstCard).queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
    }
    fireEvent.click(firstResolveBtn!);
    expect(screen.getByText(/Active: 20 \| Resolved: 1 \| Total: 21/)).toBeInTheDocument();

    // Filter by Resolution = Resolved
    fireEvent.change(screen.getByLabelText('Resolution'), { target: { value: 'Resolved' } });
    expect(screen.getAllByRole('article')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Clear Filters' }));

    // Add Blunder modal validation and creation
    fireEvent.click(screen.getByRole('button', { name: 'Add Blunder' }));
    const addDialog = screen.getByRole('dialog');
    fireEvent.click(within(addDialog).getByRole('button', { name: 'Save Blunder' }));
    expect(within(addDialog).getByRole('alert')).toHaveTextContent(
      'Please enter both a concept reference and the mistake description.',
    );

    fireEvent.change(within(addDialog).getByLabelText('Subject'), {
      target: { value: 'Control Systems' },
    });
    fireEvent.change(within(addDialog).getByLabelText('Error Type'), {
      target: { value: 'Formula' },
    });
    fireEvent.change(within(addDialog).getByLabelText('Concept / Question Reference'), {
      target: { value: 'Routh Hurwitz auxiliary polynomial' },
    });
    fireEvent.change(within(addDialog).getByLabelText('What Went Wrong & Prevention Rule'), {
      target: { value: 'Differentiate even polynomial before next row' },
    });
    fireEvent.click(within(addDialog).getByRole('button', { name: 'Save Blunder' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText('Routh Hurwitz auxiliary polynomial')).toBeInTheDocument();

    // Remount and verify custom blunder persists and can be deleted
    unmount();
    render(<TrackerView />);
    fireEvent.click(screen.getByRole('tab', { name: /Blunder Book/i }));
    const customHeading = screen.getByText('Routh Hurwitz auxiliary polynomial');
    const customCard = customHeading.closest('article');
    expect(customCard).not.toBeNull();
    if (customCard) {
      const deleteBtn = within(customCard).getByRole('button', { name: 'Delete' });
      fireEvent.click(deleteBtn);
    }
    expect(screen.queryByText('Routh Hurwitz auxiliary polynomial')).not.toBeInTheDocument();
  }, 30000);

  it('buffers Sprint inline numeric edits on cor > 0 topics across clear, multi-digit blur/Enter, Escape, and invalid commit rejection', () => {
    render(<TrackerView />);
    fireEvent.click(screen.getByRole('tab', { name: /40-Day Sprint/i }));

    const day3Row = screen.getByText('Day 3').closest('tr');
    expect(day3Row).not.toBeNull();
    if (!day3Row) return;
    const rq = within(day3Row);

    const attInput = rq.getByLabelText('PYQs attempted for Day 3') as HTMLInputElement;
    const doneInput = rq.getByLabelText('Lectures done for Day 3') as HTMLInputElement;
    expect(attInput.value).toBe('30');

    // Clearing att and typing "4" -> "45" while cor = 27 does NOT trigger premature cor > att error
    fireEvent.focus(attInput);
    fireEvent.change(attInput, { target: { value: '' } });
    expect(attInput.value).toBe('');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    fireEvent.change(attInput, { target: { value: '4' } });
    expect(attInput.value).toBe('4');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    fireEvent.change(attInput, { target: { value: '45' } });
    expect(attInput.value).toBe('45');
    fireEvent.blur(attInput);

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(attInput.value).toBe('45');
    expect(storageAdapter.getSprintTopics().find((t) => t.day === 3)?.att).toBe(45);

    // Multi-digit update committed via Enter
    fireEvent.focus(attInput);
    fireEvent.change(attInput, { target: { value: '' } });
    fireEvent.change(attInput, { target: { value: '5' } });
    fireEvent.change(attInput, { target: { value: '50' } });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    fireEvent.keyDown(attInput, { key: 'Enter' });

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(attInput.value).toBe('50');
    expect(storageAdapter.getSprintTopics().find((t) => t.day === 3)?.att).toBe(50);

    // Escape reverts draft to persisted value without error
    fireEvent.focus(attInput);
    fireEvent.change(attInput, { target: { value: '12' } });
    fireEvent.keyDown(attInput, { key: 'Escape' });
    expect(attInput.value).toBe('50');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(storageAdapter.getSprintTopics().find((t) => t.day === 3)?.att).toBe(50);

    const snapshotBeforeInvalid = window.localStorage.getItem('polaris_user_data_v1');

    // Invalid commit: cor > att (att = 20 when cor = 27)
    fireEvent.change(attInput, { target: { value: '20' } });
    fireEvent.blur(attInput);
    expect(screen.getByRole('alert')).toHaveTextContent('PYQs correct cannot exceed PYQs attempted.');
    expect(attInput.value).toBe('50');
    expect(window.localStorage.getItem('polaris_user_data_v1')).toBe(snapshotBeforeInvalid);

    // Invalid commit: negative (-1)
    fireEvent.change(doneInput, { target: { value: '-1' } });
    fireEvent.keyDown(doneInput, { key: 'Enter' });
    expect(screen.getByRole('alert')).toHaveTextContent('Lectures done must be a non-negative integer.');
    expect(doneInput.value).toBe('10');
    expect(window.localStorage.getItem('polaris_user_data_v1')).toBe(snapshotBeforeInvalid);

    // Invalid commit: fractional (1.5)
    fireEvent.change(doneInput, { target: { value: '1.5' } });
    fireEvent.blur(doneInput);
    expect(screen.getByRole('alert')).toHaveTextContent('Lectures done must be a non-negative integer.');
    expect(doneInput.value).toBe('10');
    expect(window.localStorage.getItem('polaris_user_data_v1')).toBe(snapshotBeforeInvalid);

    // Invalid commit: empty string on blur restores previous value and preserves storage
    fireEvent.change(attInput, { target: { value: '' } });
    fireEvent.blur(attInput);
    expect(screen.getByRole('alert')).toHaveTextContent('PYQs attempted must be a non-negative integer.');
    expect(attInput.value).toBe('50');
    expect(window.localStorage.getItem('polaris_user_data_v1')).toBe(snapshotBeforeInvalid);

    // Saving a valid update via Edit modal clears inlineError
    fireEvent.click(rq.getByText('Edit'));
    const editDialog = screen.getByRole('dialog');
    fireEvent.click(within(editDialog).getByRole('button', { name: 'Save Changes' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  }, 30000);

  it('clamps TrajectoryWeightagePanel progress bar aria-valuenow and width to 100 when done > total', () => {
    // General Aptitude has Day 1 (done 5/5) + Day 2 (done 0/5) -> raise Day 1 done to 15 (sum 15/10 = 150%)
    storageAdapter.updateSprintTopic(1, { done: 15 });

    render(<TrackerView />);
    fireEvent.click(screen.getByRole('tab', { name: /Trajectory & Weightages/i }));

    const gaRow = screen.getByText('General Aptitude').closest('tr');
    expect(gaRow).not.toBeNull();
    if (!gaRow) return;

    expect(within(gaRow).getByText('15 / 10 (150%)')).toBeInTheDocument();
    const bar = within(gaRow).getByRole('progressbar', { name: 'General Aptitude lecture progress' });
    expect(bar).toHaveAttribute('aria-valuenow', '100');
    expect(bar).toHaveAttribute('aria-valuemax', '100');
    expect(bar).toHaveStyle({ width: '100%' });
  }, 30000);
});
