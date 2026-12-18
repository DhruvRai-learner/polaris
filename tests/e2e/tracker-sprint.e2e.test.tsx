import {restoreWorkbook} from '../fixtures/workbook';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { storageAdapter } from '@/data/storage/storage-adapter';
import { mountTrackerView, resetE2EState, setInputValue } from './helpers/e2e-harness';
import {
  editSprintTopic,
  findSearchInput,
  findSelectInScope,
  openSprintSection,
} from './helpers/tracker-ui-helpers';

describe('TrackerView UI E2E — Feature #7: 40-Day Sprint UI (Tiers 1-2)', { timeout: 60000 }, () => {
  beforeEach(() => {
    resetE2EState();
    restoreWorkbook();
  });

  afterEach(() => {
    cleanup();
    resetE2EState();
    vi.restoreAllMocks();
  });

  it('[Tier 1] renders all 40 Sprint topics (Days 1-40) including Day 24 Random Processes & Power Spectral Density', () => {
    mountTrackerView();
    openSprintSection();

    const text = document.body.textContent ?? '';
    expect(text).toContain('Numerical Ability: Percentages, Ratios & Work');
    expect(text).toContain('Random Processes & Power Spectral Density');
    expect(text).toContain('Semiconductor Energy Bands & Carrier Concentrations');
    expect(text).toContain('Instruction Pipelining, Cache & Memory Hierarchy');
    expect(text).toMatch(/40/);
  });

  it('[Tier 1] filters topics by Tier (Tier 1 vs Tier 4)', () => {
    mountTrackerView();
    openSprintSection();

    const tierSelect = findSelectInScope(document, /tier/i, /^Tier 1$/i);
    setInputValue(tierSelect, 'Tier 1');

    expect(screen.getByText(/Linear Algebra: Eigenvalues & Cayley-Hamilton/i)).toBeInTheDocument();
    expect(screen.queryByText(/Routh-Hurwitz Stability & Root Locus Rules/i)).not.toBeInTheDocument();

    setInputValue(tierSelect, 'Tier 4');
    expect(screen.getByText(/Maxwell Equations & Uniform Plane Waves/i)).toBeInTheDocument();
    expect(screen.queryByText(/Linear Algebra: Eigenvalues & Cayley-Hamilton/i)).not.toBeInTheDocument();
  });

  it('[Tier 1] filters topics by Subject and Status', () => {
    mountTrackerView();
    openSprintSection();

    const subjectSelect = findSelectInScope(document, /subject/i, /^Control Systems$/i);
    setInputValue(subjectSelect, 'Control Systems');

    expect(screen.getByText(/Routh-Hurwitz Stability & Root Locus Rules/i)).toBeInTheDocument();
    expect(screen.getByText(/Bode Plots & Gain\/Phase Margins/i)).toBeInTheDocument();
    expect(screen.queryByText(/Boolean Algebra & K-Maps Simplification/i)).not.toBeInTheDocument();

    const statusSelect = findSelectInScope(document, /status/i, /^Mastered$/i);
    setInputValue(statusSelect, 'Mastered');

    expect(screen.getByText(/Routh-Hurwitz Stability & Root Locus Rules/i)).toBeInTheDocument();
    expect(screen.queryByText(/Bode Plots & Gain\/Phase Margins/i)).not.toBeInTheDocument();
  });

  it('[Tier 1] searches Sprint topics by topic name, subject, and blunder note', () => {
    mountTrackerView();
    openSprintSection();

    const searchInput = findSearchInput(/search|topic|subject|note/i);
    setInputValue(searchInput, 'Random Processes');

    expect(screen.getByText(/Random Processes & Power Spectral Density/i)).toBeInTheDocument();
    expect(screen.queryByText(/Numerical Ability: Percentages, Ratios & Work/i)).not.toBeInTheDocument();

    setInputValue(searchInput, 'eigenvalue');
    expect(screen.getByText(/Linear Algebra: Eigenvalues & Cayley-Hamilton/i)).toBeInTheDocument();
  });

  it('[Tier 1] supports inline edits (pp, r1/r2/r3, status, formula) and persists to storageAdapter', () => {
    mountTrackerView();
    openSprintSection();

    editSprintTopic(/Verbal Reasoning & Critical Thinking/i, {
      pp: true,
      r1: true,
      status: 'Mastered',
      formula: 'Updated',
    });

    const topics = storageAdapter.getSprintTopics();
    const day2 = topics.find((t) => t.day === 2);
    expect(day2).toBeDefined();
    expect(day2?.pp).toBe(true);
    expect(day2?.r1).toBe(true);
    expect(day2?.status).toBe('Mastered');
    expect(day2?.formula).toBe('Updated');
  });

  it('[Tier 1] updates live telemetry for Updated formula count and PYQ accuracy percentage', () => {
    mountTrackerView();
    openSprintSection();

    const initialText = document.body.textContent ?? '';
    // Seeded baseline across INITIAL_SPRINT_TOPICS: att = 175, cor = 154 -> 88.0%
    expect(initialText).toMatch(/(?:^|[^\d.])88(?:\.0)?%/);

    editSprintTopic(/Verbal Reasoning & Critical Thinking/i, {
      att: 20,
      cor: 10,
      formula: 'Updated',
    });

    const updatedText = document.body.textContent ?? '';
    // Total attempted becomes 175 + 20 = 195; correct becomes 154 + 10 = 164 -> 84.1%
    expect(updatedText).toMatch(/84\.1%/);
    const day2 = storageAdapter.getSprintTopics().find((t) => t.day === 2);
    expect(day2?.formula).toBe('Updated');
    expect(day2?.att).toBe(20);
    expect(day2?.cor).toBe(10);
  });

  it('[Tier 2] shows empty state on unmatched filter and restores all 40 topics via Clear/Reset filters', () => {
    mountTrackerView();
    openSprintSection();

    const searchInput = findSearchInput(/search|topic|subject|note/i);
    setInputValue(searchInput, 'zzznonexistenttopic999');

    expect(screen.getByText(/no\s+(?:sprint\s+)?topics\s+match/i)).toBeInTheDocument();

    const clearBtn = screen.getAllByRole('button', { name: /clear|reset/i })[0];
    expect(clearBtn).toBeDefined();
    if (clearBtn) {
      fireEvent.click(clearBtn);
    }

    expect(screen.getByText(/Numerical Ability: Percentages, Ratios & Work/i)).toBeInTheDocument();
    expect(screen.getByText(/Instruction Pipelining, Cache & Memory Hierarchy/i)).toBeInTheDocument();
  });

  it('[Tier 2] rejects cor > att with a validation error without saving invalid state', () => {
    mountTrackerView();
    openSprintSection();

    editSprintTopic(/Verbal Reasoning & Critical Thinking/i, {
      att: 5,
      cor: 8,
    });

    expect(document.body.textContent ?? '').toMatch(/exceed|cannot|invalid|attempted/i);
    const day2 = storageAdapter.getSprintTopics().find((t) => t.day === 2);
    expect(day2?.att).toBe(0);
    expect(day2?.cor).toBe(0);
  });

  it('[Tier 2] rejects negative done, att, or cor inputs without corrupting persisted counts', () => {
    mountTrackerView();
    openSprintSection();

    editSprintTopic(/Linear Algebra: Eigenvalues & Cayley-Hamilton/i, {
      done: -2,
      att: -1,
      cor: -1,
    });

    const day3 = storageAdapter.getSprintTopics().find((t) => t.day === 3);
    expect(day3?.done).toBeGreaterThanOrEqual(0);
    expect(day3?.att).toBeGreaterThanOrEqual(0);
    expect(day3?.cor).toBeGreaterThanOrEqual(0);
    expect(day3?.done).toBe(10);
    expect(day3?.att).toBe(30);
    expect(day3?.cor).toBe(27);
  });

  it('[Tier 2] handles att === 0 gracefully with 0.0% / 0% and no NaN', () => {
    mountTrackerView();
    openSprintSection();

    const subjectSelect = findSelectInScope(document, /subject/i, /^Electronic Devices$/i);
    setInputValue(subjectSelect, 'Electronic Devices');

    const text = document.body.textContent ?? '';
    expect(text).not.toMatch(/NaN/i);
    expect(text).not.toMatch(/Infinity/i);
    expect(text).toMatch(/(?:^|[^\d.])0(?:\.0)?%/);
  });

  it('[Tier 2] handles regex metacharacters and HTML-like strings in Sprint search without crashing', () => {
    mountTrackerView();
    openSprintSection();

    const searchInput = findSearchInput(/search|topic|subject|note/i);
    setInputValue(searchInput, '.*+?^${}()|[]\\<script>');

    expect(screen.getByText(/no\s+(?:sprint\s+)?topics\s+match/i)).toBeInTheDocument();
    expect(document.body.textContent ?? '').not.toMatch(/NaN|undefined/);
  });
});
