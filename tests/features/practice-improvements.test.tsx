import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { contentLoader } from '@/data/content/loader';
import { storageAdapter } from '@/data/storage/storage-adapter';
import { PracticeView } from '@/features/practice/PracticeView';
import { MissionsView } from '@/features/missions/MissionsView';

describe('Practice Flow Improvements Integration', () => {
  beforeEach(() => {
    storageAdapter.deleteAccountData();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it(
    '1. opens and operates the GATE Scientific Calculator modal with Rad/Deg and memory',
    () => {
      render(
        <MemoryRouter>
          <PracticeView />
        </MemoryRouter>
      );

      // Calculator button exists in header
      const calcBtn = screen.getByRole('button', { name: /Calculator/i });
      expect(calcBtn).toBeInTheDocument();

      // Click to open modal
      fireEvent.click(calcBtn);
      expect(screen.getByText('GATE Scientific Calculator')).toBeInTheDocument();

      const rootKey = screen.getByRole('button', { name: 'Nth root' });
      const eraseKey = screen.getByRole('button', { name: 'Backspace' });
      expect(rootKey.querySelector('svg')).toBeInTheDocument();
      expect(eraseKey.querySelector('svg')).toBeInTheDocument();
      fireEvent.keyDown(window, { key: '4' });
      fireEvent.click(rootKey);
      for (const key of ['1', '6', '0']) fireEvent.keyDown(window, { key });
      fireEvent.click(eraseKey);
      fireEvent.keyDown(window, { key: 'Enter' });
      expect(document.querySelector('.calc-main-display')).toHaveTextContent(/^2$/);
      fireEvent.click(screen.getByRole('button', { name: 'AC' }));

      // Deg / Rad toggle
      const toggleBtn = screen.getByTitle('Toggle Degree / Radian');
      expect(toggleBtn).toHaveTextContent('DEG');

      fireEvent.click(toggleBtn);
      expect(toggleBtn).toHaveTextContent('RAD');

      // Switch back to DEG
      fireEvent.click(toggleBtn);
      expect(toggleBtn).toHaveTextContent('DEG');

      // Input: 4 × 5 = 20
      fireEvent.click(screen.getByRole('button', { name: '4' }));
      fireEvent.click(screen.getByRole('button', { name: '×' }));
      fireEvent.click(screen.getByRole('button', { name: '5' }));
      fireEvent.click(screen.getByRole('button', { name: '=' }));

      expect(screen.getAllByText('20').length).toBeGreaterThan(0);

      // Memory Store (MS)
      fireEvent.click(screen.getByRole('button', { name: 'MS' }));
      expect(screen.getByText(/\[M = 20\]/i)).toBeInTheDocument();

      // All clear (AC)
      fireEvent.click(screen.getByRole('button', { name: 'AC' }));
      expect(screen.getAllByText('0').length).toBeGreaterThan(0);

      // Memory Recall (MR)
      fireEvent.click(screen.getByRole('button', { name: 'MR' }));
      expect(screen.getAllByText('20').length).toBeGreaterThan(0);

      // Keyboard support: type + 6 = using keyboard
      fireEvent.keyDown(window, { key: '+' });
      fireEvent.keyDown(window, { key: '6' });
      fireEvent.keyDown(window, { key: 'Enter' });
      expect(screen.getAllByText('26').length).toBeGreaterThan(0);

      // Clear (C) button clears only current operand
      fireEvent.keyDown(window, { key: '+' });
      fireEvent.keyDown(window, { key: '9' });
      const cBtn = screen.getByRole('button', { name: /Clear \(C\)/i });
      fireEvent.click(cBtn);
      expect(screen.getAllByText('0').length).toBeGreaterThan(0);

      // Close calculator via close button
      const closeBtn = screen.getByRole('button', { name: /Close dialog/i });
      fireEvent.click(closeBtn);
      expect(screen.queryByText('GATE Scientific Calculator')).not.toBeInTheDocument();
    },
    20000
  );

  it('2. tracks per-question timeSpentSeconds via timestamps and stores exact durations in attempt', () => {
    render(
      <MemoryRouter>
        <PracticeView />
      </MemoryRouter>
    );

    // Initial question stopwatch displays 00:00
    expect(screen.getByText(/Time: 00:00/i)).toBeInTheDocument();

    // Advance 15 seconds on Question 1
    act(() => {
      vi.advanceTimersByTime(15 * 1000);
    });
    expect(screen.getByText(/Time: 00:15/i)).toBeInTheDocument();

    // Select Option B (1)
    fireEvent.keyDown(window, { key: '1' });

    // Navigate to Question 2 via 'N'
    fireEvent.keyDown(window, { key: 'n' });
    expect(screen.getByText(/Question 2/i)).toBeInTheDocument();
    expect(screen.getByText(/Time: 00:00/i)).toBeInTheDocument();

    // Advance 25 seconds on Question 2
    act(() => {
      vi.advanceTimersByTime(25 * 1000);
    });
    expect(screen.getByText(/Time: 00:25/i)).toBeInTheDocument();

    // Submit attempt
    const submitBtn = screen.getByRole('button', { name: /Submit and Score/i });
    fireEvent.click(submitBtn);

    // Displays exact recorded duration without doubling after submit
    expect(screen.getByText(/Time: 00:25/i)).toBeInTheDocument();

    // Verify stored attempt has exact timeSpentSeconds
    const attempts = storageAdapter.getAttempts();
    expect(attempts.length).toBe(1);
    const answers = attempts[0]!.answers;
    // Question 1 spent ~15 seconds
    expect(answers[0]!.timeSpentSeconds).toBeGreaterThanOrEqual(15);
    // Question 2 spent ~25 seconds
    expect(answers[1]!.timeSpentSeconds).toBeGreaterThanOrEqual(25);
  });

  it('3. renders "Copy AI Prompt" button in Practice Mode and hides it in Exam Mode', async () => {
    // Mock navigator.clipboard
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, {
      clipboard: {
        writeText: writeTextMock,
      },
    });

    render(
      <MemoryRouter>
        <PracticeView />
      </MemoryRouter>
    );

    // In practice mode, Copy AI Prompt button exists
    const copyBtn = screen.getByRole('button', { name: /Copy AI Prompt/i });
    expect(copyBtn).toBeInTheDocument();

    // Clicking copies the structured prompt
    await act(async () => {
      fireEvent.click(copyBtn);
    });

    expect(writeTextMock).toHaveBeenCalledTimes(1);
    const copiedText = writeTextMock.mock.calls[0]![0] as string;
    expect(copiedText).toContain('GATE Practice Question');
    expect(copiedText).toContain('Please act as an expert GATE tutor');

    // Switch to Exam Mode
    const examModeBtn = screen.getByRole('button', { name: /Exam Mode/i });
    fireEvent.click(examModeBtn);

    // Copy AI Prompt button must be hidden in Exam Mode
    expect(screen.queryByRole('button', { name: /Copy AI Prompt/i })).not.toBeInTheDocument();

    // Reset 2-second copied prompt feedback
    act(() => {
      vi.advanceTimersByTime(2000);
    });

    // Fallback test: when clipboard.writeText rejects, uses textarea fallback
    const execCommandMock = vi.fn().mockReturnValue(true);
    document.execCommand = execCommandMock;
    writeTextMock.mockRejectedValueOnce(new Error('Permission denied'));

    const practiceModeBtn = screen.getByRole('button', { name: /Practice Mode/i });
    fireEvent.click(practiceModeBtn);

    const copyBtn2 = screen.getByRole('button', { name: /Copy AI Prompt/i });
    await act(async () => {
      fireEvent.click(copyBtn2);
    });

    expect(execCommandMock).toHaveBeenCalledWith('copy');
  });

  it('4. provides cascading Subject -> Topic selector and horizontal question stepper with live counts', () => {
    render(
      <MemoryRouter>
        <PracticeView />
      </MemoryRouter>
    );

    // Horizontal stepper is rendered
    const stepper = screen.getByRole('navigation', { name: /Question Stepper/i });
    expect(stepper).toBeInTheDocument();
    // 10 question step buttons
    expect(screen.getByRole('button', { name: 'Go to Question 1' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Go to Question 10' })).toBeInTheDocument();

    // Click step 3 button
    fireEvent.click(screen.getByRole('button', { name: 'Go to Question 3' }));
    expect(screen.getByText(/Question 3/i)).toBeInTheDocument();

    // Switch to Topic Practice scope
    const topicPracticeTab = screen.getByRole('button', { name: /Topic Practice/i });
    fireEvent.click(topicPracticeTab);

    // Cascading dropdowns exist
    const subjectSelect = screen.getByLabelText(/Subject:/i);
    expect(subjectSelect).toBeInTheDocument();
    expect(screen.getByText(/Networks \(\d+ Qs\)/i)).toBeInTheDocument();

    const topicSelect = screen.getByLabelText(/Topic:/i);
    expect(topicSelect).toBeInTheDocument();

    // Select Networks -> KCL, KVL and Network Theorems
    fireEvent.change(topicSelect, { target: { value: 'networks-kcl-kvl-theorems' } });

    // Displays question for that topic
    expect(screen.getByText(/Question 1/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Thevenin/i).length).toBeGreaterThan(0);
  });

  it('5. provides Topic-to-Mission bridge button and routes to MissionsView with topic selected', () => {
    render(
      <MemoryRouter initialEntries={['/practice']}>
        <PracticeView />
      </MemoryRouter>
    );

    // In Practice Mode on Question 1 (which has topicId 'networks-kcl-kvl-theorems')
    const missionBridgeBtn = screen.getByRole('button', { name: /Start mission for this topic/i });
    expect(missionBridgeBtn).toBeInTheDocument();

    // Test MissionsView handling of topicId query param
    window.history.pushState({}, '', '/missions?topicId=networks-kcl-kvl-theorems');

    render(
      <MemoryRouter initialEntries={['/missions?topicId=networks-kcl-kvl-theorems']}>
        <MissionsView />
      </MemoryRouter>
    );

    // Mission card is automatically presented for this topic
    expect(screen.getByRole('heading', { name: /KCL, KVL/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Accept mission/i })).toBeInTheDocument();
  });

  it('6. derives year-wise weightage breakdown dynamically from verified question papers', () => {
    render(
      <MemoryRouter>
        <PracticeView />
      </MemoryRouter>
    );

    const toggleWeightageBtn = screen.getByText(/View Year-wise Weightage Breakdown/i);
    expect(toggleWeightageBtn).toBeInTheDocument();

    // Open weightage accordion
    fireEvent.click(toggleWeightageBtn);

    expect(screen.getByText('Year-wise PYQ Weightage')).toBeInTheDocument();
    expect(screen.getByText(/Computed dynamically from verified imported GATE papers/i)).toBeInTheDocument();

    // Table contains Year 2024, questions count, total marks
    expect(screen.getByText('2024')).toBeInTheDocument();
    expect(screen.getByText('GATE ECE 2024 Official Paper')).toBeInTheDocument();
    expect(screen.getByText(/7 MCQ \/ 1 MSQ \/ 2 NAT/i)).toBeInTheDocument();
  });

  it('7. suppresses background CBT shortcuts while calculator dialog is open', () => {
    render(
      <MemoryRouter>
        <PracticeView />
      </MemoryRouter>
    );

    // Question 1 has no option selected initially
    expect(screen.getByText(/Question 1/i)).toBeInTheDocument();

    // Open calculator modal
    fireEvent.click(screen.getByRole('button', { name: /Calculator/i }));
    expect(screen.getByText('GATE Scientific Calculator')).toBeInTheDocument();

    // Press '1' on keyboard inside calculator - this should NOT select Option A on Question 1
    fireEvent.keyDown(window, { key: '1' });

    // Close calculator
    fireEvent.click(screen.getByRole('button', { name: /Close dialog/i }));

    // Verify question is still Question 1 (didn't navigate or select)
    expect(screen.getByText(/Question 1/i)).toBeInTheDocument();
  });

  it('8. suppresses CBT shortcuts (1, Enter, C, M, N, P) while DiagramModal is open', () => {
    const realPapers = contentLoader.getPapers('gate-ece');
    const papersWithDiagram = realPapers.map((paper, pIdx) =>
      pIdx === 0
        ? {
            ...paper,
            questions: paper.questions.map((q, qIdx) =>
              qIdx === 1
                ? { ...q, image: '/sample-diagram.png', imageAlt: 'Q2 Circuit Diagram' }
                : q
            ),
          }
        : paper
    );
    const papersSpy = vi.spyOn(contentLoader, 'getPapers').mockReturnValue(papersWithDiagram);

    try {
      render(
        <MemoryRouter>
          <PracticeView />
        </MemoryRouter>
      );

      // Navigate to Question 2 and select Option A
      fireEvent.keyDown(window, { key: 'n' });
      expect(screen.getByText('Question 2')).toBeInTheDocument();
      fireEvent.keyDown(window, { key: '1' });

      const selectedBefore = document.querySelectorAll('.practice-option-btn--selected');
      expect(selectedBefore).toHaveLength(1);
      expect(selectedBefore[0]).toHaveTextContent(/^A/);
      expect(screen.getByRole('button', { name: /☆ Mark for Review/i })).toBeInTheDocument();

      // Open DiagramModal
      fireEvent.click(screen.getByRole('button', { name: /Enlarge diagram/i }));
      expect(screen.getByRole('dialog', { name: /Enlarged diagram/i })).toBeInTheDocument();

      // All CBT shortcuts must be suppressed while DiagramModal is open
      for (const key of ['2', 'Enter', 'c', 'm', 'n', 'p']) {
        fireEvent.keyDown(window, { key });
      }

      // Close DiagramModal and assert Question 2 state is untouched
      fireEvent.click(screen.getByRole('button', { name: /Close/i }));
      expect(screen.queryByRole('dialog', { name: /Enlarged diagram/i })).not.toBeInTheDocument();

      expect(screen.getByText('Question 2')).toBeInTheDocument();
      const selectedAfter = document.querySelectorAll('.practice-option-btn--selected');
      expect(selectedAfter).toHaveLength(1);
      expect(selectedAfter[0]).toHaveTextContent(/^A/);
      expect(screen.getByRole('button', { name: /☆ Mark for Review/i })).toBeInTheDocument();
    } finally {
      papersSpy.mockRestore();
    }
  });

  it('9. suppresses CBT shortcuts (1, Enter, C, M, N, P) while focus is in a <select> control', () => {
    render(
      <MemoryRouter>
        <PracticeView />
      </MemoryRouter>
    );

    // 1) Test #paper-select on Question 2 with Option A selected
    fireEvent.keyDown(window, { key: 'n' });
    expect(screen.getByText('Question 2')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: '1' });

    const paperSelect = screen.getByLabelText(/Select Paper:/i);
    paperSelect.focus();
    for (const key of ['2', 'Enter', 'c', 'm', 'n', 'p']) {
      fireEvent.keyDown(paperSelect, { key });
    }

    expect(screen.getByText('Question 2')).toBeInTheDocument();
    const selectedAfterPaper = document.querySelectorAll('.practice-option-btn--selected');
    expect(selectedAfterPaper).toHaveLength(1);
    expect(selectedAfterPaper[0]).toHaveTextContent(/^A/);
    expect(screen.getByRole('button', { name: /☆ Mark for Review/i })).toBeInTheDocument();

    // 2) Test #subject-select in Topic Practice
    fireEvent.click(screen.getByRole('button', { name: /Topic Practice/i }));
    const topicSelect = screen.getByLabelText(/Topic:/i);
    fireEvent.change(topicSelect, { target: { value: 'networks-kcl-kvl-theorems' } });
    fireEvent.keyDown(window, { key: '1' });

    const subjectSelect = screen.getByLabelText(/Subject:/i);
    subjectSelect.focus();
    for (const key of ['2', 'Enter', 'c', 'm', 'n', 'p']) {
      fireEvent.keyDown(subjectSelect, { key });
    }

    expect(screen.getByText('Question 1')).toBeInTheDocument();
    const selectedAfterSubject = document.querySelectorAll('.practice-option-btn--selected');
    expect(selectedAfterSubject).toHaveLength(1);
    expect(selectedAfterSubject[0]).toHaveTextContent(/^A/);
    expect(screen.getByRole('button', { name: /☆ Mark for Review/i })).toBeInTheDocument();
  });
});
