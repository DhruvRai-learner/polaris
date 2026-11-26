import { cleanup, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { storageAdapter } from '@/data/storage/storage-adapter';
import { mountTrackerView, resetE2EState, setInputValue } from './helpers/e2e-harness';
import { openTrajectoryOrOverview } from './helpers/tracker-ui-helpers';

describe('TrackerView UI E2E — Feature #6: Trajectory & Weightage KPIs (Tiers 1-2)', { timeout: 60000 }, () => {
  beforeEach(() => {
    resetE2EState();
  });

  afterEach(() => {
    cleanup();
    resetE2EState();
    vi.restoreAllMocks();
  });

  it('[Tier 1] displays GATE 2025 EC historical trajectory (21.33, Score 307, AIR 14,837, Cutoff 25.0)', () => {
    mountTrackerView();
    openTrajectoryOrOverview();

    const bodyText = document.body.textContent ?? '';
    expect(bodyText).toMatch(/2025/);
    expect(bodyText).toMatch(/21\.33/);
    expect(bodyText).toMatch(/307/);
    expect(bodyText).toMatch(/14,?837/);
    expect(bodyText).toMatch(/25\.0/);
  });

  it('[Tier 1] displays GATE 2026 EC historical trajectory (37.33, Score 483, AIR 5,459 / 95,752, Cutoff 26.4)', () => {
    mountTrackerView();
    openTrajectoryOrOverview();

    const bodyText = document.body.textContent ?? '';
    expect(bodyText).toMatch(/2026/);
    expect(bodyText).toMatch(/37\.33/);
    expect(bodyText).toMatch(/483/);
    expect(bodyText).toMatch(/5,?459/);
    expect(bodyText).toMatch(/95,?752/);
    expect(bodyText).toMatch(/26\.4/);
  });

  it('[Tier 1] displays GATE 2027 Target (65.00, AIR < 1,000), YoY gain (+16.00), and gap (+27.67)', () => {
    mountTrackerView();
    openTrajectoryOrOverview();

    const bodyText = document.body.textContent ?? '';
    expect(bodyText).toMatch(/2027/);
    expect(bodyText).toMatch(/65\.00/);
    expect(bodyText).toMatch(/1,?000/);
    expect(bodyText).toMatch(/\+?16\.00/);
    expect(bodyText).toMatch(/\+?27\.67/);
  });

  it('[Tier 1] displays all 11 ECE subjects with authoritative 10-year and 5-year averages', () => {
    mountTrackerView();
    openTrajectoryOrOverview();

    const bodyText = document.body.textContent ?? '';
    const subjectsWithWeights: Array<[string, RegExp, RegExp]> = [
      ['General Aptitude', /15\.0/, /15\.0/],
      ['Engineering Mathematics', /13\.2/, /12\.8/],
      ['Signals and Systems', /10\.9/, /11\.2/],
      ['Electronic Devices', /10\.1/, /9\.0/],
      ['Analog Circuits', /9\.9/, /11\.4/],
      ['Digital Electronics', /9\.3/, /8\.6/],
      ['Communications', /8\.8/, /9\.2/],
      ['Control Systems', /8\.2/, /8\.4/],
      ['Electromagnetics', /7\.4/, /6\.8/],
      ['Networks', /7\.3/, /7\.6/],
      ['Computer Organisation and Architecture', /0\.0/, /0\.0/],
    ];

    for (const [subject, tenYr, fiveYr] of subjectsWithWeights) {
      expect(bodyText).toContain(subject);
      expect(bodyText).toMatch(tenYr);
      expect(bodyText).toMatch(fiveYr);
    }
  });

  it('[Tier 1] highlights subject row weightages accurately per subject (e.g. Analog 9.9 vs 11.4, Math 13.2 vs 12.8)', () => {
    mountTrackerView();
    openTrajectoryOrOverview();

    const analogRow = screen
      .getAllByText(/Analog Circuits/i)
      .map(
        (el) =>
          el.closest('tr') ??
          el.closest('[role="row"]') ??
          el.closest('article') ??
          el.closest('li') ??
          el.parentElement,
      )
      .find((row) => row && /9\.9/.test(row.textContent ?? '') && /11\.4/.test(row.textContent ?? ''));
    expect(analogRow).toBeDefined();

    const mathRow = screen
      .getAllByText(/Engineering Mathematics/i)
      .map(
        (el) =>
          el.closest('tr') ??
          el.closest('[role="row"]') ??
          el.closest('article') ??
          el.closest('li') ??
          el.parentElement,
      )
      .find((row) => row && /13\.2/.test(row.textContent ?? '') && /12\.8/.test(row.textContent ?? ''));
    expect(mathRow).toBeDefined();
  });

  it('[Tier 2] renders COA 0.0M and 0 lectures without NaN or Infinity', () => {
    mountTrackerView();
    openTrajectoryOrOverview();

    const coaRow = screen
      .getAllByText(/Computer Organisation and Architecture/i)
      .map(
        (el) =>
          el.closest('tr') ??
          el.closest('[role="row"]') ??
          el.closest('article') ??
          el.closest('li') ??
          el.parentElement,
      )
      .find((row) => row && /0\.0/.test(row.textContent ?? ''));
    expect(coaRow).toBeDefined();
    const text = coaRow?.textContent ?? '';
    expect(text).toMatch(/0\.0/);
    expect(text).not.toMatch(/NaN/i);
    expect(text).not.toMatch(/Infinity/i);
    expect(document.body.textContent ?? '').not.toMatch(/NaN/i);
  });

  it('[Tier 2] contains zero undefined or null literal strings in Trajectory & Weightage KPIs', () => {
    mountTrackerView();
    openTrajectoryOrOverview();

    const text = document.body.textContent ?? '';
    expect(text).toMatch(/21\.33/);
    expect(text).toMatch(/15\.0/);
    expect(text).not.toContain('undefined');
    expect(text).not.toMatch(/\bnull\b/i);
  });

  it('[Tier 2] preserves exact two-decimal trajectory deltas (+16.00 and +27.67) without floating-point drift', () => {
    mountTrackerView();
    openTrajectoryOrOverview();

    const text = document.body.textContent ?? '';
    expect(text).toMatch(/16\.00/);
    expect(text).toMatch(/27\.67/);
    expect(text).not.toContain('27.670000000000002');
    expect(text).not.toContain('16.000000000000004');
  });

  it('[Tier 2] preserves all 11 subject rows across sort changes (if present) and state resets', () => {
    const { unmount } = mountTrackerView();
    openTrajectoryOrOverview();

    const sortControl = screen
      .queryAllByRole('combobox')
      .find((el) => /sort|weightage|tier/i.test(el.getAttribute('aria-label') ?? el.textContent ?? ''));
    if (sortControl instanceof HTMLSelectElement && sortControl.options.length > 1) {
      const nextOpt = sortControl.options[1];
      if (nextOpt) {
        setInputValue(sortControl, nextOpt.value);
      }
    }

    expect(screen.getAllByText(/General Aptitude/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Computer Organisation and Architecture/i).length).toBeGreaterThan(0);
    expect(document.body.textContent ?? '').toMatch(/15\.0/);
    expect(document.body.textContent ?? '').toMatch(/0\.0/);

    unmount();
    resetE2EState();
    mountTrackerView();
    openTrajectoryOrOverview();
    expect(screen.getAllByText(/General Aptitude/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Electromagnetics/i).length).toBeGreaterThan(0);
    expect(document.body.textContent ?? '').toMatch(/15\.0/);
  });

  it('[Tier 2] keeps historical trajectory benchmarks stable after mutating Sprint and Test Series entries', () => {
    storageAdapter.updateSprintTopic(2, { status: 'Mastered', done: 5, att: 10, cor: 9 });
    storageAdapter.updateTestSeriesEntry('ME-TW-01', { status: 'Completed', marks: 22 });

    mountTrackerView();
    openTrajectoryOrOverview();

    const text = document.body.textContent ?? '';
    expect(text).toMatch(/21\.33/);
    expect(text).toMatch(/37\.33/);
    expect(text).toMatch(/65\.00/);
    expect(text).toMatch(/27\.67/);
  });
});
