import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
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
  findInputInScope,
  findRowOrCard,
  findSelectInScope,
  logTestSeries,
  openBlunderBookSection,
  openMockTestLogTab,
  openPlanTab,
  openSprintSection,
  openSyllabusGridTab,
  openTestSeriesSection,
  openTrajectoryOrOverview,
} from './helpers/tracker-ui-helpers';

describe('TrackerView E2E — Tier 4: Real-World Application Scenarios', { timeout: 60000 }, () => {
  beforeEach(() => {
    resetE2EState();
  });

  afterEach(() => {
    cleanup();
    resetE2EState();
  });

  it('[Scenario 1] Day-in-the-Life Tier 1 Sprint Study & Blunder Sync across cold-start reload', async () => {
    const { unmount } = mountTrackerView();
    openSprintSection();

    const tierSelect = findSelectInScope(document, /tier/i, /^Tier 1$/i);
    setInputValue(tierSelect, 'Tier 1');

    const statusSelect = findSelectInScope(document, /status/i, /^Not Started$/i);
    setInputValue(statusSelect, 'Not Started');

    const blunderNote = 'Syllogism Venn diagram converse trap';
    editSprintTopic(/Verbal Reasoning & Critical Thinking/i, {
      done: 5,
      att: 20,
      cor: 17,
      r1: true,
      formula: 'Updated',
      status: 'Mastered',
      note: blunderNote,
    });

    // Accuracy updates from 154/175 (88.0%) to (154+17)/(175+20) = 171/195 = 87.7%
    expect(document.body.textContent ?? '').toMatch(/87\.7%/);
    unmount();

    const { storageAdapter: reloadedStorage, TrackerView: ReloadedTrackerView } =
      await coldStartReload();
    render(<ReloadedTrackerView />);

    openBlunderBookSection();
    expect(screen.getByText(blunderNote)).toBeInTheDocument();

    const card = findRowOrCard(blunderNote);
    const resolveToggle =
      within(card).queryByRole('checkbox', { name: /resolve/i }) ??
      within(card).getByRole('button', { name: /resolve/i });
    fireEvent.click(resolveToggle);

    const day2 = reloadedStorage.getSprintTopics().find((t) => t.day === 2);
    expect(day2?.status).toBe('Mastered');
    expect(day2?.note).toBe(blunderNote);
    expect(reloadedStorage.getBlunders().find((b) => b.note === blunderNote)?.resolved).toBe(true);
  });

  it('[Scenario 2] Made Easy Test Logging to Blunder Remediation Loop', () => {
    mountTrackerView();
    openTestSeriesSection();

    const remediation = 'Verify dependent source polarity before Thevenin Voc';
    logTestSeries(/ME-TW-01/, {
      status: 'Completed',
      date: '2026-12-01',
      marks: '21.5',
      timeTaken: '40',
      silly: '1',
      conceptual: '2',
      action: remediation,
    });

    const meText = document.body.textContent ?? '';
    expect(meText).toMatch(/1\s*\/\s*24/);
    expect(meText).toMatch(/(?:^|[^\d.])86(?:\.0)?%/);

    openBlunderBookSection();
    expect(screen.getByText(remediation)).toBeInTheDocument();

    const card = findRowOrCard(remediation);
    const resolveToggle =
      within(card).queryByRole('checkbox', { name: /resolve/i }) ??
      within(card).getByRole('button', { name: /resolve/i });
    fireEvent.click(resolveToggle);

    const statusSelect = findSelectInScope(document, /resolution|status/i, /^Resolved$/i);
    setInputValue(statusSelect, 'Resolved');
    expect(screen.getByText(remediation)).toBeInTheDocument();
  });

  it('[Scenario 3] NPTEL vs Made Easy Prioritization & Multi-Category Readiness across reload', async () => {
    const { unmount } = mountTrackerView();
    openTestSeriesSection();

    logTestSeries(/ME-DEMO-01/, {
      status: 'Completed',
      date: '2026-11-28',
      marks: '72',
      timeTaken: '165',
    });
    logTestSeries(/ME-SW-01/, {
      status: 'Completed',
      date: '2026-11-29',
      marks: '38',
      timeTaken: '80',
    });

    expect(document.body.textContent ?? '').toMatch(/1\s*\/\s*1/);
    expect(document.body.textContent ?? '').toMatch(/1\s*\/\s*12/);

    clickSectionOrFail(/nptel/i);
    logTestSeries(/NPTEL-T-01/, {
      status: 'Completed',
      date: '2026-11-30',
      marks: '64',
      timeTaken: '170',
    });
    expect(document.body.textContent ?? '').toMatch(/1\s*\/\s*14/);
    expect(document.body.textContent ?? '').toMatch(/0\s*\/\s*11/);

    unmount();

    const { storageAdapter: reloadedStorage, TrackerView: ReloadedTrackerView } =
      await coldStartReload();
    render(<ReloadedTrackerView />);

    openTestSeriesSection();
    expect(document.body.textContent ?? '').toMatch(/1\s*\/\s*1/);
    expect(document.body.textContent ?? '').toMatch(/1\s*\/\s*12/);
    expect(reloadedStorage.getTestSeries().filter((t) => t.status === 'Completed')).toHaveLength(3);
  });

  it('[Scenario 4] Legacy User Migration & Backup Round-Trip', async () => {
    seedLegacyV1Storage();

    const { storageAdapter: reloadedStorage, TrackerView: ReloadedTrackerView } =
      await coldStartReload();
    const firstRender = render(<ReloadedTrackerView />);

    expect(reloadedStorage.getSprintTopics()).toHaveLength(40);
    expect(reloadedStorage.getTestSeries()).toHaveLength(74);
    expect(reloadedStorage.getMocks().find((m) => m.label === 'MT-01')?.score).toBe(74.5);

    openSprintSection();
    editSprintTopic(/Differential Equations & Complex Analysis/i, {
      done: 4,
      status: 'In Progress',
      note: 'Cauchy residue pole order factor',
    });

    const backupJson = JSON.stringify(reloadedStorage.exportUserData());
    firstRender.unmount();

    reloadedStorage.deleteAccountData();
    resetE2EState();

    const imported = reloadedStorage.importUserData(backupJson);
    expect(imported.success).toBe(true);

    render(<ReloadedTrackerView />);
    openSprintSection();
    expect(hasTextOrDisplayValue(/Cauchy residue pole order factor/i)).toBe(true);

    openMockTestLogTab();
    expect(screen.getByText(/74\.5/)).toBeInTheDocument();
  });

  it('[Scenario 5] Trajectory Gap Review -> Weightage Prioritization -> Custom Blunder Capture', () => {
    mountTrackerView();
    openTrajectoryOrOverview();

    const overviewText = document.body.textContent ?? '';
    expect(overviewText).toMatch(/21\.33/);
    expect(overviewText).toMatch(/37\.33/);
    expect(overviewText).toMatch(/65\.00/);
    expect(overviewText).toMatch(/27\.67/);
    expect(overviewText).toContain('General Aptitude');
    expect(overviewText).toMatch(/15\.0/);
    expect(overviewText).toContain('Analog Circuits');
    expect(overviewText).toMatch(/11\.4/);
    expect(overviewText).toContain('Computer Organisation and Architecture');
    expect(overviewText).toMatch(/0\.0/);

    openBlunderBookSection();
    const addBtn = screen.getByRole('button', { name: /add blunder|\+ add/i });
    fireEvent.click(addBtn);

    const dialog = screen.getByRole('dialog');
    setInputValue(findSelectInScope(dialog, /subject/i, /^Analog Circuits$/i), 'Analog Circuits');
    setInputValue(findSelectInScope(dialog, /error\s*type|type/i, /^Formula$/i), 'Formula');
    setInputValue(
      findInputInScope(dialog, /title|concept|reference/i, /concept|reference|title/i),
      'MOSFET Early Voltage ro',
    );
    setInputValue(
      findInputInScope(dialog, /note|mistake|what went wrong|description/i, /mistake|prevention|note/i),
      'Use ro = 1 / (lambda * ID) instead of Vov / ID',
    );
    fireEvent.click(within(dialog).getByRole('button', { name: /save|add|create|submit/i }));

    setInputValue(findSelectInScope(document, /error\s*type|type/i, /^Formula$/i), 'Formula');
    setInputValue(findSelectInScope(document, /resolution|status/i, /^Active$/i), 'Active');

    const card = findRowOrCard(/MOSFET Early Voltage ro/i);
    const resolveToggle =
      within(card).queryByRole('checkbox', { name: /resolve/i }) ??
      within(card).getByRole('button', { name: /resolve/i });
    fireEvent.click(resolveToggle);

    setInputValue(findSelectInScope(document, /resolution|status/i, /^Resolved$/i), 'Resolved');
    const resolvedCard = findRowOrCard(/MOSFET Early Voltage ro/i);
    fireEvent.click(within(resolvedCard).getByRole('button', { name: /delete|remove/i }));

    expect(screen.queryByText(/MOSFET Early Voltage ro/i)).not.toBeInTheDocument();
  });

  it('[Scenario 6] Dual Compatibility: Preserved Tabs + New Tabs Coexistence', () => {
    mountTrackerView();

    openSyllabusGridTab();
    expect(document.body.textContent ?? '').toMatch(/39/);

    openMockTestLogTab();
    expect(screen.getByText('MT-01')).toBeInTheDocument();
    expect(screen.getByText('MT-10')).toBeInTheDocument();

    openPlanTab();
    fireEvent.click(screen.getByRole('button', { name: /preview 30-day draft|generate/i }));
    expect(document.body.textContent ?? '').toMatch(/Day 1\b|Phase 1|Draft/i);

    openSprintSection();
    expect(screen.getByText(/Random Processes & Power Spectral Density/i)).toBeInTheDocument();

    openTestSeriesSection();
    const tsText = document.body.textContent ?? '';
    expect(tsText).toContain('ME-DEMO-01');
    expect(tsText).toMatch(/0\s*\/\s*24/);
    expect(tsText).not.toContain('MT-01');
  });
});
