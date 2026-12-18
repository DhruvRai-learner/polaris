import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { storageAdapter } from '@/data/storage/storage-adapter';
import { TrackerView } from '@/features/tracker/TrackerView';
import { BlunderBookPanel } from '@/features/tracker/BlunderBookPanel';
import { CommandSearch } from '@/app/CommandSearch';

const UI_EMOJI_PATTERN = /[\u{1F300}-\u{1FAFF}]/u;

describe('M4 TrackerView & BlunderBookPanel Smart-Notes, Active Recall & URL Sync', () => {
  beforeEach(() => {
    window.localStorage.clear();
    storageAdapter.deleteAccountData();
  });

  it('mounts TrackerView safely outside a Router and edits/persists Syllabus Grid Smart Notes across remount', () => {
    const { unmount } = render(<TrackerView />);

    const editNoteBtns = screen.getAllByRole('button', { name: 'Edit Note' });
    expect(editNoteBtns.length).toBeGreaterThan(0);
    expect(editNoteBtns[0]).toHaveClass('tracker-edit-note-btn');

    fireEvent.click(editNoteBtns[0]!);

    const dialog = screen.getByRole('dialog', { name: /Edit Smart Note:/i });
    const tierSelect = within(dialog).getByLabelText(/Note Tier/i) as HTMLSelectElement;
    const coreClaimInput = within(dialog).getByLabelText(/Core Claim in Own Words/i);
    const boundaryInput = within(dialog).getByLabelText(/Boundary Conditions/i);
    const connectedInput = within(dialog).getByLabelText(/Connected Concepts/i);
    const feynmanInput = within(dialog).getByLabelText(/Feynman Gap-Check/i);

    fireEvent.change(tierSelect, { target: { value: 'rapid-revision' } });
    fireEvent.change(coreClaimInput, {
      target: { value: 'Work-rate scales linearly with active workers and daily hours.' },
    });
    fireEvent.change(boundaryInput, {
      target: { value: 'Assumes constant per-worker productivity and zero handoff overhead.' },
    });
    fireEvent.change(connectedInput, {
      target: { value: '[[networks-kcl-kvl-theorems]]' },
    });
    fireEvent.change(feynmanInput, {
      target: { value: 'Think of parallel current sources feeding a shared load.' },
    });

    const saveBtn = within(dialog).getByRole('button', { name: 'Save Note' });
    expect(saveBtn).toHaveClass('tracker-save-note-btn');
    fireEvent.click(saveBtn);

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText('Rapid-Revision Visual')).toBeInTheDocument();
    expect(
      screen.getByText('Work-rate scales linearly with active workers and daily hours.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Assumes constant per-worker productivity and zero handoff overhead.'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'KCL, KVL, Thevenin & Norton Theorems' }),
    ).toHaveClass('polaris-wikilink');
    expect(
      screen.getByText('Think of parallel current sources feeding a shared load.'),
    ).toBeInTheDocument();

    const bodyText = document.body.textContent ?? '';
    expect(UI_EMOJI_PATTERN.test(bodyText)).toBe(false);
    expect(bodyText).not.toContain('\u2014');

    unmount();

    // Fresh remount verifies persistence via storageAdapter
    render(<TrackerView />);
    expect(screen.getByText('Rapid-Revision Visual')).toBeInTheDocument();
    expect(
      screen.getByText('Work-rate scales linearly with active workers and daily hours.'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'KCL, KVL, Thevenin & Norton Theorems' }),
    ).toBeInTheDocument();
  });

  it('syncs ?tab=blunders&blunderId=<id> inside MemoryRouter and highlights target blunder without hiding others', () => {
    const added = storageAdapter.addBlunder({
      subject: 'Networks',
      errorType: 'Formula',
      title: 'Two-Port Z-Parameter Symmetry Check',
      note: 'Check $Z_{12} = Z_{21}$ for reciprocal networks and link [[networks-two-port-mpt|Two-Port MPT]].',
    });
    storageAdapter.addBlunder({
      subject: 'Control Systems',
      errorType: 'Conceptual',
      title: 'Other Unrelated Blunder Card',
      note: 'Keep Nyquist contour clockwise check clear.',
    });

    render(
      <MemoryRouter initialEntries={[`/tracker?tab=blunders&blunderId=${added.id}`]}>
        <CommandSearch />
        <Routes>
          <Route path="/tracker" element={<TrackerView />} />
        </Routes>
      </MemoryRouter>,
    );

    const blunderTab = screen.getByRole('tab', { name: /Blunder Book/i });
    expect(blunderTab).toHaveAttribute('aria-selected', 'true');

    const highlightedCard = document.querySelector(
      `[data-blunder-id="${added.id}"]`,
    ) as HTMLElement | null;
    expect(highlightedCard).not.toBeNull();
    expect(highlightedCard).toHaveAttribute('data-highlighted', 'true');
    expect(highlightedCard).toHaveClass('tracker-blunder-card--highlighted');
    expect(within(highlightedCard!).getByRole('button', { name: added.title })).toHaveAttribute('aria-expanded', 'true');

    // Open a sibling blunder card, collapse the target card, then repeat CommandSearch jump
    const siblingBtn = screen.getByRole('button', { name: 'Other Unrelated Blunder Card' });
    fireEvent.click(siblingBtn);
    expect(siblingBtn).toHaveAttribute('aria-expanded', 'true');

    fireEvent.click(screen.getByRole('button', { name: added.title }));
    expect(screen.getByRole('button', { name: added.title })).toHaveAttribute('aria-expanded', 'false');

    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    const search = screen.getByRole('combobox', { name: /Search topics/ });
    fireEvent.change(search, { target: { value: added.title } });
    fireEvent.keyDown(search, { key: 'Enter' });

    expect(screen.getByRole('button', { name: added.title })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: 'Other Unrelated Blunder Card' })).toHaveAttribute('aria-expanded', 'true');

    // Other blunder cards remain visible
    expect(screen.getByText('Other Unrelated Blunder Card')).toBeInTheDocument();
  });

  it('navigates from a Syllabus Grid [[blunder:<id>|Label]] wikilink to Blunder Book with that card highlighted', () => {
    const added = storageAdapter.addBlunder({
      subject: 'Signals and Systems',
      errorType: 'Silly',
      title: 'DTFT Periodicity Slip',
      note: 'Remember DTFT is periodic with $2\\pi$.',
    });

    storageAdapter.updateProgress('general-aptitude-verbal-reasoning', {
      notes: `Review [[blunder:${added.id}|Blunder Reference]] before timed drills.`,
    });

    render(
      <MemoryRouter initialEntries={['/tracker']}>
        <Routes>
          <Route path="/tracker" element={<TrackerView />} />
        </Routes>
      </MemoryRouter>,
    );

    const linkBtn = screen.getByRole('button', { name: 'Blunder Reference' });
    fireEvent.click(linkBtn);

    const blunderTab = screen.getByRole('tab', { name: /Blunder Book/i });
    expect(blunderTab).toHaveAttribute('aria-selected', 'true');

    const highlightedCard = document.querySelector(
      `[data-blunder-id="${added.id}"]`,
    ) as HTMLElement | null;
    expect(highlightedCard).toHaveAttribute('data-highlighted', 'true');
    expect(highlightedCard).toHaveClass('tracker-blunder-card--highlighted');
  });

  it('renders BlunderBookPanel Mistake / Trap badge, visible MathMarkdown notes (<0> & and $math$ + [[wikilinks]]), and ActiveRecall Reveal All / Hide All', () => {
    const plainSpecialNote =
      'Verify 20*log10(|G(jw)|) & phase = -180 + PM; watch for RHP zeros <0>';
    storageAdapter.addBlunder({
      subject: 'Control Systems',
      errorType: 'Formula',
      title: 'Special Characters Plain Note',
      note: plainSpecialNote,
    });
    storageAdapter.addBlunder({
      subject: 'Networks',
      errorType: 'Conceptual',
      title: 'Thevenin Math & Wikilink',
      note: 'See [[networks-kcl-kvl-theorems]] for $V_{th} = I_{sc} R_{th}$.',
      fixHeuristic: 'Deactivate independent sources and apply a 1V test source.',
      rederivationPrompt: 'Derive Rth with a dependent current source.',
    });

    render(<BlunderBookPanel blunders={storageAdapter.getBlunders()} />);
    expect(screen.queryByRole('button', { name: 'Reveal Solution' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Thevenin Math & Wikilink' }));
    fireEvent.click(screen.getByRole('button', { name: 'Special Characters Plain Note' }));

    // Mistake / Trap badge rendered
    expect(screen.getAllByText('Mistake / Trap').length).toBeGreaterThanOrEqual(2);

    // Plain special characters note and blunder title are visible and match uniquely
    expect(screen.getByText(/Special Characters Plain Note/i)).toBeInTheDocument();
    expect(screen.getByText(plainSpecialNote)).toBeInTheDocument();

    // Math and wikilinks render inside MathMarkdown
    expect(document.querySelectorAll('.katex').length).toBeGreaterThan(0);
    expect(
      screen.getByRole('button', { name: 'KCL, KVL, Thevenin & Norton Theorems' }),
    ).toHaveClass('polaris-wikilink');

    // ActiveRecall per-card toggles start collapsed
    const perCardToggles = screen.getAllByRole('button', {
      name: 'Reveal Solution',
    });
    expect(perCardToggles.length).toBeGreaterThanOrEqual(2);
    expect(perCardToggles[0]).toHaveAttribute('aria-expanded', 'false');
    expect(perCardToggles[1]).toHaveAttribute('aria-expanded', 'false');

    // Toggle one card independently
    fireEvent.click(perCardToggles[0]!);
    expect(perCardToggles[0]).toHaveAttribute('aria-expanded', 'true');
    expect(perCardToggles[1]).toHaveAttribute('aria-expanded', 'false');

    // Toolbar Reveal All / Hide All toggles all cards
    const revealAllBtn = screen.getByRole('button', { name: 'Reveal All' });
    fireEvent.click(revealAllBtn);
    for (const btn of screen.getAllByRole('button', {
      name: 'Hide Solution',
    })) {
      expect(btn).toHaveAttribute('aria-expanded', 'true');
    }

    const hideAllBtn = screen.getByRole('button', { name: 'Hide All' });
    fireEvent.click(hideAllBtn);
    for (const btn of screen.getAllByRole('button', {
      name: 'Reveal Solution',
    })) {
      expect(btn).toHaveAttribute('aria-expanded', 'false');
    }
  });
});
