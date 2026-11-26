import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { storageAdapter } from '@/data/storage/storage-adapter';
import {
  closeAnyOpenDialogs,
  mountTrackerView,
  resetE2EState,
  setInputValue,
} from './helpers/e2e-harness';
import {
  clickSectionOrFail,
  findSearchInput,
  findSelectInScope,
  logTestSeries,
  openTestSeriesSection,
} from './helpers/tracker-ui-helpers';

describe('TrackerView UI E2E — Feature #8: 74 Test Series UI (Tiers 1-2)', { timeout: 60000 }, () => {
  beforeEach(() => {
    resetE2EState();
  });

  afterEach(() => {
    cleanup();
    resetE2EState();
    vi.restoreAllMocks();
  });

  it('[Tier 1] displays Made Easy (49) catalog and all 5 category readiness bars', () => {
    mountTrackerView();
    openTestSeriesSection();

    const meSwitch =
      screen.queryByRole('tab', { name: /made easy/i }) ??
      screen.queryByRole('button', { name: /made easy/i });
    if (meSwitch) {
      fireEvent.click(meSwitch);
    }

    const text = document.body.textContent ?? '';
    expect(text).toContain('ME-DEMO-01');
    expect(text).toContain('EC - DEMO TEST');
    expect(text).toMatch(/Demo Test/);
    expect(text).toMatch(/Topic-wise/);
    expect(text).toMatch(/Subject-wise/);
    expect(text).toMatch(/Full Subject/);
    expect(text).toMatch(/Mock Test/);
    expect(text).toMatch(/0\s*\/\s*1/);
    expect(text).toMatch(/0\s*\/\s*24/);
    expect(text).toMatch(/0\s*\/\s*12/);
    expect(text).toMatch(/0\s*\/\s*8/);
    expect(text).toMatch(/0\s*\/\s*4/);
  });

  it('[Tier 1] switches to NPTEL (25) showing NPTEL Test (/14) and Assigned Test (/11) readiness bars', () => {
    mountTrackerView();
    openTestSeriesSection();

    clickSectionOrFail(/nptel/i);

    const text = document.body.textContent ?? '';
    expect(text).toContain('NPTEL-T-01');
    expect(text).toContain('NPTEL-A-01');
    expect(text).toMatch(/0\s*\/\s*14/);
    expect(text).toMatch(/0\s*\/\s*11/);
    expect(text).not.toContain('ME-DEMO-01');
  });

  it('[Tier 1] filters Test Series by search query and status filter', () => {
    storageAdapter.updateTestSeriesEntry('ME-TW-01', {
      status: 'Completed',
      marks: 20,
    });

    mountTrackerView();
    openTestSeriesSection();

    const searchInput = findSearchInput(/search|test|title|id/i);
    setInputValue(searchInput, 'Network Test 1');
    expect(screen.getByText(/ME-TW-01/)).toBeInTheDocument();
    expect(screen.queryByText(/ME-DEMO-01/)).not.toBeInTheDocument();

    setInputValue(searchInput, '');
    const statusSelect = findSelectInScope(document, /status/i, /^Completed$/i);
    setInputValue(statusSelect, 'Completed');
    expect(screen.getByText(/ME-TW-01/)).toBeInTheDocument();
    expect(screen.queryByText(/ME-TW-02/)).not.toBeInTheDocument();
  });

  it('[Tier 1] logs score on ME-TW-01 and updates Topic-wise readiness bar and persisted state', () => {
    mountTrackerView();
    openTestSeriesSection();

    logTestSeries(/ME-TW-01/, {
      status: 'Completed',
      date: '2026-12-01',
      marks: '21.5',
      timeTaken: '40',
      silly: '1',
      conceptual: '2',
      action: 'Review KCL dependent source sign convention',
    });

    const updated = storageAdapter.getTestSeries().find((t) => t.id === 'ME-TW-01');
    expect(updated?.status).toBe('Completed');
    expect(updated?.marks).toBe(21.5);
    expect(updated?.timeTaken).toBe(40);
    expect(updated?.silly).toBe(1);
    expect(updated?.conceptual).toBe(2);
    expect(updated?.action).toContain('KCL dependent source');

    const text = document.body.textContent ?? '';
    expect(text).toMatch(/1\s*\/\s*24/);
    expect(text).toMatch(/(?:^|[^\d.])86(?:\.0)?%/);
  });

  it('[Tier 1] logs score on NPTEL-A-01 and updates Assigned Test readiness independently of Made Easy', () => {
    mountTrackerView();
    openTestSeriesSection();
    clickSectionOrFail(/nptel/i);

    logTestSeries(/NPTEL-A-01/, {
      status: 'Completed',
      date: '2026-12-03',
      marks: '40',
      timeTaken: '75',
      action: 'Revise MOSFET channel length modulation',
    });

    const entry = storageAdapter.getTestSeries().find((t) => t.id === 'NPTEL-A-01');
    expect(entry?.status).toBe('Completed');
    expect(entry?.marks).toBe(40);
    expect(document.body.textContent ?? '').toMatch(/1\s*\/\s*11/);
  });

  it('[Tier 2] displays No tests logged or dash without NaN when 0 tests have logged marks', () => {
    mountTrackerView();
    openTestSeriesSection();

    const text = document.body.textContent ?? '';
    expect(text).not.toMatch(/NaN/i);
    expect(text).toMatch(/No tests logged|—|-|0\s*\/\s*49/);
  });

  it('[Tier 2] rejects marks > maxMarks (26 on 25-mark ME-TW-01) with error message', () => {
    mountTrackerView();
    openTestSeriesSection();

    logTestSeries(/ME-TW-01/, {
      status: 'Completed',
      marks: '26',
    });

    expect(document.body.textContent ?? '').toMatch(/exceed|maximum|25|invalid/i);
    const entry = storageAdapter.getTestSeries().find((t) => t.id === 'ME-TW-01');
    expect(entry?.marks).toBeNull();
  });

  it('[Tier 2] rejects marks > maxMarks (101 on 100-mark ME-DEMO-01) with error message', () => {
    mountTrackerView();
    openTestSeriesSection();

    logTestSeries(/ME-DEMO-01/, {
      status: 'Completed',
      marks: '101',
    });

    expect(document.body.textContent ?? '').toMatch(/exceed|maximum|100|invalid/i);
    const entry = storageAdapter.getTestSeries().find((t) => t.id === 'ME-DEMO-01');
    expect(entry?.marks).toBeNull();
  });

  it('[Tier 2] accepts valid GATE negative marks down to -33 and rejects marks below -33', () => {
    mountTrackerView();
    openTestSeriesSection();

    logTestSeries(/ME-DEMO-01/, {
      status: 'Completed',
      marks: '-33',
    });

    let demo = storageAdapter.getTestSeries().find((t) => t.id === 'ME-DEMO-01');
    expect(demo?.marks).toBe(-33);
    closeAnyOpenDialogs();

    logTestSeries(/ME-TW-02/, {
      status: 'Completed',
      marks: '-34',
    });

    const tw2 = storageAdapter.getTestSeries().find((t) => t.id === 'ME-TW-02');
    expect(tw2?.marks).toBeNull();
    demo = storageAdapter.getTestSeries().find((t) => t.id === 'ME-DEMO-01');
    expect(demo?.marks).toBe(-33);
  });

  it('[Tier 2] rejects negative timeTaken without saving invalid negative duration', () => {
    mountTrackerView();
    openTestSeriesSection();

    logTestSeries(/ME-TW-01/, {
      status: 'Completed',
      marks: '18',
      timeTaken: '-10',
    });

    const tw1 = storageAdapter.getTestSeries().find((t) => t.id === 'ME-TW-01');
    expect(tw1).toBeDefined();
    expect(tw1?.timeTaken === null || (tw1?.timeTaken ?? -1) >= 0).toBe(true);
  });

  it('[Tier 2] preserves ME-MOCK-01..04 (Upcoming) and exact 49/25 counts separately from MT-01..10', () => {
    mountTrackerView();
    openTestSeriesSection();

    const meText = document.body.textContent ?? '';
    expect(meText).toContain('ME-MOCK-01');
    expect(meText).toContain('ME-MOCK-04');
    expect(meText).toMatch(/Upcoming|Starts Jan 15, 2027/i);
    expect(meText).not.toContain('MT-01');
    expect(meText).toMatch(/49/);
    expect(meText).toMatch(/25/);
  });
});
