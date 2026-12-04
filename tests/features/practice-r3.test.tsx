import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { PracticeView } from '@/features/practice/PracticeView';
import { storageAdapter } from '@/data/storage/storage-adapter';

describe('Practice Screen CBT & Tabs Enhancements (R3)', () => {
  beforeEach(() => {
    storageAdapter.deleteAccountData();
  });

  it('renders all 4 navigable tabs: Topic-wise, Subject-wise, Year-wise, and Mistakes', () => {
    render(
      <MemoryRouter>
        <PracticeView />
      </MemoryRouter>
    );

    // Verify all 4 tabs exist in tablist
    expect(screen.getByRole('tab', { name: /Topic-wise/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Subject-wise/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Year-wise/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Mistakes/i })).toBeInTheDocument();

    // Clicking Subject-wise tab activates subject dropdown
    fireEvent.click(screen.getByRole('tab', { name: /Subject-wise/i }));
    expect(screen.getByRole('tab', { name: /Subject-wise/i })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByLabelText(/Subject:/i)).toBeInTheDocument();

    // Clicking Mistakes tab when empty shows empty state
    fireEvent.click(screen.getByRole('tab', { name: /Mistakes/i }));
    expect(screen.getByRole('tab', { name: /Mistakes/i })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText(/No Missed Questions in Queue/i)).toBeInTheDocument();
  });

  it('supports Enter (Save & Next) and C (Clear Response) CBT shortcuts', () => {
    render(
      <MemoryRouter>
        <PracticeView />
      </MemoryRouter>
    );

    // Initial question is Question 1
    expect(screen.getByText(/Question 1/i)).toBeInTheDocument();

    // Press '1' to select option A
    fireEvent.keyDown(window, { key: '1' });

    // Press 'c' to clear response
    fireEvent.keyDown(window, { key: 'c' });

    // Press '2' to select option B
    fireEvent.keyDown(window, { key: '2' });

    // Press 'Enter' to Save & Next -> advances to Question 2
    fireEvent.keyDown(window, { key: 'Enter' });
    expect(screen.getByText(/Question 2/i)).toBeInTheDocument();

    // Press 'P' to go back to Question 1
    fireEvent.keyDown(window, { key: 'p' });
    expect(screen.getByText(/Question 1/i)).toBeInTheDocument();
  });

  it('provides 1-click mistake root-cause classification tags in mistake review', () => {
    // Record a mistake for the first question
    storageAdapter.recordMistake('gate-ec-2024-q1');

    render(
      <MemoryRouter>
        <PracticeView />
      </MemoryRouter>
    );

    // Switch to Mistakes tab
    fireEvent.click(screen.getByRole('tab', { name: /Mistakes/i }));

    // Root-cause panel is displayed
    const panel = screen.getByTestId('mistake-root-cause-panel');
    expect(panel).toBeInTheDocument();

    const conceptualChip = screen.getByTestId('root-cause-conceptual_gap');
    const calculationChip = screen.getByTestId('root-cause-calculation_slip');
    const misreadChip = screen.getByTestId('root-cause-misread_trap');

    expect(conceptualChip).toBeInTheDocument();
    expect(calculationChip).toBeInTheDocument();
    expect(misreadChip).toBeInTheDocument();

    // Click Conceptual Gap chip
    fireEvent.click(conceptualChip);

    // Should now be marked active
    expect(conceptualChip).toHaveAttribute('aria-pressed', 'true');
    expect(storageAdapter.getMistakeRootCause('gate-ec-2024-q1')).toBe('conceptual_gap');

    // Click Calculation Slip chip
    fireEvent.click(calculationChip);
    expect(calculationChip).toHaveAttribute('aria-pressed', 'true');
    expect(conceptualChip).toHaveAttribute('aria-pressed', 'false');
    expect(storageAdapter.getMistakeRootCause('gate-ec-2024-q1')).toBe('calculation_slip');
  });

  it('toggles and untoggles Mark for Review using CBT shortcut M', () => {
    render(
      <MemoryRouter>
        <PracticeView />
      </MemoryRouter>
    );

    const markBtn = screen.getByRole('button', { name: /Mark.*for Review/i });
    expect(markBtn).toHaveTextContent('☆ Mark for Review');

    // Press 'm' to mark for review
    fireEvent.keyDown(window, { key: 'm' });
    expect(markBtn).toHaveTextContent('★ Marked for Review');

    // Press 'm' again to cleanly untoggle
    fireEvent.keyDown(window, { key: 'm' });
    expect(markBtn).toHaveTextContent('☆ Mark for Review');

    // Press 'M' (uppercase) to mark again
    fireEvent.keyDown(window, { key: 'M' });
    expect(markBtn).toHaveTextContent('★ Marked for Review');

    // Press 'M' (uppercase) again to cleanly untoggle
    fireEvent.keyDown(window, { key: 'M' });
    expect(markBtn).toHaveTextContent('☆ Mark for Review');
  });

  it('recovers cleanly from empty Mistakes queue via Switch to All Questions (Baseline Bug #1)', () => {
    render(
      <MemoryRouter>
        <PracticeView />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('tab', { name: /Mistakes/i }));
    expect(screen.getByText(/No Missed Questions in Queue/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Switch to All Questions/i }));
    expect(screen.getByRole('tab', { name: /Year-wise/i })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('button', { name: 'Go to Question 1' })).toBeInTheDocument();
  });

  it('recovers cleanly from empty Topic-wise selection via Switch to Full Papers (Baseline Bug #1)', () => {
    render(
      <MemoryRouter>
        <PracticeView />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('tab', { name: /Topic-wise/i }));
    const topicSelect = screen.getByLabelText(/Topic:/i) as HTMLSelectElement;
    // Choose a topic with 0 imported questions if available, or clear topic selection
    const emptyOpt = Array.from(topicSelect.options).find((o) => o.text.includes('(0 Qs)'));
    fireEvent.change(topicSelect, { target: { value: emptyOpt ? emptyOpt.value : '' } });

    expect(screen.getByText(/No Questions Loaded for this Topic/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Switch to Full Papers/i }));

    expect(screen.getByRole('tab', { name: /Year-wise/i })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('button', { name: 'Go to Question 1' })).toBeInTheDocument();
  });

  it('validates NAT input with FieldError without mutating scientific/decimal precision', () => {
    render(
      <MemoryRouter>
        <PracticeView />
      </MemoryRouter>
    );

    // Question 3 in gate-ec-2024 is NAT
    fireEvent.click(screen.getByRole('button', { name: 'Go to Question 3' }));
    const natInput = screen.getByLabelText(/Enter numerical value:/i) as HTMLInputElement;
    expect(natInput).toHaveClass('tabular-nums');
    expect(natInput).not.toHaveAttribute('aria-invalid', 'true');

    // Blur while empty -> inline FieldError
    fireEvent.blur(natInput);
    expect(natInput).toHaveAttribute('aria-invalid', 'true');
    const errId = natInput.getAttribute('aria-describedby');
    expect(errId).toBeTruthy();
    expect(document.getElementById(errId!)).toHaveTextContent(/Enter a numerical value/i);

    // Preserves scientific & trailing-decimal precision verbatim without clamping
    for (const val of ['1e-12', '-5.0', '0.06', '500.00']) {
      fireEvent.change(natInput, { target: { value: val } });
      expect(natInput.value).toBe(val);
      expect(natInput).not.toHaveAttribute('aria-invalid', 'true');
      expect(document.getElementById(errId!)).toBeNull();
    }

    // Clear Response clears validation error cleanly
    fireEvent.change(natInput, { target: { value: '' } });
    expect(natInput).toHaveAttribute('aria-invalid', 'true');
    fireEvent.click(screen.getByRole('button', { name: /Clear Response/i }));
    expect(natInput).not.toHaveAttribute('aria-invalid', 'true');
  });
});
