import {restoreWorkbook} from '../../../tests/fixtures/workbook';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { storageAdapter } from '@/data/storage/storage-adapter';
import { TrackerView } from './TrackerView';

describe('Tier 5 TrackerView UI & Accessibility Hardening', () => {
  beforeEach(() => {
    window.localStorage.clear();
    storageAdapter.deleteAccountData();
    restoreWorkbook();
  });

  afterEach(() => {
    cleanup();
    window.localStorage.clear();
    storageAdapter.deleteAccountData();
    vi.restoreAllMocks();
  });

  it('T5-UI-SPRINT-01: searching "day 1", "day 2", "day 3", "day 4" isolates only that single day', () => {
    render(<TrackerView />);
    fireEvent.click(screen.getByRole('tab', { name: /40-Day Sprint/i }));

    const searchInput = screen.getByLabelText('Search');
    const checks: Array<[string, string, string]> = [
      ['day 1', 'Day 1', 'Day 10'],
      ['day 2', 'Day 2', 'Day 20'],
      ['day 3', 'Day 3', 'Day 30'],
      ['day 4', 'Day 4', 'Day 40'],
    ];

    for (const [query, expectedDay, excludedDay] of checks) {
      fireEvent.change(searchInput, { target: { value: query } });
      expect(screen.getByText(/Showing 1 of 40 topics/)).toBeInTheDocument();
      expect(screen.getByText(expectedDay)).toBeInTheDocument();
      expect(screen.queryByText(excludedDay)).not.toBeInTheDocument();
    }
  });

  it('T5-UI-SPRINT-02: inline number edit syncs to Edit modal and whitespace-only note trims on modal save', () => {
    render(<TrackerView />);
    fireEvent.click(screen.getByRole('tab', { name: /40-Day Sprint/i }));

    const day1Row = screen.getByText('Day 1').closest('tr');
    expect(day1Row).not.toBeNull();
    if (!day1Row) return;

    const doneInput = within(day1Row).getByLabelText('Lectures done for Day 1') as HTMLInputElement;
    fireEvent.focus(doneInput);
    fireEvent.change(doneInput, { target: { value: '9' } });
    fireEvent.blur(doneInput);

    fireEvent.click(within(day1Row).getByRole('button', { name: 'Edit Day 1' }));
    const dialog = screen.getByRole('dialog');
    const modalDone = within(dialog).getByLabelText('Lectures Done') as HTMLInputElement;
    expect(modalDone.value).toBe('9');

    const modalNote = within(dialog).getByLabelText('Blunder Book Note') as HTMLTextAreaElement;
    fireEvent.change(modalNote, { target: { value: '   ' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save Changes' }));

    expect(storageAdapter.getSprintTopics().find((t) => t.day === 1)?.note).toBe('');
    fireEvent.click(screen.getByRole('button', { name: 'Has Notes' }));
    expect(screen.getByText(/Showing 10 of 40 topics/)).toBeInTheDocument();
  });

  it('T5-UI-SPRINT-03: combines presets with dropdown filters, handles 0/0 zero-division safely, and Clear Filters resets all controls', () => {
    storageAdapter.updateSprintTopic(2, { total: 0, done: 0, att: 0, cor: 0 });
    render(<TrackerView />);
    fireEvent.click(screen.getByRole('tab', { name: /40-Day Sprint/i }));

    const day2Row = screen.getByText('Day 2').closest('tr');
    expect(day2Row).not.toBeNull();
    if (day2Row) {
      expect(within(day2Row).getByText('(0.0%)')).toBeInTheDocument();
    }
    expect(document.body.textContent ?? '').not.toMatch(/NaN|Infinity/);

    const masteredBtn = screen.getByRole('button', { name: 'Mastered' });
    fireEvent.click(masteredBtn);
    expect(masteredBtn).toHaveAttribute('aria-pressed', 'true');

    fireEvent.change(screen.getByLabelText('Tier'), { target: { value: 'Tier 1' } });
    fireEvent.change(screen.getByLabelText('Subject'), { target: { value: 'Engineering Mathematics' } });
    expect(screen.getByText(/Showing 2 of 40 topics/)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'Mastered' } });
    fireEvent.click(screen.getByRole('button', { name: 'Pending Only' }));
    expect(screen.getByText('No sprint topics match your filters')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Clear Filters' }));
    expect(screen.getByRole('button', { name: /All \(40\)/ })).toHaveAttribute('aria-pressed', 'true');
    expect((screen.getByLabelText('Tier') as HTMLSelectElement).value).toBe('ALL');
    expect((screen.getByLabelText('Subject') as HTMLSelectElement).value).toBe('ALL');
    expect((screen.getByLabelText('Status') as HTMLSelectElement).value).toBe('ALL');
    expect((screen.getByLabelText('Search') as HTMLInputElement).value).toBe('');
    expect(screen.getByText(/Showing 40 of 40 topics/)).toBeInTheDocument();
  });

  it('T5-UI-TRAJ-01: supports all 5 weightage sort options and updates tfoot live telemetry sums', () => {
    storageAdapter.updateSprintTopic(2, { done: 5, status: 'Mastered' });
    render(<TrackerView />);
    fireEvent.click(screen.getByRole('tab', { name: /Trajectory & Weightages/i }));

    const sortSelect = screen.getByLabelText('Sort subjects by');
    const getFirstRowText = () => {
      const tbody = document.querySelector('tbody');
      return tbody?.querySelector('tr')?.textContent ?? '';
    };

    expect(getFirstRowText()).toContain('General Aptitude');

    fireEvent.change(sortSelect, { target: { value: 'fiveYearDesc' } });
    expect(getFirstRowText()).toContain('General Aptitude');

    fireEvent.change(sortSelect, { target: { value: 'deltaDesc' } });
    expect(getFirstRowText()).toContain('Analog Circuits');

    fireEvent.change(sortSelect, { target: { value: 'progressAsc' } });
    expect(getFirstRowText()).toContain('0%');

    fireEvent.change(sortSelect, { target: { value: 'tierAsc' } });
    expect(getFirstRowText()).toContain('General Aptitude');

    const tfoot = document.querySelector('tfoot');
    expect(tfoot?.textContent).toContain('74 / 348 (21%)');
    expect(tfoot?.textContent).toContain('8 / 40');
  });

  it('T5-UI-TS-01: supports All Series (74), readiness bar toggle ON/OFF, In Progress, clearing marks, and action/date search', () => {
    render(<TrackerView />);
    fireEvent.click(screen.getByRole('tab', { name: /Test Series/i }));

    // Log ME-TW-01
    fireEvent.click(screen.getByRole('button', { name: 'Log Score for ME-TW-01' }));
    let dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Status'), { target: { value: 'Completed' } });
    fireEvent.change(within(dialog).getByLabelText('Date'), { target: { value: '2026-10-15' } });
    fireEvent.change(within(dialog).getByLabelText(/Marks Obtained/), { target: { value: '20' } });
    fireEvent.change(within(dialog).getByLabelText('Blunder Action Note'), {
      target: { value: 'Check Thevenin' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save Test Log' }));

    // Switch to All Series (74)
    fireEvent.click(screen.getByRole('button', { name: /All Series \(74\)/ }));
    expect(screen.getAllByRole('progressbar')).toHaveLength(7);
    expect(screen.getByText('1 / 74')).toBeInTheDocument();

    // Search by action and date
    const searchInput = screen.getByLabelText('Search tests');
    fireEvent.change(searchInput, { target: { value: 'Check Thevenin' } });
    expect(screen.getByText('ME-TW-01')).toBeInTheDocument();
    fireEvent.change(searchInput, { target: { value: '2026-10-15' } });
    expect(screen.getByText('ME-TW-01')).toBeInTheDocument();
    fireEvent.change(searchInput, { target: { value: '' } });

    // Readiness bar toggle ON / OFF
    const topicWiseCard = screen
      .getByText(/Topic-wise \(45m\)/)
      .closest('button') as HTMLButtonElement;
    fireEvent.click(topicWiseCard);
    expect(topicWiseCard).toHaveAttribute('aria-pressed', 'true');
    expect(document.querySelectorAll('tbody tr')).toHaveLength(24);

    fireEvent.click(topicWiseCard);
    expect(topicWiseCard).toHaveAttribute('aria-pressed', 'false');
    expect(document.querySelectorAll('tbody tr')).toHaveLength(74);

    // Clear marks back to null and set In Progress
    fireEvent.click(screen.getByRole('button', { name: 'Log Score for ME-TW-01' }));
    dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Status'), { target: { value: 'In Progress' } });
    fireEvent.change(within(dialog).getByLabelText(/Marks Obtained/), { target: { value: '' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save Test Log' }));

    const row = screen.getByText('ME-TW-01').closest('tr');
    expect(row?.textContent).toContain('Not logged');
    expect(screen.getByText('No tests logged')).toBeInTheDocument();
  });

  it('T5-UI-BLUNDER-01: supports search, Reopen toggle, Demo Test dynamic subject filter, and cross-tab clear-action sync', () => {
    render(<TrackerView />);
    fireEvent.click(screen.getByRole('tab', { name: /Test Series/i }));

    fireEvent.click(screen.getByRole('button', { name: 'Log Score for ME-DEMO-01' }));
    const dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Blunder Action Note'), {
      target: { value: 'Revise Laplace ROC' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save Test Log' }));

    fireEvent.click(screen.getByRole('tab', { name: /Blunder Book/i }));
    fireEvent.change(screen.getByLabelText('Subject'), { target: { value: 'Demo Test' } });
    fireEvent.change(screen.getByLabelText('Search blunders'), { target: { value: 'Laplace' } });

    expect(screen.getByText('Revise Laplace ROC')).toBeInTheDocument();

    const card = screen.getByText('Revise Laplace ROC').closest('article') as HTMLElement;
    fireEvent.click(within(card).getByRole('button', { expanded: false }));
    const toggleBtn = within(card).getByRole('button', { name: 'Mark Reviewed' });
    fireEvent.click(toggleBtn);
    expect(toggleBtn).toHaveTextContent('Reopen');
    expect(toggleBtn).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(toggleBtn);
    expect(toggleBtn).toHaveTextContent('Mark Reviewed');
    expect(toggleBtn).toHaveAttribute('aria-pressed', 'false');

    // Clear ME-DEMO-01 action in Test Series and verify card is removed from Blunder Book
    fireEvent.click(screen.getByRole('tab', { name: /Test Series/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Log Score for ME-DEMO-01' }));
    const dialog2 = screen.getByRole('dialog');
    fireEvent.change(within(dialog2).getByLabelText('Blunder Action Note'), {
      target: { value: '' },
    });
    fireEvent.click(within(dialog2).getByRole('button', { name: 'Save Test Log' }));

    fireEvent.click(screen.getByRole('tab', { name: /Blunder Book/i }));
    expect(screen.queryByText('Revise Laplace ROC')).not.toBeInTheDocument();
  });

  it('T5-UI-A11Y-01: supports Tabs keyboard focus movement and Dialog focus entry/restoration plus Escape/backdrop close', () => {
    render(<TrackerView />);

    const syllabusTab = screen.getByRole('tab', { name: /Syllabus Grid/i });
    const sprintTab = screen.getByRole('tab', { name: /40-Day Sprint/i });
    const testSeriesTab = screen.getByRole('tab', { name: /Test Series/i });
    const sharedChecklistTab = screen.getByRole('tab', { name: /Multi-Exam Checklist/i });

    syllabusTab.focus();
    expect(document.activeElement).toBe(syllabusTab);

    fireEvent.keyDown(syllabusTab, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(sprintTab);
    expect(sprintTab).toHaveAttribute('aria-selected', 'true');

    fireEvent.keyDown(sprintTab, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(testSeriesTab);
    expect(testSeriesTab).toHaveAttribute('aria-selected', 'true');

    fireEvent.keyDown(testSeriesTab, { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(sprintTab);

    fireEvent.keyDown(sprintTab, { key: 'End' });
    expect(document.activeElement).toBe(sharedChecklistTab);

    fireEvent.keyDown(sharedChecklistTab, { key: 'Home' });
    expect(document.activeElement).toBe(syllabusTab);

    // Dialog focus entry, Escape restoration, and backdrop close
    fireEvent.click(screen.getByRole('tab', { name: /Blunder Book/i }));
    const addBtn = screen.getByRole('button', { name: 'Add Blunder' });
    addBtn.focus();
    fireEvent.click(addBtn);

    const dialog = screen.getByRole('dialog');
    expect(dialog.contains(document.activeElement)).toBe(true);

    // Escape closes and restores focus to Add Blunder button
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(addBtn);

    // Reopen, click inside content (stays open), then click backdrop (closes)
    fireEvent.click(addBtn);
    const reopenedDialog = screen.getByRole('dialog');
    fireEvent.click(within(reopenedDialog).getByLabelText('Concept / Question Reference'));
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    fireEvent.click(reopenedDialog);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('T5-UI-MOCK-01: Mock Test Log modal supports negative scores, clearing/0 without snapping, and rejects blank label', () => {
    render(<TrackerView />);
    fireEvent.click(screen.getByRole('tab', { name: /Mock Test Log/i }));

    const beforeCount = storageAdapter.getMocks().length;
    fireEvent.click(screen.getByRole('button', { name: /\+ Log Mock Test/i }));

    const dialog = screen.getByRole('dialog');
    const scoreInput = within(dialog).getByLabelText('Score Obtained') as HTMLInputElement;
    const minsInput = within(dialog).getByLabelText('Minutes') as HTMLInputElement;
    const labelInput = within(dialog).getByLabelText('Test Label') as HTMLInputElement;

    fireEvent.change(scoreInput, { target: { value: '-' } });
    expect(scoreInput.value).toBe('-');
    fireEvent.change(scoreInput, { target: { value: '-5.5' } });
    expect(scoreInput.value).toBe('-5.5');

    fireEvent.change(minsInput, { target: { value: '' } });
    expect(minsInput.value).toBe('');
    fireEvent.change(minsInput, { target: { value: '0' } });
    expect(minsInput.value).toBe('0');
    fireEvent.change(minsInput, { target: { value: '90' } });
    expect(minsInput.value).toBe('90');

    // Rejects whitespace-only label on submit
    fireEvent.change(labelInput, { target: { value: '   ' } });
    const form = dialog.querySelector('form') as HTMLFormElement;
    fireEvent.submit(form);
    expect(within(dialog).getByRole('alert')).toBeInTheDocument();
    expect(storageAdapter.getMocks()).toHaveLength(beforeCount);

    // Accepts valid label with negative score
    fireEvent.change(labelInput, { target: { value: 'MT-Negative' } });
    fireEvent.submit(form);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText('MT-Negative')).toBeInTheDocument();
    expect(screen.getByText('-5.5')).toBeInTheDocument();
  });
});
