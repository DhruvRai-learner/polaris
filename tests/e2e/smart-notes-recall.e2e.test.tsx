import { fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { storageAdapter } from '@/data/storage/storage-adapter';
import {
  coldStartReloadApp,
  mountApp,
  navigateViaShell,
  resetE2EState,
} from './helpers/e2e-harness';
import {
  openBlunderBookSection,
  openSyllabusGridTab,
} from './helpers/tracker-ui-helpers';

const UI_EMOJI_PATTERN = /[\u{1F300}-\u{1FAFF}]/u;

describe('Smart-Notes, Active Recall & Wikilinks E2E (FA-2 & FA-3 / R3 Tiers 1–2)', { timeout: 60000 }, () => {
  beforeEach(() => {
    resetE2EState();
  });

  afterEach(() => {
    resetE2EState();
  });

  it('[FA2-T1.1] PracticeView Practice Mode ActiveRecall occludes answer/steps by default and reveals individually with aria-expanded', () => {
    mountApp('/practice');

    fireEvent.click(screen.getByRole('button', { name: /Show Solution and Working/i }));

    // ActiveRecall toggle buttons start collapsed (aria-expanded="false")
    const recallToggles = screen
      .getAllByRole('button', { name: /Reveal/i })
      .filter((btn) => btn.hasAttribute('aria-expanded') && !/Reveal All/i.test(btn.textContent || ''));

    expect(recallToggles.length).toBeGreaterThanOrEqual(1);
    const firstToggle = recallToggles[0]!;
    expect(firstToggle).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(firstToggle);
    expect(firstToggle).toHaveAttribute('aria-expanded', 'true');

    // Other occluded items remain unexpanded if multiple exist
    if (recallToggles.length > 1) {
      expect(recallToggles[1]).toHaveAttribute('aria-expanded', 'false');
    }

    // Can re-hide individually
    fireEvent.click(firstToggle);
    expect(firstToggle).toHaveAttribute('aria-expanded', 'false');
  });

  it('[FA2-T1.2] Reveal All / Hide All toggles all ActiveRecall blocks across PracticeView, MissionsView, and BlunderBookPanel', () => {
    // 1. PracticeView
    mountApp('/practice');
    fireEvent.click(screen.getByRole('button', { name: /Show Solution and Working/i }));

    const practiceRevealAll = screen.getByRole('button', { name: /^Reveal All$/i });
    fireEvent.click(practiceRevealAll);

    const expandedToggles = screen
      .getAllByRole('button')
      .filter((btn) => btn.getAttribute('aria-expanded') === 'true');
    expect(expandedToggles.length).toBeGreaterThanOrEqual(1);

    const practiceHideAll = screen.getByRole('button', { name: /^Hide All$/i });
    fireEvent.click(practiceHideAll);

    const collapsedAfterHide = screen
      .getAllByRole('button')
      .filter((btn) => btn.getAttribute('aria-expanded') === 'false');
    expect(collapsedAfterHide.length).toBeGreaterThanOrEqual(1);

    // 2. MissionsView
    navigateViaShell(/^Missions$/i);
    window.history.pushState({}, '', '/missions?topicId=networks-kcl-kvl-theorems');
    fireEvent(window, new PopStateEvent('popstate'));

    const missionRevealAll = screen.getByRole('button', { name: /^Reveal All$/i });
    fireEvent.click(missionRevealAll);
    expect(screen.getByRole('button', { name: /^Hide All$/i })).toBeInTheDocument();

    // 3. BlunderBookPanel
    storageAdapter.addBlunder({
      subject: 'Networks',
      errorType: 'Conceptual',
      title: 'Thevenin Dependent Source Trap',
      note: 'Symptom: Wrong Rth. Fix: Use 1V test source with independent sources deactivated.',
    });
    navigateViaShell(/^Tracker$/i);
    openBlunderBookSection();
    const blunderRevealAll = screen.getByRole('button', { name: /^Reveal All$/i });
    fireEvent.click(blunderRevealAll);
    expect(screen.getByRole('button', { name: /^Hide All$/i })).toBeInTheDocument();
  });

  it('[FA2-T2.1 & FA2-T2.2] Strict Exam Mode locks ActiveRecall/solutions/Feynman/Trap/Copy AI Prompt until submit, then unlocks post-submit read-only', () => {
    mountApp('/practice');

    // Open solution in Practice Mode first
    fireEvent.click(screen.getByRole('button', { name: /Show Solution and Working/i }));
    expect(screen.getByRole('button', { name: /^Reveal All$/i })).toBeInTheDocument();

    // Switch to Exam Mode -> everything solution/Smart-Notes/AI-prompt related is strictly removed from DOM
    fireEvent.click(screen.getByRole('button', { name: /^Exam Mode$/i }));
    expect(screen.queryByRole('button', { name: /Show Solution and Working/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Reveal All$/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Copy AI Prompt/i })).toBeNull();
    expect(screen.queryByText(/Feynman Gap-Check/i)).toBeNull();
    expect(screen.queryByText(/Mistake \/ Trap Warning/i)).toBeNull();

    // Answer Q1 wrong (A), Q2 right (A), Q3 NAT (500), Q4 MSQ (A,B,C)
    fireEvent.click(screen.getByRole('button', { name: /^A(?:\s|$|\d)/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Go to Question 2' }));
    fireEvent.click(screen.getByRole('button', { name: /^A(?:\s|$|\d)/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Go to Question 3' }));
    fireEvent.change(screen.getByLabelText(/Enter numerical value:/i), { target: { value: '500' } });
    fireEvent.click(screen.getByRole('button', { name: 'Go to Question 4' }));
    fireEvent.click(screen.getByRole('button', { name: /^A(?:\s|$|\d)/i }));
    fireEvent.click(screen.getByRole('button', { name: /^B(?:\s|$|\d)/i }));
    fireEvent.click(screen.getByRole('button', { name: /^C(?:\s|$|\d)/i }));

    // Submit Exam -> score intact (4.67 / 6), solutions & Active Recall unlock
    fireEvent.click(screen.getByRole('button', { name: /Submit and Score/i }));
    expect(screen.getByText(/4\.67/)).toBeInTheDocument();
    expect(screen.getByText('4 of 10 questions scored')).toBeInTheDocument();

    // Navigate back to Q1 and verify post-submit unlock + read-only response lock
    fireEvent.click(screen.getByRole('button', { name: 'Go to Question 1' }));
    expect(screen.getByRole('button', { name: /Show Solution and Working/i })).toBeInTheDocument();
    expect(screen.getByTestId('mistake-root-cause-panel')).toBeInTheDocument();

    // Clicking option B post-submit in Exam Mode must NOT change submitted score or recorded response
    fireEvent.click(screen.getByRole('button', { name: /^B(?:\s|$|\d)/i }));
    expect(storageAdapter.getAttempts()[0]?.scoredTotal).toBeCloseTo(4.67, 2);
  });

  it('[FA2-T2.3] Unverified questions (Q7 needs-review, Q10 none) show Under verification and reviewNotes cleanly without fabricating keys', () => {
    mountApp('/practice');

    // Q7 (needs-review)
    fireEvent.click(screen.getByRole('button', { name: 'Go to Question 7' }));
    expect(screen.getByText(/Question Review Note:/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Show Solution and Working/i }));
    const revealAllQ7 = screen.queryByRole('button', { name: /^Reveal All$/i });
    if (revealAllQ7) fireEvent.click(revealAllQ7);
    expect(screen.getByText(/Under verification/i)).toBeInTheDocument();

    // Q10 (none)
    fireEvent.click(screen.getByRole('button', { name: 'Go to Question 10' }));
    fireEvent.click(screen.getByRole('button', { name: /Show Solution and Working/i }));
    const revealAllQ10 = screen.queryByRole('button', { name: /^Reveal All$/i });
    if (revealAllQ10) fireEvent.click(revealAllQ10);
    expect(screen.getByText(/Under verification/i)).toBeInTheDocument();
  });

  it('[FA2-T1.3 & FA2-T1.4] Feynman Gap-Check & Mistake/Trap callouts pair with root-cause chips without altering scoreAttempt', () => {
    mountApp('/practice');

    // Submit wrong Q1 (A) to surface root-cause panel & Mistake/Trap callout
    fireEvent.click(screen.getByRole('button', { name: /^A(?:\s|$|\d)/i }));
    fireEvent.click(screen.getByRole('button', { name: /Submit and Score/i }));

    expect(screen.getByTestId('mistake-root-cause-panel')).toBeInTheDocument();
    const chip = screen.getByTestId('root-cause-misread_trap');
    fireEvent.click(chip);
    expect(chip).toHaveAttribute('aria-pressed', 'true');
    expect(storageAdapter.getMistakeRootCause('gate-ec-2024-q1')).toBe('misread_trap');

    // Feynman Gap-Check callout renders without altering scored total (-0.33)
    fireEvent.click(screen.getByRole('button', { name: /Show Solution and Working/i }));
    expect(screen.getByText(/Feynman Gap-Check/i)).toBeInTheDocument();
    expect(screen.getByText(/Mistake \/ Trap Warning/i)).toBeInTheDocument();

    const feynmanInput = screen.getByLabelText(/Feynman Gap-Check/i) as HTMLInputElement | HTMLTextAreaElement;
    fireEvent.change(feynmanInput, {
      target: { value: 'Rth is Voc divided by Isc after turning off independent sources.' },
    });
    const saveFeynmanBtn = screen.getByRole('button', { name: /Save Feynman|Check Understanding/i });
    fireEvent.click(saveFeynmanBtn);

    expect(storageAdapter.getAttempts()[0]?.scoredTotal).toBeCloseTo(-0.33, 2);
  });

  it('[FA2-T2.4 & FA2-T2.5] Empty Feynman/note input triggers inline validation guard, and CBT shortcuts are isolated while typing', () => {
    mountApp('/practice');
    fireEvent.click(screen.getByRole('button', { name: /Show Solution and Working/i }));

    const feynmanInput = screen.getByLabelText(/Feynman Gap-Check/i) as HTMLInputElement | HTMLTextAreaElement;
    // Focus Feynman input and attempt whitespace submit -> inline validation guard
    fireEvent.change(feynmanInput, { target: { value: '   ' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Feynman|Check Understanding/i }));
    expect(feynmanInput).toHaveAttribute('aria-invalid', 'true');

    // Typing CBT hotkeys inside Feynman input must NOT trigger option select, review, or navigation
    feynmanInput.focus();
    for (const key of ['1', '2', '3', '4', 'c', 'm', 'n', 'p']) {
      fireEvent.keyDown(feynmanInput, { key });
    }
    expect(screen.getByText('Question 1')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /☆ Mark for Review/i })).toBeInTheDocument();
  });

  it('[FA2-T1.5] Ahrens+PARA NoteTier badges, SOI scaffold, and Syllabus Grid Edit Note persist across coldStartReloadApp without emojis', async () => {
    const { unmount } = mountApp('/tracker');
    openSyllabusGridTab();

    const editNoteBtns = screen.getAllByRole('button', { name: /Edit Note/i });
    expect(editNoteBtns.length).toBeGreaterThan(0);
    fireEvent.click(editNoteBtns[0]!);

    const noteDialog = screen.getByRole('dialog');
    const tierSelect = within(noteDialog).getByLabelText(/Note Tier/i) as HTMLSelectElement;
    fireEvent.change(tierSelect, { target: { value: 'rapid-revision' } });

    const coreClaimInput = within(noteDialog).getByLabelText(/Core Claim in Own Words/i);
    const boundaryInput = within(noteDialog).getByLabelText(/Boundary Conditions/i);
    const connectedInput = within(noteDialog).getByLabelText(/Connected Concepts/i);

    fireEvent.change(coreClaimInput, {
      target: { value: 'Work-rate scales linearly with active workers and daily hours.' },
    });
    fireEvent.change(boundaryInput, {
      target: { value: 'Assumes constant per-worker productivity and no overhead loss.' },
    });
    fireEvent.change(connectedInput, {
      target: { value: '[[networks-kcl-kvl-theorems]]' },
    });

    fireEvent.click(within(noteDialog).getByRole('button', { name: /Save Note/i }));
    expect(UI_EMOJI_PATTERN.test(document.body.textContent || '')).toBe(false);

    unmount();
    const { renderResult } = await coldStartReloadApp('/tracker');
    openSyllabusGridTab();
    expect(screen.getByText(/Rapid-Revision Visual/i)).toBeInTheDocument();
    expect(screen.getByText(/Work-rate scales linearly/i)).toBeInTheDocument();
    renderResult.unmount();
  });

  it('[FA3-T1.1, T1.2, T1.3, T1.4] [[wikilinks]] (ID, Title, Label, Blunder) and MissionsView KaTeX render and navigate cleanly', () => {
    // Seed a Syllabus Grid note & Blunder entry with all supported wikilink formats
    storageAdapter.updateProgress('eng-math-linear-algebra', {
      notes: 'Bridge to [[networks-kcl-kvl-theorems]] and [[KCL, KVL, Thevenin & Norton Theorems]] and [[networks-two-port-mpt|Two-Port MPT]]',
    });
    const addedBlunder = storageAdapter.addBlunder({
      subject: 'Networks',
      errorType: 'Formula',
      title: 'Norton vs Thevenin Sign',
      note: 'See [[networks-kcl-kvl-theorems]] before solving $V_{th} = I_{sc} R_{th}$.',
    });

    // 1. Check MissionsView renders KaTeX & wikilinks cleanly
    mountApp('/missions?topicId=networks-kcl-kvl-theorems');
    expect(screen.getByRole('heading', { name: /KCL, KVL, Thevenin & Norton Theorems/i })).toBeInTheDocument();
    expect(screen.getByText(/Permanent \/ Atomic/i)).toBeInTheDocument();

    // 2. Navigate from TrackerView BlunderBookPanel [[wikilink]] to /missions?topicId=...
    navigateViaShell(/^Tracker$/i);
    openBlunderBookSection();
    expect(document.querySelectorAll('.katex').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: addedBlunder.title }));
    const blunderCardLink = screen.getByRole('button', { name: 'KCL, KVL, Thevenin & Norton Theorems' });
    expect(blunderCardLink).toHaveClass('polaris-wikilink');
    fireEvent.click(blunderCardLink);
    expect(window.location.pathname).toBe('/missions');
    expect(window.location.search).toContain('topicId=networks-kcl-kvl-theorems');
    expect(screen.getByRole('heading', { name: /KCL, KVL, Thevenin & Norton Theorems/i })).toBeInTheDocument();

    // 3. Navigate from Syllabus Grid piped/title [[wikilink]] & blunder [[blunder:<id>]] link
    storageAdapter.updateProgress('eng-math-calculus', {
      notes: `Compare [[networks-two-port-mpt|Two-Port MPT]] with [[blunder:${addedBlunder.id}|Blunder Reference]]`,
    });
    navigateViaShell(/^Tracker$/i);
    openSyllabusGridTab();

    const linearAlgebraRow = screen.getByText(/Linear Algebra: Eigenvalues & Cayley-Hamilton/i).closest('tr')!;
    const references = within(linearAlgebraRow).getAllByRole('button', { name: 'KCL, KVL, Thevenin & Norton Theorems' });
    expect(references).toHaveLength(2);
    for (const reference of references) expect(reference).toHaveClass('polaris-wikilink');

    const calculusRow = screen.getByText(/Calculus: Maxima\/Minima & Vector Calculus/i).closest('tr')!;
    const pipedLink = within(calculusRow).getByRole('button', { name: /^Two-Port MPT$/i });
    fireEvent.click(pipedLink);
    expect(window.location.pathname).toBe('/missions');
    expect(window.location.search).toContain('topicId=networks-two-port-mpt');

    navigateViaShell(/^Tracker$/i);
    openSyllabusGridTab();
    const calculusRowReloaded = screen.getByText(/Calculus: Maxima\/Minima & Vector Calculus/i).closest('tr')!;
    const blunderRefLink = within(calculusRowReloaded).getByRole('button', { name: /^Blunder Reference$/i });
    fireEvent.click(blunderRefLink);
    expect(window.location.pathname).toBe('/tracker');
    expect(window.location.search).toContain(`blunderId=${addedBlunder.id}`);
  });

  it('[FA3-T2.1, T2.2, T2.3] Unresolved [[nonexistent-topic-xyz]], empty/broken brackets, XSS payloads, and $x \\in [[0, 1]]$ math delimiters are handled safely', () => {
    storageAdapter.addBlunder({
      subject: 'Signals and Systems',
      errorType: 'Conceptual',
      title: 'Adversarial Wikilink & Math Delimiter Case',
      note: [
        'Missing: [[nonexistent-topic-xyz]]',
        'Empty: [[   ]] and unclosed [[broken',
        'Math interval: $x \\in [[0, 1]]$',
        'XSS link: [[<img src=x onerror=alert(1)>]] and [[javascript:alert(1)]]',
        'XSS script: $y^2$<script>alert(1)</script>',
      ].join(' | '),
    });

    mountApp('/tracker');
    openBlunderBookSection();

    fireEvent.click(screen.getByRole('button', { name: 'Adversarial Wikilink & Math Delimiter Case' }));

    // Zero script tags or onerror handlers or javascript: hrefs
    expect(document.querySelectorAll('script')).toHaveLength(0);
    expect(document.querySelectorAll('[onerror]')).toHaveLength(0);
    expect(document.querySelectorAll('a[href^="javascript:"]')).toHaveLength(0);

    // Math delimiter $x \in [[0, 1]]$ rendered inside KaTeX, NOT split into a wikilink button
    expect(document.querySelectorAll('.katex').length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: /^0, 1$/i })).toBeNull();

    // Unresolved [[nonexistent-topic-xyz]] renders safely with unresolved class/label and opens inline popover on click
    const unresolvedBtn = screen.getByRole('button', { name: /nonexistent-topic-xyz.*unlinked/i });
    expect(unresolvedBtn).toHaveClass('polaris-wikilink--unresolved');
    fireEvent.click(unresolvedBtn);
    expect(screen.getByText(/Unlinked reference/i)).toBeInTheDocument();
  });
});
