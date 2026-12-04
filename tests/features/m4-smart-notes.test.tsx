import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { PracticeView } from '@/features/practice/PracticeView';
import { MissionsView } from '@/features/missions/MissionsView';
import { FocusView } from '@/features/focus/FocusView';
import { CountdownView } from '@/features/countdown/CountdownView';
import { storageAdapter } from '@/data/storage/storage-adapter';

describe('M4 Smart-Notes, Active Recall & MathMarkdown Feature Integration', () => {
  beforeEach(() => {
    storageAdapter.deleteAccountData();
    vi.useRealTimers();
  });

  describe('PracticeView Smart-Notes & Exam Mode Gate', () => {
    it('syncs URL query parameters (?tab=subject&subjectId=networks) and stays safe outside Router', () => {
      const { unmount } = render(
        <MemoryRouter initialEntries={['/practice?tab=subject&subjectId=networks']}>
          <PracticeView />
        </MemoryRouter>
      );

      expect(screen.getByRole('tab', { name: /Subject-wise/i })).toHaveAttribute('aria-selected', 'true');
      const subjectSelect = screen.getByLabelText(/Subject:/i) as HTMLSelectElement;
      expect(subjectSelect.value).toBe('networks');
      unmount();

      // Routerless mount safety
      render(<PracticeView />);
      expect(screen.getByRole('heading', { name: /PYQ Practice/i })).toBeInTheDocument();
    });

    it('strictly locks solutions, ActiveRecall, Feynman, Trap, and Copy AI Prompt in Exam Mode until submit, then unlocks read-only', () => {
      render(
        <MemoryRouter>
          <PracticeView />
        </MemoryRouter>
      );

      // Open solution in Practice Mode
      fireEvent.click(screen.getByRole('button', { name: /Show Solution and Working/i }));
      expect(screen.getByRole('button', { name: /^Reveal All$/i })).toBeInTheDocument();
      expect(screen.getByText(/Mistake \/ Trap Warning/i)).toBeInTheDocument();

      // Switch to Exam Mode -> clears showSolution and removes all solution/smart-note controls
      fireEvent.click(screen.getByRole('button', { name: /^Exam Mode$/i }));
      expect(screen.queryByRole('button', { name: /Show Solution and Working/i })).toBeNull();
      expect(screen.queryByRole('button', { name: /^Reveal All$/i })).toBeNull();
      expect(screen.queryByRole('button', { name: /Copy AI Prompt/i })).toBeNull();
      expect(screen.queryByRole('button', { name: /Start mission for this topic/i })).toBeNull();
      expect(screen.queryByText(/Feynman Gap-Check/i)).toBeNull();
      expect(screen.queryByText(/Mistake \/ Trap Warning/i)).toBeNull();

      // Answer Q1 wrong (A) and Q2 right (A)
      fireEvent.click(screen.getByRole('button', { name: /^A(?:\s|$|\d)/i }));
      fireEvent.click(screen.getByRole('button', { name: 'Go to Question 2' }));
      fireEvent.click(screen.getByRole('button', { name: /^A(?:\s|$|\d)/i }));

      fireEvent.click(screen.getByRole('button', { name: /Submit and Score/i }));
      const initialScore = storageAdapter.getAttempts()[0]?.scoredTotal;
      expect(initialScore).toBeCloseTo(0.67, 2);

      // Post-submit Exam Mode unlocks solution review
      fireEvent.click(screen.getByRole('button', { name: 'Go to Question 1' }));
      fireEvent.click(screen.getByRole('button', { name: /Show Solution and Working/i }));
      expect(screen.getByRole('button', { name: /^Reveal All$/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Copy AI Prompt/i })).toBeInTheDocument();
      expect(screen.getByText(/Mistake \/ Trap Warning/i)).toBeInTheDocument();

      // Clicking option B post-submit in Exam Mode does not alter score or attempt
      fireEvent.click(screen.getByRole('button', { name: /^B(?:\s|$|\d)/i }));
      expect(storageAdapter.getAttempts()[0]?.scoredTotal).toBeCloseTo(initialScore!, 2);
    });

    it('renders independent ActiveRecall items, Reveal All / Hide All, and keeps .katex mounted under occlusion', () => {
      render(
        <MemoryRouter>
          <PracticeView />
        </MemoryRouter>
      );

      fireEvent.click(screen.getByRole('button', { name: 'Go to Question 2' }));
      fireEvent.click(screen.getByRole('button', { name: /Show Solution and Working/i }));

      // .katex is mounted inside occluded Solution Working before reveal
      expect(document.querySelectorAll('.katex').length).toBeGreaterThan(1);

      const perItemToggles = screen
        .getAllByRole('button', { name: /Reveal/i })
        .filter((btn) => btn.hasAttribute('aria-expanded') && !/Reveal All/i.test(btn.textContent || ''));
      expect(perItemToggles.length).toBeGreaterThanOrEqual(2);
      expect(perItemToggles[0]).toHaveAttribute('aria-expanded', 'false');
      expect(perItemToggles[1]).toHaveAttribute('aria-expanded', 'false');

      // Independent toggle on item 0 leaves item 1 collapsed
      fireEvent.click(perItemToggles[0]!);
      expect(perItemToggles[0]).toHaveAttribute('aria-expanded', 'true');
      expect(perItemToggles[1]).toHaveAttribute('aria-expanded', 'false');

      // Reveal All / Hide All toggles all items
      fireEvent.click(screen.getByRole('button', { name: /^Reveal All$/i }));
      for (const btn of perItemToggles) {
        expect(btn).toHaveAttribute('aria-expanded', 'true');
      }
      fireEvent.click(screen.getByRole('button', { name: /^Hide All$/i }));
      for (const btn of perItemToggles) {
        expect(btn).toHaveAttribute('aria-expanded', 'false');
      }
    });

    it('shows Under verification for Q7 (needs-review) and Q10 (none) without fabricating keys', () => {
      render(
        <MemoryRouter>
          <PracticeView />
        </MemoryRouter>
      );

      // Q7 (needs-review)
      fireEvent.click(screen.getByRole('button', { name: 'Go to Question 7' }));
      expect(screen.getByText(/Question Review Note:/i)).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /Show Solution and Working/i }));
      fireEvent.click(screen.getByRole('button', { name: /^Reveal All$/i }));
      expect(screen.getByText(/Under verification/i)).toBeInTheDocument();

      // Q10 (none)
      fireEvent.click(screen.getByRole('button', { name: 'Go to Question 10' }));
      fireEvent.click(screen.getByRole('button', { name: /Show Solution and Working/i }));
      fireEvent.click(screen.getByRole('button', { name: /^Reveal All$/i }));
      expect(screen.getByText(/Under verification/i)).toBeInTheDocument();
    });

    it('validates Feynman whitespace-only input inline and isolates CBT keystrokes inside Feynman textarea', () => {
      render(
        <MemoryRouter>
          <PracticeView />
        </MemoryRouter>
      );

      fireEvent.click(screen.getByRole('button', { name: /Show Solution and Working/i }));
      expect(screen.getByText(/Feynman Gap-Check/i)).toBeInTheDocument();
      const feynmanInput = screen.getByLabelText(/Feynman Gap-Check/i) as HTMLTextAreaElement;

      // Whitespace-only submit sets aria-invalid="true" and FieldError
      fireEvent.change(feynmanInput, { target: { value: '   ' } });
      fireEvent.click(screen.getByRole('button', { name: /Save Feynman Check/i }));
      expect(feynmanInput).toHaveAttribute('aria-invalid', 'true');
      const errId = feynmanInput.getAttribute('aria-describedby');
      expect(errId).toBeTruthy();
      expect(document.getElementById(errId!)).toHaveTextContent(/plain-language explanation/i);

      // CBT hotkeys inside Feynman textarea are ignored
      feynmanInput.focus();
      for (const key of ['1', '2', '3', '4', 'c', 'm', 'n', 'p']) {
        fireEvent.keyDown(feynmanInput, { key });
      }
      expect(screen.getByText('Question 1')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /☆ Mark for Review/i })).toBeInTheDocument();

      // Valid input clears error and saves cleanly
      fireEvent.change(feynmanInput, {
        target: { value: 'Rth equals Voc divided by Isc with independent sources turned off.' },
      });
      fireEvent.click(screen.getByRole('button', { name: /Save Feynman Check/i }));
      expect(feynmanInput).not.toHaveAttribute('aria-invalid', 'true');
      expect(screen.getByText(/Saved locally/i)).toBeInTheDocument();
      expect(storageAdapter.getProgress('networks-kcl-kvl-theorems')?.feynmanNote).toBe(
        'Rth equals Voc divided by Isc with independent sources turned off.'
      );
    });
  });

  describe('MissionsView Smart-Notes & MathMarkdown', () => {
    it('renders NoteTierBadge, SOI scaffold, Feynman & Trap callouts, and ActiveRecallGroup with Reveal All / Hide All', () => {
      render(
        <MemoryRouter initialEntries={['/missions?topicId=networks-kcl-kvl-theorems']}>
          <MissionsView />
        </MemoryRouter>
      );

      expect(screen.getByRole('heading', { name: /KCL, KVL, Thevenin & Norton Theorems/i })).toBeInTheDocument();
      expect(screen.getByText(/Permanent \/ Atomic/i)).toBeInTheDocument();
      expect(screen.getByText(/SOI Rule Scaffold/i)).toBeInTheDocument();
      expect(screen.getByText(/Core Claim in Own Words/i)).toBeInTheDocument();
      expect(screen.getByText(/Boundary Conditions/i)).toBeInTheDocument();
      expect(screen.getByText(/Connected Concepts/i)).toBeInTheDocument();
      expect(screen.getByText(/Feynman Gap-Check \(Plain Intuition\)/i)).toBeInTheDocument();
      expect(screen.getByText(/Mistake \/ Trap Warning/i)).toBeInTheDocument();

      // Connected concepts render wikilink button
      const connectedSection = screen.getByText(/Connected Concepts/i).parentElement!;
      expect(within(connectedSection).getByRole('button')).toHaveClass('polaris-wikilink');

      // ActiveRecall Reveal All / Hide All
      const revealAllBtn = screen.getByRole('button', { name: /^Reveal All$/i });
      fireEvent.click(revealAllBtn);
      expect(screen.getByRole('button', { name: /^Hide All$/i })).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /^Hide All$/i }));
      expect(screen.getByRole('button', { name: /^Reveal All$/i })).toBeInTheDocument();
    });
  });

  describe('FocusView MathMarkdown & Non-Blocking Reflection', () => {
    it('renders step bodies with MathMarkdown and adds collapsible non-checkbox reflection keeping checkbox count at 3', () => {
      storageAdapter.startRun({
        id: 'run-m4-focus-test',
        kind: 'mission',
        topicId: 'networks-kcl-kvl-theorems',
        startedAt: new Date().toISOString(),
        deadlineAt: new Date(Date.now() + 45 * 60_000).toISOString(),
        limitMinutes: 45,
        awayMs: 0,
        studyChecklist: {},
      });

      render(<FocusView />);

      // Exactly 3 study-step checkboxes
      expect(screen.getAllByRole('checkbox')).toHaveLength(3);

      // Collapsible reflection disclosure button (not a checkbox)
      const reflectionToggle = screen.getByRole('button', {
        name: /Optional Feynman \/ Active Recall Reflection/i,
      });
      expect(reflectionToggle).toHaveAttribute('aria-expanded', 'false');

      fireEvent.click(reflectionToggle);
      expect(reflectionToggle).toHaveAttribute('aria-expanded', 'true');
      const reflectionTextarea = screen.getByLabelText(/Feynman \/ Active Recall Reflection/i);
      expect(reflectionTextarea).toBeInTheDocument();

      // Still exactly 3 checkboxes after expanding reflection
      expect(screen.getAllByRole('checkbox')).toHaveLength(3);

      // Finish and Score Session remains unconditionally enabled
      expect(screen.getByRole('button', { name: /Finish and Score Session/i })).toBeEnabled();
      expect(screen.getByTestId('focus-countdown-ring')).toBeInTheDocument();
      expect(screen.getByTestId('focus-countdown-circle')).toBeInTheDocument();
    });
  });

  describe('CountdownView Wikilink Suggestion', () => {
    it('renders a safe [[topic-id|Topic Name]] wikilink in .countdown-next-card inside Router', () => {
      render(
        <MemoryRouter>
          <CountdownView />
        </MemoryRouter>
      );

      const nextCard = screen.getByLabelText(/Next study move/i);
      const topicLink = within(nextCard).getByRole('button', { name: /Numerical Ability/i });
      expect(topicLink).toHaveClass('polaris-wikilink');
      expect(screen.getByText('Today')).toBeInTheDocument();
      expect(screen.getByText('Exam target')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Draw Next Mission/i })).toBeInTheDocument();
      expect(screen.getByText(/Next unmastered topic:/i)).toBeInTheDocument();
    });
  });
});
