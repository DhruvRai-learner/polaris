import {restoreWorkbook} from '../fixtures/workbook';
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { storageAdapter } from '@/data/storage/storage-adapter';
import { mountTrackerView, resetE2EState, setInputValue } from './helpers/e2e-harness';
import {
  findSelectInScope,
  openBlunderBookSection,
  openMockTestLogTab,
  openPlanTab,
  openSprintSection,
  openSyllabusGridTab,
  openTestSeriesSection,
  openTrajectoryOrOverview,
} from './helpers/tracker-ui-helpers';

describe('TrackerView UI E2E — Feature #10: Existing Tabs & Content Compliance (Tiers 1-2)', { timeout: 60000 }, () => {
  beforeEach(() => {
    resetE2EState();
    restoreWorkbook();
  });

  afterEach(() => {
    cleanup();
    resetE2EState();
    vi.restoreAllMocks();
  });

  it('[Tier 1] preserves Syllabus Grid tab with /39 topic count and Tier/Status filters', () => {
    mountTrackerView();
    openSyllabusGridTab();

    const text = document.body.textContent ?? '';
    expect(text).toMatch(/\/\s*39|39/);
    const tierSelect = findSelectInScope(document, /tier/i, /Tier 1/i);
    setInputValue(tierSelect, 'Tier 1');
    expect(screen.getByText(/Numerical Ability/i)).toBeInTheDocument();
  });

  it('[Tier 1] preserves Mock Test Log tab with MT-01..MT-10 and + Log Mock Test button', () => {
    mountTrackerView();
    openMockTestLogTab();

    const text = document.body.textContent ?? '';
    expect(text).toContain('MT-01');
    expect(text).toContain('MT-10');
    expect(screen.getByRole('button', { name: /\+?\s*Log Mock Test/i })).toBeInTheDocument();
  });

  it('[Tier 1] preserves 30-Day Plan tab and generates a 30-day study plan', () => {
    mountTrackerView();
    openPlanTab();

    const generateBtn = screen.getByRole('button', { name: /preview 30-day draft|generate/i });
    fireEvent.click(generateBtn);

    expect(document.body.textContent ?? '').toMatch(/Day 1\b|Phase 1|Draft/i);
  });

  it('[Tier 1] preserves Syllabus Grid inline topic status and formula sheet editing', () => {
    mountTrackerView();
    openSyllabusGridTab();

    const statusSelect = screen.getByLabelText(/Topic status for Verbal Reasoning/i);
    setInputValue(statusSelect, 'mastered');

    const formulaSelect = screen.getByLabelText(/Formula sheet status for Verbal Reasoning/i);
    setInputValue(formulaSelect, 'Updated');

    const updated = storageAdapter.getProgress('general-aptitude-verbal-reasoning');
    expect(updated?.status).toBe('mastered');
    expect(updated?.formulaStatus).toBe('Updated');
    expect(document.body.textContent ?? '').toMatch(/1\s*\/\s*39/);
  });

  it('[Tier 1] switches smoothly across all existing and new tabs with zero NaN or undefined', () => {
    mountTrackerView();

    openTrajectoryOrOverview();
    expect(document.body.textContent ?? '').not.toMatch(/NaN|undefined/);

    openSprintSection();
    expect(document.body.textContent ?? '').not.toMatch(/NaN|undefined/);

    openTestSeriesSection();
    expect(document.body.textContent ?? '').not.toMatch(/NaN|undefined/);

    openBlunderBookSection();
    expect(document.body.textContent ?? '').not.toMatch(/NaN|undefined/);

    openSyllabusGridTab();
    expect(document.body.textContent ?? '').not.toMatch(/NaN|undefined/);

    openMockTestLogTab();
    expect(document.body.textContent ?? '').not.toMatch(/NaN|undefined/);

    openPlanTab();
    expect(document.body.textContent ?? '').not.toMatch(/NaN|undefined/);
  });

  it('[Tier 2] Syllabus Grid shows "No topics match your filters" when Tier 3 + Mastered is selected', () => {
    mountTrackerView();
    openSyllabusGridTab();

    const tierSelect = findSelectInScope(document, /tier/i, /Tier 3/i);
    setInputValue(tierSelect, 'Tier 3');
    const statusSelect = findSelectInScope(document, /status/i, /mastered/i);
    setInputValue(statusSelect, 'mastered');

    expect(screen.getByText(/No topics match your filters/i)).toBeInTheDocument();
  });

  it('[Tier 2] Mock Test Log guards against invalid/empty submission without adding corrupt entry', () => {
    mountTrackerView();
    openMockTestLogTab();

    const beforeCount = storageAdapter.getMocks().length;
    const openModalBtn = screen.getByRole('button', { name: /\+?\s*Log Mock Test/i });
    fireEvent.click(openModalBtn);

    const dialog = screen.getByRole('dialog');
    const submitBtn = within(dialog).getByRole('button', { name: /save|add|submit|\blog\b/i });
    fireEvent.click(submitBtn);

    expect(storageAdapter.getMocks().length).toBe(beforeCount);
  });

  it('[Tier 2] 30-Day Plan handles rhythm preset changes and extreme Daily Minutes without NaN', () => {
    mountTrackerView();
    openPlanTab();

    const minsInput = screen.getByLabelText(/Daily Minutes/i);
    setInputValue(minsInput, '1440');
    const goalInput = screen.getByLabelText(/Goal/i);
    setInputValue(goalInput, 'Finish Signals & Systems');

    fireEvent.click(screen.getByRole('button', { name: /Weekday rhythm/i }));
    fireEvent.click(screen.getByRole('button', { name: /preview 30-day draft|generate/i }));

    const text = document.body.textContent ?? '';
    expect(text).toMatch(/Day 1\b|Phase 1|Draft/i);
    expect(text).not.toMatch(/NaN|undefined/);
  });

  it('[Tier 2] contains zero em-dashes (\\u2014) in newly rendered TrackerView sections', () => {
    mountTrackerView();

    openTrajectoryOrOverview();
    expect(document.body.textContent ?? '').not.toContain('\u2014');

    openSprintSection();
    expect(document.body.textContent ?? '').not.toContain('\u2014');

    openTestSeriesSection();
    expect(document.body.textContent ?? '').not.toContain('\u2014');

    openBlunderBookSection();
    expect(document.body.textContent ?? '').not.toContain('\u2014');
  });

  it('[Tier 2] cleanly resets and re-mounts after resetE2EState()', () => {
    storageAdapter.updateSprintTopic(2, { status: 'Mastered', done: 5 });
    storageAdapter.updateTestSeriesEntry('ME-TW-01', { status: 'Completed', marks: 23 });
    const { unmount } = mountTrackerView();
    unmount();

    resetE2EState();
    mountTrackerView();

    openSprintSection();
    const day2 = storageAdapter.getSprintTopics().find((t) => t.day === 2);
    expect(day2?.status).toBe('Not Started');
    expect(day2?.done).toBe(0);

    openTestSeriesSection();
    expect(document.body.textContent ?? '').toMatch(/0\s*\/\s*24/);
  });
});
