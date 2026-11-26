import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { storageAdapter } from '@/data/storage/storage-adapter';
import {
  closeAnyOpenDialogs,
  coldStartReload,
  hasTextOrDisplayValue,
  mountTrackerView,
  resetE2EState,
  seedLegacyV1Storage,
  setInputValue,
} from './helpers/e2e-harness';
import {
  clickSectionOrFail,
  editSprintTopic,
  findRowOrCard,
  findSearchInput,
  findSelectInScope,
  logTestSeries,
  openBlunderBookSection,
  openMockTestLogTab,
  openSprintSection,
  openTestSeriesSection,
} from './helpers/tracker-ui-helpers';

describe('TrackerView E2E — Tier 3: Pairwise Cross-Feature Combinations', { timeout: 60000 }, () => {
  beforeEach(() => {
    resetE2EState();
  });

  afterEach(() => {
    cleanup();
    resetE2EState();
  });

  it('[Pairwise 1] Sprint topic note added/updated syncs immediately into Blunder Book and resolves there', () => {
    mountTrackerView();
    openSprintSection();

    const noteText = 'Conditional probability Bayes denominator omission';
    editSprintTopic(/Probability & Statistics: Distributions & Bayes/i, {
      note: noteText,
      status: 'In Progress',
    });

    openBlunderBookSection();
    expect(screen.getByText(noteText)).toBeInTheDocument();

    const card = findRowOrCard(noteText);
    const resolveToggle =
      within(card).queryByRole('checkbox', { name: /resolve/i }) ??
      within(card).getByRole('button', { name: /resolve/i });
    fireEvent.click(resolveToggle);

    const blunder = storageAdapter.getBlunders().find((b) => b.note === noteText);
    expect(blunder?.resolved).toBe(true);
  });

  it('[Pairwise 2] Test Series action note logged syncs into Blunder Book and is filterable by Error Type/Status', () => {
    mountTrackerView();
    openTestSeriesSection();

    const actionText = 'Check Z-parameter open-circuit port convention';
    logTestSeries(/ME-TW-02/, {
      status: 'Completed',
      date: '2026-12-02',
      marks: '20',
      timeTaken: '42',
      conceptual: '2',
      action: actionText,
    });

    openBlunderBookSection();
    expect(screen.getByText(actionText)).toBeInTheDocument();

    const statusSelect = findSelectInScope(document, /resolution|status/i, /^Active$/i);
    setInputValue(statusSelect, 'Active');
    expect(screen.getByText(actionText)).toBeInTheDocument();

    const typeSelect = findSelectInScope(document, /error\s*type|type/i, /^Conceptual$/i);
    setInputValue(typeSelect, 'Conceptual');
    expect(screen.getByText(actionText)).toBeInTheDocument();
  });

  it('[Pairwise 3] Sprint and Test Series updates persist across coldStartReload in storageAdapter and TrackerView', async () => {
    const { unmount } = mountTrackerView();

    openSprintSection();
    editSprintTopic(/Laplace Transform & Region of Convergence/i, {
      done: 9,
      att: 15,
      cor: 12,
      status: 'In Progress',
      formula: 'Updated',
    });

    openTestSeriesSection();
    logTestSeries(/ME-SW-04/, {
      status: 'Completed',
      date: '2026-12-04',
      marks: '41',
      timeTaken: '82',
    });

    unmount();

    const { storageAdapter: reloadedStorage, TrackerView: ReloadedTrackerView } =
      await coldStartReload();
    render(<ReloadedTrackerView />);

    const day13 = reloadedStorage.getSprintTopics().find((t) => t.day === 13);
    expect(day13?.done).toBe(9);
    expect(day13?.att).toBe(15);
    expect(day13?.cor).toBe(12);
    expect(day13?.formula).toBe('Updated');

    const sw04 = reloadedStorage.getTestSeries().find((t) => t.id === 'ME-SW-04');
    expect(sw04?.status).toBe('Completed');
    expect(sw04?.marks).toBe(41);

    openTestSeriesSection();
    expect(document.body.textContent ?? '').toMatch(/1\s*\/\s*12/);
  });

  it('[Pairwise 4] Sprint Tier + Subject + Status + Search combined multi-filter narrows and Clear restores 40 topics', () => {
    mountTrackerView();
    openSprintSection();

    const tierSelect = findSelectInScope(document, /tier/i, /^Tier 2$/i);
    setInputValue(tierSelect, 'Tier 2');

    const subjectSelect = findSelectInScope(document, /subject/i, /^Control Systems$/i);
    setInputValue(subjectSelect, 'Control Systems');

    const statusSelect = findSelectInScope(document, /status/i, /^Not Started$/i);
    setInputValue(statusSelect, 'Not Started');

    const searchInput = findSearchInput(/search|topic|subject|note/i);
    setInputValue(searchInput, 'Bode');

    expect(screen.getByText(/Bode Plots & Gain\/Phase Margins/i)).toBeInTheDocument();
    expect(screen.queryByText(/Routh-Hurwitz Stability & Root Locus Rules/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/State Space Representations & Controllability/i)).not.toBeInTheDocument();

    const clearBtn = screen.getAllByRole('button', { name: /clear|reset/i })[0];
    expect(clearBtn).toBeDefined();
    if (clearBtn) {
      fireEvent.click(clearBtn);
    }

    expect(screen.getByText(/Numerical Ability: Percentages, Ratios & Work/i)).toBeInTheDocument();
    expect(screen.getByText(/Instruction Pipelining, Cache & Memory Hierarchy/i)).toBeInTheDocument();
  });

  it('[Pairwise 5] Made Easy vs NPTEL toggle + logging scores in both maintains independent category readiness & accuracy', () => {
    mountTrackerView();
    openTestSeriesSection();

    logTestSeries(/ME-TW-01/, {
      status: 'Completed',
      marks: '20',
    });
    expect(document.body.textContent ?? '').toMatch(/1\s*\/\s*24/);
    expect(document.body.textContent ?? '').toMatch(/(?:^|[^\d.])80(?:\.0)?%/);

    clickSectionOrFail(/nptel/i);
    logTestSeries(/NPTEL-T-01/, {
      status: 'Completed',
      marks: '50',
    });
    expect(document.body.textContent ?? '').toMatch(/1\s*\/\s*14/);
    expect(document.body.textContent ?? '').toMatch(/(?:^|[^\d.])50(?:\.0)?%/);

    clickSectionOrFail(/made easy/i);
    expect(document.body.textContent ?? '').toMatch(/1\s*\/\s*24/);
    expect(document.body.textContent ?? '').toMatch(/0\s*\/\s*12/);
  });

  it('[Pairwise 6] Blunder Book Subject + Error Type + Resolution status combined filtering isolates exact card', () => {
    const formulaB = storageAdapter.addBlunder({
      subject: 'Signals and Systems',
      errorType: 'Formula',
      title: 'Parseval Energy Factor',
      note: 'Remember 1/(2*pi) factor in angular frequency integral',
    });
    storageAdapter.addBlunder({
      subject: 'Signals and Systems',
      errorType: 'Silly',
      title: 'ROC Boundary Inequality',
      note: 'Strictly greater than for right-sided ROC',
    });
    storageAdapter.toggleBlunderResolved(formulaB.id);

    mountTrackerView();
    openBlunderBookSection();

    const subjectSelect = findSelectInScope(document, /subject/i, /^Signals and Systems$/i);
    setInputValue(subjectSelect, 'Signals and Systems');

    const typeSelect = findSelectInScope(document, /error\s*type|type/i, /^Formula$/i);
    setInputValue(typeSelect, 'Formula');

    const statusSelect = findSelectInScope(document, /resolution|status/i, /^Resolved$/i);
    setInputValue(statusSelect, 'Resolved');

    expect(screen.getByText(/Parseval Energy Factor/i)).toBeInTheDocument();
    expect(screen.queryByText(/ROC Boundary Inequality/i)).not.toBeInTheDocument();
  });

  it('[Pairwise 7] Legacy v1 seedLegacyV1Storage + coldStartReload preserves MT-01 & topicProgress while backfilling 40 Sprint + 74 Tests', async () => {
    seedLegacyV1Storage();

    const { storageAdapter: reloadedStorage, TrackerView: ReloadedTrackerView } =
      await coldStartReload();
    render(<ReloadedTrackerView />);

    expect(reloadedStorage.getSprintTopics()).toHaveLength(40);
    expect(reloadedStorage.getTestSeries()).toHaveLength(74);
    expect(reloadedStorage.getProgress('general-aptitude-numerical-ability')?.notes).toBe(
      'Preserved legacy topic note',
    );
    expect(reloadedStorage.getMocks().find((m) => m.label === 'MT-01')?.score).toBe(74.5);

    openSprintSection();
    expect(screen.getByText(/Random Processes & Power Spectral Density/i)).toBeInTheDocument();

    openMockTestLogTab();
    expect(screen.getByText(/74\.5/)).toBeInTheDocument();
  });

  it('[Pairwise 8] Export -> reset -> import restores Sprint, Test Series, and Blunder Book entries in TrackerView', () => {
    storageAdapter.updateSprintTopic(24, {
      done: 6,
      att: 12,
      cor: 10,
      status: 'In Progress',
      note: 'Wiener-Khinchin autocorrelation Fourier pair',
    });
    storageAdapter.updateTestSeriesEntry('ME-FS-01', {
      status: 'Completed',
      marks: 68.5,
      action: 'Improve EMFT waveguide cutoff speed',
    });
    storageAdapter.addBlunder({
      subject: 'Electromagnetics',
      errorType: 'Formula',
      title: 'VSWR Reflection Magnitude',
      note: 'SWR = (1 + |Gamma|)/(1 - |Gamma|)',
    });

    const exportedJson = JSON.stringify(storageAdapter.exportUserData());
    resetE2EState();

    const importResult = storageAdapter.importUserData(exportedJson);
    expect(importResult.success).toBe(true);

    mountTrackerView();

    openSprintSection();
    expect(
      hasTextOrDisplayValue(/Wiener-Khinchin autocorrelation Fourier pair/i),
    ).toBe(true);

    openTestSeriesSection();
    expect(document.body.textContent ?? '').toMatch(/1\s*\/\s*8/);

    openBlunderBookSection();
    expect(screen.getByText(/VSWR Reflection Magnitude/i)).toBeInTheDocument();
    expect(screen.getByText(/Improve EMFT waveguide cutoff speed/i)).toBeInTheDocument();
  });

  it('[Pairwise 9] Validation rejections across Sprint, Test Series, and Blunder Book leave localStorage and UI KPIs uncorrupted', () => {
    mountTrackerView();

    openSprintSection();
    editSprintTopic(/Verbal Reasoning & Critical Thinking/i, { att: 4, cor: 9 });
    expect(storageAdapter.getSprintTopics().find((t) => t.day === 2)?.cor).toBe(0);
    closeAnyOpenDialogs();

    openTestSeriesSection();
    logTestSeries(/ME-TW-01/, { status: 'Completed', marks: '30' });
    expect(storageAdapter.getTestSeries().find((t) => t.id === 'ME-TW-01')?.marks).toBeNull();
    closeAnyOpenDialogs();

    openBlunderBookSection();
    const beforeBlunders = storageAdapter.getBlunders().length;
    const addBtn = screen.getByRole('button', { name: /add blunder|\+ add/i });
    fireEvent.click(addBtn);
    const dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /save|add|create|submit/i }));
    expect(storageAdapter.getBlunders().length).toBe(beforeBlunders);
    closeAnyOpenDialogs();
  });

  it('[Pairwise 10] Mock Test Log (MT-01) coexists with Test Series (49 Made Easy, 25 NPTEL) without altering readiness denominators', () => {
    storageAdapter.updateMock('mock-1', {
      score: 79.25,
      action: 'MT-01 updated remediation action',
    });

    mountTrackerView();

    openMockTestLogTab();
    expect(screen.getByText(/79\.25/)).toBeInTheDocument();

    openTestSeriesSection();
    const meText = document.body.textContent ?? '';
    expect(meText).toMatch(/0\s*\/\s*1/);
    expect(meText).toMatch(/0\s*\/\s*24/);
    expect(meText).toMatch(/0\s*\/\s*4/);
    expect(meText).not.toContain('MT-01');

    openBlunderBookSection();
    expect(screen.getByText(/MT-01 updated remediation action/i)).toBeInTheDocument();
  });
});
