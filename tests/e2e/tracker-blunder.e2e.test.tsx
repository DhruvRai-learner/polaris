import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { storageAdapter } from '@/data/storage/storage-adapter';
import {
  hasTextOrDisplayValue,
  mountTrackerView,
  resetE2EState,
  setInputValue,
} from './helpers/e2e-harness';
import {
  findInputInScope,
  findRowOrCard,
  findSelectInScope,
  openBlunderBookSection,
  openSprintSection,
} from './helpers/tracker-ui-helpers';

describe('TrackerView UI E2E — Feature #9: Blunder Book UI (Tiers 1-2)', { timeout: 60000 }, () => {
  beforeEach(() => {
    resetE2EState();
  });

  afterEach(() => {
    cleanup();
    resetE2EState();
    vi.restoreAllMocks();
  });

  it('[Tier 1] displays seeded Sprint topic notes (Day 3 Eigenvalues, Day 16 Bode) and seeded mock actions', () => {
    mountTrackerView();
    openBlunderBookSection();

    const text = document.body.textContent ?? '';
    expect(text).toContain('Geometric multiplicity for repeated eigenvalue');
    expect(text).toContain('Bode magnitude slope transition points');
    expect(text).toContain('Redo Cayley-Hamilton & Z-transform ROC chapter tests');
  });

  it('[Tier 1] filters blunder entries by Subject', () => {
    mountTrackerView();
    openBlunderBookSection();

    const subjectSelect = findSelectInScope(document, /subject/i, /^Control Systems$/i);
    setInputValue(subjectSelect, 'Control Systems');

    const text = document.body.textContent ?? '';
    expect(text).toContain('Bode magnitude slope transition points');
    expect(text).not.toContain('Geometric multiplicity for repeated eigenvalue');
  });

  it('[Tier 1] filters blunder entries by Error Type (Conceptual, Silly, Formula)', () => {
    storageAdapter.addBlunder({
      subject: 'Analog Circuits',
      errorType: 'Formula',
      title: 'Colpitts Oscillator Frequency',
      note: 'Use series equivalent capacitance C1*C2/(C1+C2)',
    });
    storageAdapter.addBlunder({
      subject: 'Networks',
      errorType: 'Silly',
      title: 'Unit Prefix Slip',
      note: 'Convert mH to H before computing resonant frequency',
    });

    mountTrackerView();
    openBlunderBookSection();

    const typeSelect = findSelectInScope(document, /error\s*type|type/i, /^Formula$/i);
    setInputValue(typeSelect, 'Formula');

    expect(screen.getByText(/Colpitts Oscillator Frequency/i)).toBeInTheDocument();
    expect(screen.queryByText(/Unit Prefix Slip/i)).not.toBeInTheDocument();

    setInputValue(typeSelect, 'Silly');
    expect(screen.getByText(/Unit Prefix Slip/i)).toBeInTheDocument();
    expect(screen.queryByText(/Colpitts Oscillator Frequency/i)).not.toBeInTheDocument();
  });

  it('[Tier 1] toggles Resolve status and filters by Active vs Resolved', () => {
    mountTrackerView();
    openBlunderBookSection();

    const card = findRowOrCard(/Geometric multiplicity for repeated eigenvalue/i);
    const resolveToggle =
      within(card).queryByRole('checkbox', { name: /resolve/i }) ??
      within(card).getByRole('button', { name: /resolve/i });
    fireEvent.click(resolveToggle);

    const statusSelect = findSelectInScope(document, /resolution|status/i, /^Resolved$/i);
    setInputValue(statusSelect, 'Resolved');
    expect(screen.getByText(/Geometric multiplicity for repeated eigenvalue/i)).toBeInTheDocument();
    expect(screen.queryByText(/Bode magnitude slope transition points/i)).not.toBeInTheDocument();

    setInputValue(statusSelect, 'Active');
    expect(screen.queryByText(/Geometric multiplicity for repeated eigenvalue/i)).not.toBeInTheDocument();
    expect(screen.getByText(/Bode magnitude slope transition points/i)).toBeInTheDocument();
  });

  it('[Tier 1] adds a custom blunder entry via the Add Blunder modal', () => {
    mountTrackerView();
    openBlunderBookSection();

    const addBtn = screen.getByRole('button', { name: /add blunder|\+ add/i });
    fireEvent.click(addBtn);

    const dialog = screen.getByRole('dialog');
    const subjectSelect = findSelectInScope(dialog, /subject/i, /^Analog Circuits$/i);
    setInputValue(subjectSelect, 'Analog Circuits');

    const typeSelect = findSelectInScope(dialog, /error\s*type|type/i, /^Formula$/i);
    setInputValue(typeSelect, 'Formula');

    const titleInput = findInputInScope(dialog, /title|concept|reference/i, /concept|reference|title/i);
    setInputValue(titleInput, 'Miller Capacitance Gain Sign');

    const noteInput = findInputInScope(dialog, /note|mistake|what went wrong|description/i, /mistake|prevention|note/i);
    setInputValue(noteInput, 'Multiply Cgd by (1 - Av) with negative inverting gain');

    const submitBtn = within(dialog).getByRole('button', { name: /save|add|create|submit/i });
    fireEvent.click(submitBtn);

    expect(screen.getByText(/Miller Capacitance Gain Sign/i)).toBeInTheDocument();
    expect(storageAdapter.getBlunders().some((b) => b.title === 'Miller Capacitance Gain Sign')).toBe(true);
  });

  it('[Tier 2] Add Blunder modal rejects empty title or note with error message without adding entry', () => {
    mountTrackerView();
    openBlunderBookSection();

    const initialCount = storageAdapter.getBlunders().length;
    const addBtn = screen.getByRole('button', { name: /add blunder|\+ add/i });
    fireEvent.click(addBtn);

    const dialog = screen.getByRole('dialog');
    const titleInput = findInputInScope(dialog, /title|concept|reference/i, /concept|reference|title/i);
    const noteInput = findInputInScope(dialog, /note|mistake|what went wrong|description/i, /mistake|prevention|note/i);
    setInputValue(titleInput, '   ');
    setInputValue(noteInput, '');

    const submitBtn = within(dialog).getByRole('button', { name: /save|add|create|submit/i });
    fireEvent.click(submitBtn);

    expect(dialog.textContent ?? '').toMatch(/enter|required|concept|description|empty/i);
    expect(storageAdapter.getBlunders().length).toBe(initialCount);
  });

  it('[Tier 2] prevents deleting derived topic/mock blunders while allowing deletion of custom entries', () => {
    storageAdapter.addBlunder({
      subject: 'Electronic Devices',
      errorType: 'Conceptual',
      title: 'Custom Temp Entry',
      note: 'Verify Fermi level shift with temperature',
    });

    mountTrackerView();
    openBlunderBookSection();

    const derivedCard = findRowOrCard(/Geometric multiplicity for repeated eigenvalue/i);
    const derivedDelete = within(derivedCard).queryByRole('button', { name: /delete|remove/i });
    if (derivedDelete) {
      expect(derivedDelete).toBeDisabled();
    } else {
      expect(derivedDelete).toBeNull();
    }

    const customCard = findRowOrCard(/Custom Temp Entry/i);
    const customDelete = within(customCard).getByRole('button', { name: /delete|remove/i });
    fireEvent.click(customDelete);

    expect(screen.queryByText(/Custom Temp Entry/i)).not.toBeInTheDocument();
    expect(storageAdapter.getBlunders().some((b) => b.title === 'Custom Temp Entry')).toBe(false);
  });

  it('[Tier 2] resolving a derived topic blunder does NOT wipe the topic note in 40-Day Sprint', () => {
    mountTrackerView();
    openBlunderBookSection();

    const card = findRowOrCard(/Geometric multiplicity for repeated eigenvalue/i);
    const resolveToggle =
      within(card).queryByRole('checkbox', { name: /resolve/i }) ??
      within(card).getByRole('button', { name: /resolve/i });
    fireEvent.click(resolveToggle);

    const day3 = storageAdapter.getSprintTopics().find((t) => t.day === 3);
    expect(day3?.note).toBe('Geometric multiplicity for repeated eigenvalue');

    openSprintSection();
    expect(
      hasTextOrDisplayValue(/Geometric multiplicity for repeated eigenvalue/i),
    ).toBe(true);
  });

  it('[Tier 2] displays clean empty state when filter combination yields zero blunders', () => {
    mountTrackerView();
    openBlunderBookSection();

    const statusSelect = findSelectInScope(document, /resolution|status/i, /^Resolved$/i);
    setInputValue(statusSelect, 'Resolved');

    expect(document.body.textContent ?? '').toMatch(/no blunder|no entries|no mistakes|empty|nothing/i);
    expect(document.body.textContent ?? '').not.toMatch(/NaN|undefined/);
  });

  it('[Tier 2] renders long blunder titles and special characters cleanly without escaping defects', () => {
    const longTitle = `Bode Phase Margin <Trap> & "Asymptote" Check ${'X'.repeat(180)}`;
    const longNote = `Verify 20*log10(|G(jw)|) & phase = -180 + PM; watch for RHP zeros <0> ${'Y'.repeat(180)}`;

    storageAdapter.addBlunder({
      subject: 'Control Systems',
      errorType: 'Formula',
      title: longTitle,
      note: longNote,
    });

    mountTrackerView();
    openBlunderBookSection();

    expect(screen.getByText(longTitle)).toBeInTheDocument();
    expect(screen.getByText(longNote)).toBeInTheDocument();
  });
});
