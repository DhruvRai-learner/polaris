import type {
  Attempt,
  BlunderEntry,
  BlunderErrorType,
  ExamTarget,
  FormulaStatus,
  MistakeRootCause,
  MockLogEntry,
  PolarisExportData,
  Run,
  SkillEvent,
  SprintStatus,
  SprintTier,
  SprintTopic,
  TestSeriesEntry,
  TestSeriesStatus,
  TopicProgress,
  UserProfile,
} from '@/domain/types';
import {
  createInitialSprintTopics,
  createInitialTestSeries,
  getDerivedBlunderEntries,
} from '@/domain/gate-tracker-data';
import { PolarisExportDataSchema } from '../content/schemas';
import { clearUserLocalCaches } from '../firestore/local-cache';

import seedDataRaw from '../../../content/seed-user-data.json';

const STORAGE_KEY = 'polaris_user_data_v1';

export type SyncState = 'Saved' | 'Saving' | 'Offline (will sync)';

interface StorageState {
  profile: UserProfile;
  targets: Record<string, ExamTarget>;
  topicProgress: Record<string, TopicProgress>;
  mocks: MockLogEntry[];
  runs: Run[];
  attempts: Attempt[];
  events: SkillEvent[];
  lastExportedAt?: string;
  missedQuestionIds?: string[];
  mistakeRootCauses?: Record<string, MistakeRootCause>;
  sprintTopics: SprintTopic[];
  testSeries: TestSeriesEntry[];
  customBlunders: BlunderEntry[];
  resolvedBlunderIds: string[];
}

const VALID_SPRINT_TIERS = new Set<SprintTier>(['Tier 1', 'Tier 2', 'Tier 3', 'Tier 4']);
const VALID_SPRINT_STATUSES = new Set<SprintStatus>(['Not Started', 'In Progress', 'Mastered']);
const VALID_FORMULA_STATUSES = new Set<FormulaStatus>(['Pending', 'In Progress', 'Updated']);
const VALID_TEST_STATUSES = new Set<TestSeriesStatus>(['Not Started', 'In Progress', 'Completed']);
const VALID_TEST_STATES = new Set<TestSeriesEntry['state']>(['Active', 'Upcoming']);
const VALID_TEST_PRIORITIES = new Set<TestSeriesEntry['priority']>(['Primary', 'Least Priority']);
const VALID_BLUNDER_ERROR_TYPES = new Set<BlunderErrorType>(['Conceptual', 'Silly', 'Formula']);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function normalizeSprintTopics(raw: unknown): SprintTopic[] {
  const seeds = createInitialSprintTopics();
  if (!Array.isArray(raw) || raw.length === 0) {
    return seeds;
  }

  const byDay = new Map<number, Record<string, unknown>>();
  for (const item of raw) {
    if (item && typeof item === 'object') {
      const record = item as Record<string, unknown>;
      if (typeof record['day'] === 'number' && Number.isFinite(record['day'])) {
        byDay.set(record['day'], record);
      }
    }
  }

  return seeds
    .map((seed) => {
      const stored = byDay.get(seed.day);
      if (!stored) return seed;

      const done =
        typeof stored['done'] === 'number' && Number.isInteger(stored['done']) && stored['done'] >= 0
          ? stored['done']
          : seed.done;
      const total =
        typeof stored['total'] === 'number' && Number.isInteger(stored['total']) && stored['total'] >= 0
          ? stored['total']
          : seed.total;
      const att =
        typeof stored['att'] === 'number' && Number.isInteger(stored['att']) && stored['att'] >= 0
          ? stored['att']
          : seed.att;
      const rawCor =
        typeof stored['cor'] === 'number' && Number.isInteger(stored['cor']) && stored['cor'] >= 0
          ? stored['cor']
          : seed.cor;
      const cor = Math.min(rawCor, att);

      const tier = VALID_SPRINT_TIERS.has(stored['tier'] as SprintTier)
        ? (stored['tier'] as SprintTier)
        : seed.tier;
      const formula = VALID_FORMULA_STATUSES.has(stored['formula'] as FormulaStatus)
        ? (stored['formula'] as FormulaStatus)
        : seed.formula;
      const status = VALID_SPRINT_STATUSES.has(stored['status'] as SprintStatus)
        ? (stored['status'] as SprintStatus)
        : seed.status;

      return {
        day: seed.day,
        tier,
        subject: typeof stored['subject'] === 'string' && stored['subject'].trim() ? stored['subject'] : seed.subject,
        topic: typeof stored['topic'] === 'string' && stored['topic'].trim() ? stored['topic'] : seed.topic,
        pp: typeof stored['pp'] === 'boolean' ? stored['pp'] : seed.pp,
        done,
        total,
        att,
        cor,
        r1: typeof stored['r1'] === 'boolean' ? stored['r1'] : seed.r1,
        r2: typeof stored['r2'] === 'boolean' ? stored['r2'] : seed.r2,
        r3: typeof stored['r3'] === 'boolean' ? stored['r3'] : seed.r3,
        formula,
        status,
        note: typeof stored['note'] === 'string' ? stored['note'] : seed.note,
      };
    })
    .sort((a, b) => a.day - b.day);
}

function normalizeTestSeries(raw: unknown): TestSeriesEntry[] {
  const seeds = createInitialTestSeries();
  if (!Array.isArray(raw) || raw.length === 0) {
    return seeds;
  }

  const byId = new Map<string, Record<string, unknown>>();
  for (const item of raw) {
    if (item && typeof item === 'object') {
      const record = item as Record<string, unknown>;
      if (typeof record['id'] === 'string' && record['id'].length > 0) {
        byId.set(record['id'], record);
      }
    }
  }

  return seeds.map((seed) => {
    const stored = byId.get(seed.id);
    if (!stored) return seed;

    const status = VALID_TEST_STATUSES.has(stored['status'] as TestSeriesStatus)
      ? (stored['status'] as TestSeriesStatus)
      : seed.status;

    let marks: number | null = seed.marks;
    if (stored['marks'] === null) {
      marks = null;
    } else if (
      typeof stored['marks'] === 'number' &&
      Number.isFinite(stored['marks']) &&
      stored['marks'] >= -33 &&
      stored['marks'] <= seed.maxMarks
    ) {
      marks = stored['marks'];
    }

    let timeTaken: number | null = seed.timeTaken;
    if (stored['timeTaken'] === null) {
      timeTaken = null;
    } else if (
      typeof stored['timeTaken'] === 'number' &&
      Number.isFinite(stored['timeTaken']) &&
      stored['timeTaken'] >= 0
    ) {
      timeTaken = stored['timeTaken'];
    }

    const silly =
      typeof stored['silly'] === 'number' && Number.isInteger(stored['silly']) && stored['silly'] >= 0
        ? stored['silly']
        : seed.silly;
    const conceptual =
      typeof stored['conceptual'] === 'number' &&
      Number.isInteger(stored['conceptual']) &&
      stored['conceptual'] >= 0
        ? stored['conceptual']
        : seed.conceptual;

    return {
      ...seed,
      status,
      date: typeof stored['date'] === 'string' ? stored['date'] : seed.date,
      marks,
      timeTaken,
      silly,
      conceptual,
      action: typeof stored['action'] === 'string' ? stored['action'] : seed.action,
    };
  });
}

function normalizeCustomBlunders(raw: unknown): BlunderEntry[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const seenIds = new Set<string>();
  const result: BlunderEntry[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const record = item as Record<string, unknown>;
    if (record['source'] !== undefined && record['source'] !== 'custom') continue;

    const rawId = typeof record['id'] === 'string' ? record['id'].trim() : '';
    const subject = typeof record['subject'] === 'string' ? record['subject'].trim() : '';
    const title = typeof record['title'] === 'string' ? record['title'].trim() : '';
    const note = typeof record['note'] === 'string' ? record['note'].trim() : '';
    if (!rawId || !subject || !title || !note) continue;

    let id = /^(topic|test|mock)-/.test(rawId) ? `custom-migrated-${rawId}` : rawId;
    if (seenIds.has(id)) {
      if (id === rawId) {
        // Deduplicate identical custom IDs
        continue;
      }
      let counter = 1;
      while (seenIds.has(`${id}-${counter}`)) {
        counter += 1;
      }
      id = `${id}-${counter}`;
    }
    seenIds.add(id);

    const errorType = VALID_BLUNDER_ERROR_TYPES.has(record['errorType'] as BlunderErrorType)
      ? (record['errorType'] as BlunderErrorType)
      : 'Conceptual';

    result.push({
      id,
      source: 'custom',
      sourceId:
        id === rawId && typeof record['sourceId'] === 'string' && record['sourceId'].trim()
          ? record['sourceId'].trim()
          : id,
      subject,
      errorType,
      title,
      note,
      resolved: Boolean(record['resolved']),
      canDelete: true,
      createdAt: typeof record['createdAt'] === 'string' ? record['createdAt'] : '',
    });
  }
  return result;
}

function normalizeResolvedBlunderIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of raw) {
    if (typeof item === 'string' && item.trim().length > 0 && !seen.has(item)) {
      seen.add(item);
      result.push(item);
    }
  }
  return result;
}

function getDefaultState(): StorageState {
  const seed = seedDataRaw as {
    topicProgress?: Record<string, TopicProgress>;
    mocks?: MockLogEntry[];
  };

  return {
    profile: {
      displayName: 'Aspirant',
      createdAt: new Date().toISOString(),
      theme: 'system',
      activeExamIds: ['gate-ece'],
      schemaVersion: 1,
    },
    targets: {
      'gate-ece': {
        examId: 'gate-ece',
        date: '2027-02-06',
        label: 'Exam window opens',
        source: 'official',
        updatedAt: new Date().toISOString(),
      },
    },
    topicProgress: seed.topicProgress ?? {},
    mocks: seed.mocks ?? [],
    runs: [],
    attempts: [],
    events: [],
    lastExportedAt: undefined,
    missedQuestionIds: [],
    mistakeRootCauses: {},
    sprintTopics: createInitialSprintTopics(),
    testSeries: createInitialTestSeries(),
    customBlunders: [],
    resolvedBlunderIds: [],
  };
}

export class StorageAdapter {
  private state: StorageState;
  private syncState: SyncState = 'Saved';
  private syncListeners = new Set<(status: SyncState) => void>();
  private changeListeners = new Set<() => void>();

  constructor() {
    this.state = this.loadFromStorage();
  }

  private loadFromStorage(): StorageState {
    if (typeof window === 'undefined') {
      return getDefaultState();
    }
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const initial = getDefaultState();
        localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
        return initial;
      }
      const parsed: unknown = JSON.parse(raw);
      if (
        isPlainObject(parsed) &&
        isPlainObject(parsed['profile']) &&
        parsed['profile']['schemaVersion'] === 1
      ) {
        const defaults = getDefaultState();
        const rawProfile = parsed['profile'];
        const rawTheme = rawProfile['theme'];
        const theme =
          rawTheme === 'light' || rawTheme === 'dark' || rawTheme === 'system'
            ? rawTheme
            : defaults.profile.theme;

        const profile: UserProfile = {
          displayName:
            typeof rawProfile['displayName'] === 'string' && rawProfile['displayName'].trim()
              ? rawProfile['displayName']
              : defaults.profile.displayName,
          createdAt:
            typeof rawProfile['createdAt'] === 'string'
              ? rawProfile['createdAt']
              : defaults.profile.createdAt,
          theme,
          activeExamIds: Array.isArray(rawProfile['activeExamIds'])
            ? rawProfile['activeExamIds'].filter((id): id is string => typeof id === 'string')
            : defaults.profile.activeExamIds,
          ...(typeof rawProfile['deletionRequested'] === 'boolean'
            ? { deletionRequested: rawProfile['deletionRequested'] }
            : {}),
          schemaVersion: 1,
        };

        return {
          ...defaults,
          profile,
          targets: isPlainObject(parsed['targets'])
            ? (parsed['targets'] as Record<string, ExamTarget>)
            : defaults.targets,
          topicProgress: isPlainObject(parsed['topicProgress'])
            ? (parsed['topicProgress'] as Record<string, TopicProgress>)
            : defaults.topicProgress,
          mocks: Array.isArray(parsed['mocks'])
            ? (parsed['mocks'] as MockLogEntry[])
            : defaults.mocks,
          runs: Array.isArray(parsed['runs']) ? (parsed['runs'] as Run[]) : defaults.runs,
          attempts: Array.isArray(parsed['attempts'])
            ? (parsed['attempts'] as Attempt[])
            : defaults.attempts,
          events: Array.isArray(parsed['events'])
            ? (parsed['events'] as SkillEvent[])
            : defaults.events,
          lastExportedAt:
            typeof parsed['lastExportedAt'] === 'string'
              ? parsed['lastExportedAt']
              : defaults.lastExportedAt,
          missedQuestionIds: Array.isArray(parsed['missedQuestionIds'])
            ? parsed['missedQuestionIds'].filter((id): id is string => typeof id === 'string')
            : defaults.missedQuestionIds,
          mistakeRootCauses: isPlainObject(parsed['mistakeRootCauses'])
            ? (parsed['mistakeRootCauses'] as Record<string, MistakeRootCause>)
            : defaults.mistakeRootCauses,
          sprintTopics: normalizeSprintTopics(parsed['sprintTopics']),
          testSeries: normalizeTestSeries(parsed['testSeries']),
          customBlunders: normalizeCustomBlunders(parsed['customBlunders']),
          resolvedBlunderIds: normalizeResolvedBlunderIds(parsed['resolvedBlunderIds']),
        };
      }
      return getDefaultState();
    } catch {
      return getDefaultState();
    }
  }

  private saveToStorage(): void {
    this.setSyncState('Saving');
    try {
      if (typeof window !== 'undefined') {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
        localStorage.setItem('polaris.targets.v1', JSON.stringify(this.state.targets));
        localStorage.setItem('polaris.topicProgress.v1', JSON.stringify(this.state.topicProgress));
        localStorage.setItem('polaris.mocks.v1', JSON.stringify(this.state.mocks));
        localStorage.setItem('polaris.runs.v1', JSON.stringify(this.state.runs));
        localStorage.setItem('polaris.attempts.v1', JSON.stringify(this.state.attempts));
        localStorage.setItem('polaris.events.v1', JSON.stringify(this.state.events));
        localStorage.setItem('polaris.mistakes.v1', JSON.stringify(this.state.missedQuestionIds ?? []));
        localStorage.setItem('polaris.sprintTopics.v1', JSON.stringify(this.state.sprintTopics));
        localStorage.setItem('polaris.testSeries.v1', JSON.stringify(this.state.testSeries));
        localStorage.setItem('polaris.customBlunders.v1', JSON.stringify(this.state.customBlunders));
        localStorage.setItem(
          'polaris.resolvedBlunderIds.v1',
          JSON.stringify(this.state.resolvedBlunderIds),
        );
        if (this.state.lastExportedAt) {
          localStorage.setItem('polaris.lastExportedAt.v1', this.state.lastExportedAt);
        } else {
          localStorage.removeItem('polaris.lastExportedAt.v1');
        }
        const activeRun = this.state.runs.find((r) => !r.finishedAt) ?? null;
        if (activeRun) {
          localStorage.setItem('polaris.activeRun.v1', JSON.stringify(activeRun));
        } else {
          localStorage.removeItem('polaris.activeRun.v1');
        }
        localStorage.setItem('polaris.profile.v1', JSON.stringify(this.state.profile));
        if (localStorage.getItem('polaris.theme.v1') === null) {
          localStorage.setItem('polaris.theme.v1', this.state.profile.theme);
        }
      }
      setTimeout(() => {
        this.setSyncState(navigator.onLine ? 'Saved' : 'Offline (will sync)');
      }, 150);
    } catch {
      this.setSyncState('Offline (will sync)');
    }
    this.notifyChange();
  }

  public setSyncState(newState: SyncState) {
    this.syncState = newState;
    for (const listener of this.syncListeners) {
      listener(this.syncState);
    }
  }

  public subscribeSync(listener: (status: SyncState) => void): () => void {
    this.syncListeners.add(listener);
    listener(this.syncState);
    return () => this.syncListeners.delete(listener);
  }

  public subscribe(listener: () => void): () => void {
    this.changeListeners.add(listener);
    return () => this.changeListeners.delete(listener);
  }

  private notifyChange(): void {
    for (const listener of this.changeListeners) {
      listener();
    }
  }

  // Profile
  public getProfile(): UserProfile {
    return { ...this.state.profile };
  }

  public updateProfile(updates: Partial<UserProfile>): UserProfile {
    this.state.profile = { ...this.state.profile, ...updates };
    if (updates.theme !== undefined && typeof window !== 'undefined') {
      try {
        localStorage.setItem('polaris.theme.v1', this.state.profile.theme);
      } catch {
        // Ignore storage quota errors here; saveToStorage handles sync state
      }
    }
    this.saveToStorage();
    return this.getProfile();
  }

  // Targets
  public getTarget(examId: string): ExamTarget | null {
    return this.state.targets[examId] ? { ...this.state.targets[examId]! } : null;
  }

  public setTarget(target: ExamTarget): void {
    this.state.targets[target.examId] = {
      ...target,
      updatedAt: new Date().toISOString(),
    };
    this.saveToStorage();
  }

  // Topic Progress
  public getAllProgress(): Record<string, TopicProgress> {
    return { ...this.state.topicProgress };
  }

  public getProgress(topicId: string): TopicProgress | null {
    return this.state.topicProgress[topicId] ? { ...this.state.topicProgress[topicId]! } : null;
  }

  public updateProgress(topicId: string, updates: Partial<TopicProgress>): TopicProgress {
    const existing = this.state.topicProgress[topicId] ?? {
      topicId,
      lecturesDone: 0,
      revisions: { r1: false, r2: false, r3: false },
      formulaStatus: 'Pending',
      confidence: 1,
      status: 'not-started',
      notes: '',
      externalPyqAttempted: 0,
      externalPyqCorrect: 0,
      updatedAt: new Date().toISOString(),
    };

    const updated: TopicProgress = {
      ...existing,
      ...updates,
      updatedAt: new Date().toISOString(),
    };

    this.state.topicProgress[topicId] = updated;
    this.saveToStorage();
    return updated;
  }

  // Mocks
  public getMocks(): MockLogEntry[] {
    return [...this.state.mocks];
  }

  public addMock(entry: Omit<MockLogEntry, 'id'>): MockLogEntry {
    const baseId = `mock-${Date.now()}`;
    let id = baseId;
    let counter = 1;
    const existingIds = new Set(this.state.mocks.map((m) => m.id));
    while (existingIds.has(id)) {
      id = `${baseId}-${counter++}`;
    }

    const newEntry: MockLogEntry = {
      ...entry,
      id,
    };
    this.state.mocks.push(newEntry);
    this.saveToStorage();
    return newEntry;
  }

  public updateMock(id: string, updates: Partial<MockLogEntry>): void {
    const idx = this.state.mocks.findIndex((m) => m.id === id);
    if (idx !== -1) {
      const nextUpdates: Partial<MockLogEntry> = { ...updates };
      if (updates.action !== undefined) {
        if (typeof updates.action !== 'string') {
          throw new Error('Mock action must be a string.');
        }
        if (updates.action.trim() === '') {
          nextUpdates.action = '';
          const blunderId = `mock-${id}`;
          this.state.resolvedBlunderIds = this.state.resolvedBlunderIds.filter(
            (rid) => rid !== blunderId,
          );
        }
      }
      this.state.mocks[idx] = { ...this.state.mocks[idx]!, ...nextUpdates };
      this.saveToStorage();
    }
  }

  public deleteMock(id: string): void {
    this.state.mocks = this.state.mocks.filter((m) => m.id !== id);
    const blunderId = `mock-${id}`;
    this.state.resolvedBlunderIds = this.state.resolvedBlunderIds.filter(
      (rid) => rid !== blunderId,
    );
    this.saveToStorage();
  }

  // Runs
  public getRuns(): Run[] {
    return [...this.state.runs];
  }

  public getActiveRun(now: Date = new Date()): Run | null {
    const active = this.state.runs.find((r) => !r.finishedAt && r.outcome !== 'abandoned');
    if (!active) return null;

    // Run lifecycle: abandon after 24 hours past the deadline on next open
    const deadlineMs = new Date(active.deadlineAt).getTime();
    const nowMs = now.getTime();
    const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

    if (nowMs - deadlineMs > TWENTY_FOUR_HOURS_MS) {
      active.outcome = 'abandoned';
      active.finishedAt = now.toISOString();
      this.saveToStorage();
      this.appendEvent({
        id: `ev-abandon-timeout-${active.id}`,
        kind: 'run_abandoned',
        at: now.toISOString(),
        payload: {
          runId: active.id,
          reason: 'expired_24h',
        },
      });
      return null;
    }

    return { ...active };
  }

  public startRun(run: Run): void {
    // Abandon any existing active run to uphold one-active-run invariant
    for (const r of this.state.runs) {
      if (!r.finishedAt && r.outcome !== 'abandoned') {
        r.outcome = 'abandoned';
        r.finishedAt = new Date().toISOString();
      }
    }
    this.state.runs.push(run);
    this.saveToStorage();
  }

  public updateRun(id: string, updates: Partial<Run>): Run | null {
    const run = this.state.runs.find((r) => r.id === id);
    if (!run) return null;

    Object.assign(run, updates);
    this.saveToStorage();
    return { ...run };
  }

  public finishRun(id: string, updates: Partial<Run>): Run | null {
    const run = this.state.runs.find((r) => r.id === id);
    if (!run) return null;

    Object.assign(run, updates, { finishedAt: updates.finishedAt || new Date().toISOString() });
    this.saveToStorage();
    return { ...run };
  }

  public abandonRun(id: string): void {
    const run = this.state.runs.find((r) => r.id === id);
    if (run) {
      run.outcome = 'abandoned';
      run.finishedAt = new Date().toISOString();
      this.saveToStorage();
    }
  }

  // Attempts
  public getAttempts(): Attempt[] {
    return [...this.state.attempts];
  }

  public saveAttempt(attempt: Attempt): void {
    this.state.attempts.push(attempt);
    this.saveToStorage();
  }

  // Events (append-only)
  public getEvents(): SkillEvent[] {
    return [...this.state.events];
  }

  public appendEvent(event: SkillEvent): void {
    // Prevent duplicate event ids
    if (!this.state.events.some((e) => e.id === event.id)) {
      this.state.events.push(event);
      this.saveToStorage();
    }
  }

  // Last Export Tracking
  public getLastExportedAt(): string | null {
    return this.state.lastExportedAt || null;
  }

  public recordExport(): void {
    this.state.lastExportedAt = new Date().toISOString();
    this.saveToStorage();
  }

  // Mistakes Queue Tracking
  public getMissedQuestionIds(): string[] {
    return [...(this.state.missedQuestionIds || [])];
  }

  public recordMistake(questionId: string): void {
    if (!this.state.missedQuestionIds) {
      this.state.missedQuestionIds = [];
    }
    if (!this.state.missedQuestionIds.includes(questionId)) {
      this.state.missedQuestionIds.push(questionId);
      this.saveToStorage();
    }
  }

  public resolveMistake(questionId: string): void {
    if (this.state.missedQuestionIds && this.state.missedQuestionIds.includes(questionId)) {
      this.state.missedQuestionIds = this.state.missedQuestionIds.filter((id) => id !== questionId);
      if (this.state.mistakeRootCauses) {
        delete this.state.mistakeRootCauses[questionId];
      }
      this.saveToStorage();
    }
  }

  public getMistakeRootCause(questionId: string): MistakeRootCause | undefined {
    return this.state.mistakeRootCauses?.[questionId];
  }

  public setMistakeRootCause(questionId: string, tag: MistakeRootCause): void {
    if (!this.state.mistakeRootCauses) {
      this.state.mistakeRootCauses = {};
    }
    this.state.mistakeRootCauses[questionId] = tag;
    this.saveToStorage();
  }

  // 40-Day Sprint Topics
  public getSprintTopics(): SprintTopic[] {
    return this.state.sprintTopics.map((topic) => ({ ...topic }));
  }

  public updateSprintTopic(
    day: number,
    patch: Partial<Omit<SprintTopic, 'day'>>,
  ): SprintTopic[] {
    const idx = this.state.sprintTopics.findIndex((topic) => topic.day === day);
    if (idx === -1) {
      throw new Error(`Sprint topic for Day ${day} not found.`);
    }

    const existing = this.state.sprintTopics[idx]!;
    const nextDone = patch.done !== undefined ? patch.done : existing.done;
    const nextTotal = patch.total !== undefined ? patch.total : existing.total;
    const nextAtt = patch.att !== undefined ? patch.att : existing.att;
    const nextCor = patch.cor !== undefined ? patch.cor : existing.cor;

    if (typeof nextDone !== 'number' || !Number.isInteger(nextDone) || nextDone < 0) {
      throw new Error('Lectures done must be a non-negative integer.');
    }
    if (typeof nextTotal !== 'number' || !Number.isInteger(nextTotal) || nextTotal < 0) {
      throw new Error('Total lectures must be a non-negative integer.');
    }
    if (typeof nextAtt !== 'number' || !Number.isInteger(nextAtt) || nextAtt < 0) {
      throw new Error('PYQs attempted must be a non-negative integer.');
    }
    if (typeof nextCor !== 'number' || !Number.isInteger(nextCor) || nextCor < 0) {
      throw new Error('PYQs correct must be a non-negative integer.');
    }
    if (nextCor > nextAtt) {
      throw new Error('PYQs correct cannot exceed PYQs attempted.');
    }
    if (patch.tier !== undefined && !VALID_SPRINT_TIERS.has(patch.tier)) {
      throw new Error(`Invalid sprint tier: "${String(patch.tier)}".`);
    }
    if (patch.formula !== undefined && !VALID_FORMULA_STATUSES.has(patch.formula)) {
      throw new Error(`Invalid formula status: "${String(patch.formula)}".`);
    }
    if (patch.status !== undefined && !VALID_SPRINT_STATUSES.has(patch.status)) {
      throw new Error(`Invalid sprint status: "${String(patch.status)}".`);
    }
    if (patch.subject !== undefined && (typeof patch.subject !== 'string' || patch.subject.trim().length === 0)) {
      throw new Error('Sprint subject must be a non-empty string.');
    }
    if (patch.topic !== undefined && (typeof patch.topic !== 'string' || patch.topic.trim().length === 0)) {
      throw new Error('Sprint topic title must be a non-empty string.');
    }
    if (patch.note !== undefined && typeof patch.note !== 'string') {
      throw new Error('Sprint note must be a string.');
    }
    if (patch.pp !== undefined && typeof patch.pp !== 'boolean') {
      throw new Error('PracticePaper PYQ flag (pp) must be a boolean.');
    }
    if (patch.r1 !== undefined && typeof patch.r1 !== 'boolean') {
      throw new Error('Revision flag r1 must be a boolean.');
    }
    if (patch.r2 !== undefined && typeof patch.r2 !== 'boolean') {
      throw new Error('Revision flag r2 must be a boolean.');
    }
    if (patch.r3 !== undefined && typeof patch.r3 !== 'boolean') {
      throw new Error('Revision flag r3 must be a boolean.');
    }

    const nextSubject = patch.subject !== undefined ? patch.subject.trim() : existing.subject;
    const nextTopic = patch.topic !== undefined ? patch.topic.trim() : existing.topic;
    const nextNote =
      patch.note !== undefined ? (patch.note.trim() === '' ? '' : patch.note) : existing.note;

    if (patch.note !== undefined && nextNote === '') {
      const blunderId = `topic-${day}`;
      this.state.resolvedBlunderIds = this.state.resolvedBlunderIds.filter(
        (rid) => rid !== blunderId,
      );
    }

    const updated: SprintTopic = {
      ...existing,
      ...patch,
      day: existing.day,
      subject: nextSubject,
      topic: nextTopic,
      note: nextNote,
      done: nextDone,
      total: nextTotal,
      att: nextAtt,
      cor: nextCor,
    };

    this.state.sprintTopics[idx] = updated;
    this.saveToStorage();
    return this.getSprintTopics();
  }

  // 74 Test Series (49 Made Easy + 25 NPTEL)
  public getTestSeries(): TestSeriesEntry[] {
    return this.state.testSeries.map((entry) => ({ ...entry }));
  }

  public updateTestSeriesEntry(
    id: string,
    patch: Partial<Omit<TestSeriesEntry, 'id' | 'series' | 'category' | 'mins' | 'maxMarks'>>,
  ): TestSeriesEntry[] {
    const idx = this.state.testSeries.findIndex((entry) => entry.id === id);
    if (idx === -1) {
      throw new Error(`Test series entry "${id}" not found.`);
    }

    const existing = this.state.testSeries[idx]!;

    if (patch.marks !== undefined && patch.marks !== null) {
      if (typeof patch.marks !== 'number' || !Number.isFinite(patch.marks)) {
        throw new Error('Marks obtained must be a finite number.');
      }
      if (patch.marks < -33) {
        throw new Error('Marks obtained cannot be below -33.');
      }
      if (patch.marks > existing.maxMarks) {
        throw new Error(`Marks obtained cannot exceed maximum marks (${existing.maxMarks}).`);
      }
    }

    if (patch.timeTaken !== undefined && patch.timeTaken !== null) {
      if (
        typeof patch.timeTaken !== 'number' ||
        !Number.isFinite(patch.timeTaken) ||
        patch.timeTaken < 0
      ) {
        throw new Error('Time taken must be a finite non-negative number.');
      }
    }

    if (patch.silly !== undefined) {
      if (typeof patch.silly !== 'number' || !Number.isInteger(patch.silly) || patch.silly < 0) {
        throw new Error('Silly error count must be a non-negative integer.');
      }
    }

    if (patch.conceptual !== undefined) {
      if (
        typeof patch.conceptual !== 'number' ||
        !Number.isInteger(patch.conceptual) ||
        patch.conceptual < 0
      ) {
        throw new Error('Conceptual error count must be a non-negative integer.');
      }
    }

    if (patch.status !== undefined && !VALID_TEST_STATUSES.has(patch.status)) {
      throw new Error(`Invalid test status: "${String(patch.status)}".`);
    }

    if (patch.state !== undefined && !VALID_TEST_STATES.has(patch.state)) {
      throw new Error(`Invalid test state: "${String(patch.state)}".`);
    }

    if (patch.priority !== undefined && !VALID_TEST_PRIORITIES.has(patch.priority)) {
      throw new Error(`Invalid test priority: "${String(patch.priority)}".`);
    }

    if (patch.date !== undefined && typeof patch.date !== 'string') {
      throw new Error('Test series date must be a string.');
    }

    if (patch.action !== undefined && typeof patch.action !== 'string') {
      throw new Error('Test series action must be a string.');
    }

    if (patch.title !== undefined && (typeof patch.title !== 'string' || patch.title.trim().length === 0)) {
      throw new Error('Test series title must be a non-empty string.');
    }

    if (patch.availability !== undefined && typeof patch.availability !== 'string') {
      throw new Error('Test series availability must be a string.');
    }

    const nextAction =
      patch.action !== undefined
        ? patch.action.trim() === ''
          ? ''
          : patch.action
        : existing.action;

    if (patch.action !== undefined && nextAction === '') {
      const blunderId = `test-${id}`;
      this.state.resolvedBlunderIds = this.state.resolvedBlunderIds.filter(
        (rid) => rid !== blunderId,
      );
    }

    const updated: TestSeriesEntry = {
      ...existing,
      ...patch,
      action: nextAction,
      id: existing.id,
      series: existing.series,
      category: existing.category,
      mins: existing.mins,
      maxMarks: existing.maxMarks,
    };

    this.state.testSeries[idx] = updated;
    this.saveToStorage();
    return this.getTestSeries();
  }

  // Blunder Book
  public getBlunders(): BlunderEntry[] {
    return getDerivedBlunderEntries(
      this.state.sprintTopics,
      this.state.testSeries,
      this.state.mocks,
      this.state.customBlunders,
      this.state.resolvedBlunderIds,
    );
  }

  public addBlunder(input: {
    subject: string;
    errorType: BlunderErrorType;
    title: string;
    note: string;
  }): BlunderEntry {
    if (typeof input.subject !== 'string') {
      throw new Error('Please select a subject for the blunder entry.');
    }
    if (typeof input.title !== 'string' || typeof input.note !== 'string') {
      throw new Error('Please enter both a concept reference and the mistake description.');
    }
    if (!VALID_BLUNDER_ERROR_TYPES.has(input.errorType)) {
      throw new Error(`Invalid blunder error type: "${String(input.errorType)}".`);
    }

    const subject = input.subject.trim();
    const title = input.title.trim();
    const note = input.note.trim();

    if (!subject) {
      throw new Error('Please select a subject for the blunder entry.');
    }
    if (!title || !note) {
      throw new Error('Please enter both a concept reference and the mistake description.');
    }

    const baseId = `custom-${Date.now()}`;
    let id = baseId;
    let counter = 1;
    const existingIds = new Set(this.state.customBlunders.map((b) => b.id));
    while (existingIds.has(id)) {
      id = `${baseId}-${counter++}`;
    }

    const entry: BlunderEntry = {
      id,
      source: 'custom',
      sourceId: id,
      subject,
      errorType: input.errorType,
      title,
      note,
      resolved: false,
      canDelete: true,
      createdAt: new Date().toISOString(),
    };

    this.state.customBlunders.unshift(entry);
    this.saveToStorage();
    return { ...entry };
  }

  public toggleBlunderResolved(id: string): void {
    const customEntry = this.state.customBlunders.find((b) => b.id === id);
    const isResolved =
      this.state.resolvedBlunderIds.includes(id) || Boolean(customEntry?.resolved);

    if (isResolved) {
      this.state.resolvedBlunderIds = this.state.resolvedBlunderIds.filter((rid) => rid !== id);
      if (customEntry) {
        customEntry.resolved = false;
      }
    } else {
      if (!this.state.resolvedBlunderIds.includes(id)) {
        this.state.resolvedBlunderIds.push(id);
      }
      if (customEntry) {
        customEntry.resolved = true;
      }
    }

    this.saveToStorage();
  }

  public deleteBlunder(id: string): void {
    const isCustom = this.state.customBlunders.some((b) => b.id === id);
    if (!isCustom) {
      return;
    }

    this.state.customBlunders = this.state.customBlunders.filter((b) => b.id !== id);
    this.state.resolvedBlunderIds = this.state.resolvedBlunderIds.filter((rid) => rid !== id);
    this.saveToStorage();
  }

  // Import / Export
  public exportUserData(): PolarisExportData {
    return {
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      profile: this.getProfile(),
      targets: { ...this.state.targets },
      topicProgress: { ...this.state.topicProgress },
      mocks: [...this.state.mocks],
      runs: [...this.state.runs],
      attempts: [...this.state.attempts],
      events: [...this.state.events],
      lastExportedAt: this.state.lastExportedAt,
      missedQuestionIds: [...(this.state.missedQuestionIds || [])],
      sprintTopics: this.getSprintTopics(),
      testSeries: this.getTestSeries(),
      customBlunders: this.state.customBlunders.map((b) => ({ ...b })),
      resolvedBlunderIds: [...this.state.resolvedBlunderIds],
    };
  }

  public importUserData(jsonString: string): { success: boolean; message: string; summary?: Record<string, number> } {
    try {
      // 5 MB max backup size limit per Security spec
      if (typeof jsonString === 'string' && jsonString.length > 5 * 1024 * 1024) {
        return {
          success: false,
          message: 'Import rejected: Backup file exceeds the maximum 5MB size limit.',
        };
      }

      const raw = JSON.parse(jsonString);
      const validation = PolarisExportDataSchema.safeParse(raw);

      if (!validation.success) {
        const issues = validation.error.issues
          .map((i) => `${i.path.join('.')}: ${i.message}`)
          .slice(0, 3)
          .join('; ');
        return {
          success: false,
          message: `Import validation failed: ${issues}`,
        };
      }

      const data = validation.data;

      // Safe replace of main data
      this.state.profile = data.profile;
      this.state.targets = data.targets ?? {};
      this.state.topicProgress = data.topicProgress ?? {};
      this.state.mocks = Array.isArray(data.mocks) ? data.mocks : [];
      this.state.runs = Array.isArray(data.runs) ? data.runs : [];
      this.state.attempts = Array.isArray(data.attempts) ? data.attempts : [];
      this.state.lastExportedAt = data.lastExportedAt;
      this.state.missedQuestionIds = Array.isArray(data.missedQuestionIds) ? data.missedQuestionIds : [];
      this.state.sprintTopics = normalizeSprintTopics(data.sprintTopics);
      this.state.testSeries = normalizeTestSeries(data.testSeries);
      this.state.customBlunders = normalizeCustomBlunders(data.customBlunders);
      this.state.resolvedBlunderIds = normalizeResolvedBlunderIds(data.resolvedBlunderIds);

      // Append-only merge of events: never delete existing events, add incoming unseen
      const existingIds = new Set(this.state.events.map((e) => e.id));
      let newEventCount = 0;
      if (Array.isArray(data.events)) {
        for (const ev of data.events) {
          if (!existingIds.has(ev.id)) {
            this.state.events.push(ev as SkillEvent);
            existingIds.add(ev.id);
            newEventCount++;
          }
        }
      }

      this.saveToStorage();

      return {
        success: true,
        message: 'Personal data imported and verified successfully.',
        summary: {
          topicsUpdated: Object.keys(data.topicProgress).length,
          mocksLoaded: this.state.mocks.length,
          runsLoaded: this.state.runs.length,
          attemptsLoaded: this.state.attempts.length,
          newEventsMerged: newEventCount,
        },
      };
    } catch (err: any) {
      return {
        success: false,
        message: `Import failed: ${err.message}`,
      };
    }
  }

  public deleteAccountData(): void {
    this.state = getDefaultState();
    if (typeof window !== 'undefined') {
      localStorage.removeItem(STORAGE_KEY);
      clearUserLocalCaches();
    }
    this.notifyChange();
  }
}

export const storageAdapter = new StorageAdapter();
