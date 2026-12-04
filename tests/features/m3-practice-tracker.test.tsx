import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { storageAdapter } from '@/data/storage/storage-adapter';
import { PracticeView } from '@/features/practice/PracticeView';
import { TrackerView } from '@/features/tracker/TrackerView';

describe('M3 Practice, Calculator & Tracker UX Laws / Inline Validation', () => {
  beforeEach(() => {
    window.localStorage.clear();
    storageAdapter.deleteAccountData();
  });

  it('applies responsive Fibonacci workspace grid, >=44px classes, and tabular-nums in PracticeView and GateCalculator', () => {
    render(
      <MemoryRouter>
        <PracticeView />
      </MemoryRouter>
    );

    expect(document.querySelector('.practice-workspace-grid')).not.toBeNull();
    expect(document.querySelector('.practice-palette-grid')).not.toBeNull();

    const eyebrow = document.querySelector('.practice-eyebrow') as HTMLElement;
    expect(eyebrow).not.toBeNull();
    expect(eyebrow.style.textTransform).not.toBe('uppercase');

    expect(screen.getByRole('button', { name: /Full Papers/i })).toHaveClass('practice-segment-btn');
    expect(screen.getByRole('button', { name: /Topic Practice/i })).toHaveClass('practice-segment-btn');
    expect(screen.getByRole('button', { name: /View Year-wise Weightage Breakdown/i })).toHaveClass(
      'practice-weightage-toggle',
    );
    expect(screen.getByRole('button', { name: 'Question 1' })).toHaveClass('practice-palette-btn', 'tabular-nums');
    expect(screen.getByText(/Time: 00:00/)).toHaveClass('practice-stopwatch', 'tabular-nums');

    // Open Calculator and verify scrollable keypad and tabular-nums displays
    fireEvent.click(screen.getByRole('button', { name: /Calculator/i }));
    const calcDialog = screen.getByRole('dialog', { name: /GATE Scientific Calculator/i });
    expect(calcDialog.querySelector('.calc-keypad-scroll')).not.toBeNull();
    expect(calcDialog.querySelector('.calc-main-display')).toHaveClass('tabular-nums');
    expect(calcDialog.querySelector('.calc-expression')).toHaveClass('tabular-nums');
    expect(within(calcDialog).getByRole('button', { name: '7' })).toHaveClass('calc-key');
  });

  it('uses 44x44 .tracker-r-btn with aria-pressed on Syllabus Grid R1-R3 and validates Mock modal per-field while keeping single role="alert" and draft typing', () => {
    render(<TrackerView />);

    const r1Btns = screen.getAllByRole('button', { name: 'R1' });
    const firstR1 = r1Btns[0]!;
    expect(firstR1).toHaveClass('tracker-r-btn');
    const beforePressed = firstR1.getAttribute('aria-pressed');
    fireEvent.click(firstR1);
    expect(firstR1).toHaveAttribute('aria-pressed', beforePressed === 'true' ? 'false' : 'true');

    // Syllabus controls carry >=44px classes
    expect(screen.getByLabelText('Tier:')).toHaveClass('tracker-syllabus-filter-select');
    expect(screen.getByLabelText('Status:')).toHaveClass('tracker-syllabus-filter-select');
    expect(screen.getAllByLabelText(/Lectures done for/i)[0]).toHaveClass('tracker-lectures-input', 'tabular-nums');

    // Open Mock Test Log modal
    fireEvent.click(screen.getByRole('tab', { name: /Mock Test Log/i }));
    fireEvent.click(screen.getByRole('button', { name: /\+ Log Mock Test/i }));
    const dialog = screen.getByRole('dialog', { name: /Log New Mock Test/i });

    const labelInput = within(dialog).getByLabelText('Test Label') as HTMLInputElement;
    const scoreInput = within(dialog).getByLabelText('Score Obtained') as HTMLInputElement;
    const minsInput = within(dialog).getByLabelText('Minutes') as HTMLInputElement;

    // Draft '-' and '' typing are preserved without snapping
    fireEvent.change(scoreInput, { target: { value: '-' } });
    expect(scoreInput.value).toBe('-');
    fireEvent.change(minsInput, { target: { value: '' } });
    expect(minsInput.value).toBe('');

    // Submit with blank label, invalid score '-', and empty minutes -> per-field aria-invalid + aria-describedby + single role="alert"
    fireEvent.submit(dialog.querySelector('form')!);
    expect(within(dialog).getAllByRole('alert')).toHaveLength(1);

    for (const input of [labelInput, scoreInput, minsInput]) {
      expect(input).toHaveAttribute('aria-invalid', 'true');
      const errId = input.getAttribute('aria-describedby');
      expect(errId).toBeTruthy();
      expect(document.getElementById(errId!)).toBeInTheDocument();
    }

    // Typing valid values clears per-field aria-invalid
    fireEvent.change(labelInput, { target: { value: 'MT-M3' } });
    fireEvent.change(scoreInput, { target: { value: '-2.5' } });
    fireEvent.change(minsInput, { target: { value: '120' } });
    expect(labelInput).not.toHaveAttribute('aria-invalid', 'true');
    expect(scoreInput).not.toHaveAttribute('aria-invalid', 'true');
    expect(minsInput).not.toHaveAttribute('aria-invalid', 'true');
  });

  it('validates BlunderBookPanel, SprintPanel, TestSeriesPanel, and StudyPlanPanel with FieldError and optional #plan-goal', () => {
    render(<TrackerView />);

    // 1. BlunderBookPanel per-field aria-invalid + single role="alert"
    fireEvent.click(screen.getByRole('tab', { name: /Blunder Book/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Add Blunder' }));
    const blunderDialog = screen.getByRole('dialog', { name: /Add Blunder Entry/i });
    fireEvent.click(within(blunderDialog).getByRole('button', { name: 'Save Blunder' }));

    const titleInput = within(blunderDialog).getByLabelText(/Concept \/ Question Reference/i);
    const noteInput = within(blunderDialog).getByLabelText(/What Went Wrong & Prevention Rule/i);
    expect(within(blunderDialog).getAllByRole('alert')).toHaveLength(1);
    expect(titleInput).toHaveAttribute('aria-invalid', 'true');
    expect(noteInput).toHaveAttribute('aria-invalid', 'true');
    expect(document.getElementById(titleInput.getAttribute('aria-describedby')!)).toBeInTheDocument();
    expect(document.getElementById(noteInput.getAttribute('aria-describedby')!)).toBeInTheDocument();
    fireEvent.click(within(blunderDialog).getByRole('button', { name: 'Cancel' }));

    // 2. SprintPanel Edit modal per-field aria-invalid on cor > att
    fireEvent.click(screen.getByRole('tab', { name: /40-Day Sprint/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Edit Day 1' }));
    const sprintDialog = screen.getByRole('dialog');
    const corInput = within(sprintDialog).getByLabelText('PYQs Correct');
    const attInput = within(sprintDialog).getByLabelText('PYQs Attempted');
    fireEvent.change(corInput, { target: { value: '10' } });
    fireEvent.change(attInput, { target: { value: '5' } });
    fireEvent.click(within(sprintDialog).getByRole('button', { name: 'Save Changes' }));
    expect(within(sprintDialog).getAllByRole('alert')).toHaveLength(1);
    expect(corInput).toHaveAttribute('aria-invalid', 'true');
    expect(attInput).toHaveAttribute('aria-invalid', 'true');
    fireEvent.click(within(sprintDialog).getByRole('button', { name: 'Cancel' }));

    // 3. TestSeriesPanel allows blank marks and validates out-of-range marks per-field
    fireEvent.click(screen.getByRole('tab', { name: /Test Series/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Log Score for ME-TW-01' }));
    const tsDialog = screen.getByRole('dialog');
    const marksInput = within(tsDialog).getByLabelText(/Marks Obtained/i);
    fireEvent.change(marksInput, { target: { value: '999' } });
    fireEvent.click(within(tsDialog).getByRole('button', { name: 'Save Test Log' }));
    expect(within(tsDialog).getAllByRole('alert')).toHaveLength(1);
    expect(marksInput).toHaveAttribute('aria-invalid', 'true');
    // Blank marks still allowed and saves cleanly
    fireEvent.change(marksInput, { target: { value: '' } });
    fireEvent.click(within(tsDialog).getByRole('button', { name: 'Save Test Log' }));
    expect(screen.queryByRole('dialog')).toBeNull();

    // 4. StudyPlanPanel keeps #plan-goal optional and validates #plan-mins (1..1440)
    fireEvent.click(screen.getByRole('tab', { name: /30-Day Plan/i }));
    const goalInput = screen.getByLabelText(/^Goal$/i) as HTMLInputElement;
    const minsInput = screen.getByLabelText(/Daily Minutes/i) as HTMLInputElement;
    const monCheckbox = screen.getByLabelText('Mon');
    expect(monCheckbox.closest('label')).toHaveClass('study-plan-day-chip');

    expect(goalInput.value).toBe('');
    fireEvent.click(screen.getByRole('button', { name: /Preview 30-day draft/i }));
    expect(screen.getByRole('status')).toHaveTextContent(/Draft ready/i);

    fireEvent.change(minsInput, { target: { value: '2000' } });
    expect(minsInput).toHaveAttribute('aria-invalid', 'true');
    const minsErrId = minsInput.getAttribute('aria-describedby');
    expect(minsErrId && document.getElementById(minsErrId)).toHaveTextContent(/1 and 1440/i);
  });
});
