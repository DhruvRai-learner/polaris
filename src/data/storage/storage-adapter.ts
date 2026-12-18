import type {
  Attempt,
  BlunderEntry,
  BlunderErrorType,
  BookingResolutionAction,
  ExamTarget,
  ExamTrackId,
  FlagSourceKind,
  FormulaStatus,
  HabitExamScope,
  HabitKind,
  HabitScheduleMode,
  HabitTargetAction,
  LoggedStudySession,
  MilestoneKind,
  MistakeRootCause,
  MockLogEntry,
  NoteTier,
  OutsidePracticeKind,
  PolarisExportData,
  PolarisV2BackupData,
  QuestionFlag,
  Run,
  SharedStudyState,
  SkillEvent,
  SprintStatus,
  SprintTier,
  SprintTopic,
  StarterHabitId,
  StudyMilestone,
  StudySessionBooking,
  TestSeriesEntry,
  TestSeriesStatus,
  TopicProgress,
  TrackPracticeRecord,
  TrackStudyEvent,
  TrackWorkspaceState,
  UserProfile,
  WeekdayIndex,
} from '@/domain/types';
import {
  EXAM_TRACK_IDS,
  deriveTrackWorkspaceState,
  getGateTopicsForSharedTopic,
  getSharedTopicForGateTopic,
  isValidExamTrackId,
  sharedStateToTopicStatus,
  toLegacyExamId,
  toTrackId,
  topicStatusToSharedState,
} from '@/domain/exam-tracks';
import {
  convertV1ToTrackEvents,
  mergeTrackEventsById,
} from '@/domain/backup';
import {
  createInitialTestSeries,
  getDerivedBlunderEntries,
} from '@/domain/gate-tracker-data';
import { isValidNoteTier } from '@/domain/smart-notes';
import { isValidLayoutMode, isValidUserTheme } from '@/domain/themes';
import { getLocalTodayDate, isValidCalendarDate } from '@/domain/days-remaining';
import { gatePaper } from '@/domain/exam-dates';
import {
  AUTOMATIC_HABIT_DEFAULTS,
  getEffectiveTargetOnDate,
  getStarterTemplate,
} from '@/domain/habits';
import { getExamTracksCatalog } from '../content/exam-tracks-catalog';
import {
  PolarisExportDataSchema,
  PolarisV2BackupSchema,
  parseTrackEventsResilient,
} from '../content/schemas';
import {
  clearUserLocalCaches,
  getStoredDeviceLayout,
  getStoredDeviceTheme,
  setStoredDeviceLayout,
  setStoredDeviceTheme,
} from '../firestore/local-cache';

import { createBlankSprint } from '@/domain/sprint-template';
import { demoEvents } from '../demo-workspace';

const STORAGE_KEY = 'polaris_user_data_v1';
// The previous release rewrites the profile and drops event kinds it cannot parse.
// Keep a small side copy of the fields it cannot round-trip.
const UPGRADE_KEY = 'polaris.adaptive.v1';

export type SyncState = 'Saved' | 'Saving' | 'Could not save locally';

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
  selectedTrackIds: ExamTrackId[];
  trackEvents: TrackStudyEvent[];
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
  const seeds = createBlankSprint();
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
    const noteTier = isValidNoteTier(record['noteTier']) ? record['noteTier'] : undefined;
    const fixHeuristic =
      typeof record['fixHeuristic'] === 'string' && record['fixHeuristic'].trim()
        ? record['fixHeuristic'].trim()
        : undefined;
    const rederivationPrompt =
      typeof record['rederivationPrompt'] === 'string' && record['rederivationPrompt'].trim()
        ? record['rederivationPrompt'].trim()
        : undefined;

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
      ...(noteTier ? { noteTier } : {}),
      ...(fixHeuristic ? { fixHeuristic } : {}),
      ...(rederivationPrompt ? { rederivationPrompt } : {}),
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

// Only the old built-in window marker is safe to refresh. A student may have
// deliberately picked the same day, or added a paper day to the official window.
function refreshExamTargets(targets: StorageState['targets']): StorageState['targets'] {
  const old = targets['gate-ece'];
  if (old?.source !== 'official' || old.date !== '2027-02-06' ||
      old.label !== 'Exam window opens' || old.paperDay) return targets;
  return { ...targets, 'gate-ece': { ...old, ...gatePaper } };
}

function getDefaultState(): StorageState {
  return {
    profile: {
      displayName: 'Aspirant',
      createdAt: new Date().toISOString(),
      theme: getStoredDeviceTheme() ?? 'system',
      layoutMode: getStoredDeviceLayout() ?? 'hairline',
      activeExamIds: ['gate-ece'],
      onboarding: 'new',
      schemaVersion: 1,
    },
    targets: {
      'gate-ece': {
        examId: 'gate-ece',
        ...gatePaper,
        updatedAt: new Date().toISOString(),
      },
    },
    topicProgress: {},
    mocks: [],
    runs: [],
    attempts: [],
    events: [],
    lastExportedAt: undefined,
    missedQuestionIds: [],
    mistakeRootCauses: {},
    sprintTopics: createBlankSprint(),
    testSeries: createInitialTestSeries(),
    customBlunders: [],
    resolvedBlunderIds: [],
    selectedTrackIds: ['gate-ec'],
    trackEvents: [],
  };
}

let trackEventCounter = 0;
let lastTrackEventAtMs = 0;

function makeTrackEvent(
  change: TrackStudyEvent['change'],
  prefix = 'ev',
  existingEvents?: readonly TrackStudyEvent[],
): TrackStudyEvent {
  trackEventCounter += 1;
  const nowMs = Date.now();
  let recentMaxMs = 0;
  if (existingEvents) {
    for (const ev of existingEvents) {
      const parsed = Date.parse(ev.at);
      if (!Number.isNaN(parsed) && parsed >= nowMs && parsed - nowMs < 60_000 && parsed > recentMaxMs) {
        recentMaxMs = parsed;
      }
    }
  }
  const baseFloor = Math.max(nowMs, recentMaxMs > 0 ? recentMaxMs + 1 : 0);
  if (nowMs + 60_000 < lastTrackEventAtMs) {
    lastTrackEventAtMs = baseFloor;
  } else {
    lastTrackEventAtMs = baseFloor > lastTrackEventAtMs ? baseFloor : lastTrackEventAtMs + 1;
  }
  return {
    id: `trk-${prefix}-${nowMs}-${trackEventCounter}`,
    at: new Date(lastTrackEventAtMs).toISOString(),
    change,
  };
}

function normalizeSelectedTrackIds(
  rawTracks: unknown,
  fallbackActiveExamIds: readonly string[],
): ExamTrackId[] {
  const seen = new Set<ExamTrackId>();
  if (Array.isArray(rawTracks)) {
    for (const item of rawTracks) {
      if (isValidExamTrackId(item)) {
        seen.add(item);
      }
    }
  }
  if (seen.size === 0) {
    for (const examId of fallbackActiveExamIds) {
      const mapped = toTrackId(examId);
      if (mapped) {
        seen.add(mapped);
      }
    }
  }
  if (seen.size === 0) {
    seen.add('gate-ec');
  }
  return EXAM_TRACK_IDS.filter((id) => seen.has(id));
}

function normalizeTrackEvents(raw: unknown): TrackStudyEvent[] {
  return parseTrackEventsResilient(raw) as TrackStudyEvent[];
}

export class StorageAdapter {
  private state: StorageState;
  private realState?: StorageState;
  private unreadable = false;
  public isDemo() { return !!this.realState; }
  public get readOnly() { return this.unreadable; }

  public showDemo(visible: boolean) {
    if (visible === this.isDemo()) return;
    if (visible) {
      this.realState = this.state;
      this.state = getDefaultState();
      this.state.profile.onboarding = 'complete';
      this.state.selectedTrackIds = ['gate-ec','rrb-je'];
      this.state.trackEvents = demoEvents(getLocalTodayDate());
    } else if (this.realState) {
      this.state = this.realState;
      this.realState = undefined;
    }
    this.notifyChange();
  }

  private syncState: SyncState = 'Saved';
  private syncListeners = new Set<(status: SyncState) => void>();
  private changeListeners = new Set<() => void>();

  constructor() {
    this.state = this.loadFromStorage();
    if (!this.unreadable && this.state.trackEvents.some(e => e.change.kind === 'mastery')) {
      this.projectMastery();
    }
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
        if (!rawProfile.onboarding) {
          const journal = JSON.parse(localStorage.getItem(UPGRADE_KEY) ?? 'null');
          if (journal && rawProfile.createdAt && journal.createdAt === rawProfile.createdAt) {
            rawProfile.onboarding = journal.onboarding;
            rawProfile.reviewed = journal.reviewed;
            parsed.trackEvents = mergeTrackEventsById(
              normalizeTrackEvents(journal.events), normalizeTrackEvents(parsed.trackEvents),
            );
          }
        }
        if (!rawProfile.onboarding && !localStorage.getItem('polaris.pre-redesign.v1')) {
          localStorage.setItem('polaris.pre-redesign.v1', raw);
        }
        const rawTheme = rawProfile['theme'];
        const theme = isValidUserTheme(rawTheme)
          ? rawTheme
          : (getStoredDeviceTheme() ?? defaults.profile.theme);
        const rawLayout = rawProfile['layoutMode'];
        const layoutMode = isValidLayoutMode(rawLayout)
          ? rawLayout
          : (getStoredDeviceLayout() ?? defaults.profile.layoutMode);

        const profile: UserProfile = {
          onboarding: rawProfile.onboarding === 'complete' || rawProfile.onboarding === 'new'
            ? rawProfile.onboarding : 'review',
          reviewed: Array.isArray(rawProfile.reviewed) ? rawProfile.reviewed.filter((s): s is string => typeof s === 'string') : [],
          displayName:
            typeof rawProfile['displayName'] === 'string' && rawProfile['displayName'].trim()
              ? rawProfile['displayName']
              : defaults.profile.displayName,
          createdAt:
            typeof rawProfile['createdAt'] === 'string'
              ? rawProfile['createdAt']
              : defaults.profile.createdAt,
          theme,
          ...(layoutMode ? { layoutMode } : {}),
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
            ? refreshExamTargets(parsed['targets'] as Record<string, ExamTarget>)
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
          selectedTrackIds: normalizeSelectedTrackIds(
            parsed['selectedTrackIds'],
            profile.activeExamIds,
          ),
          trackEvents: normalizeTrackEvents(parsed['trackEvents']),
        };
      }
      this.unreadable = true;
      return getDefaultState();
    } catch {
      this.unreadable = true;
      return getDefaultState();
    }
  }

  private batching = false;

  public commitPractice(id: string, submit: () => void) {
    if (this.state.attempts.some(a => a.id === id)) return;
    const before = structuredClone(this.state);
    try {
      this.batching = true;
      submit();
      this.batching = false;
      if (!this.saveToStorage()) throw new Error('Could not save the attempt');
    } catch (error) {
      this.state = before;
      this.batching = false;
      this.notifyChange();
      throw error;
    }
  }

  private saveToStorage(): boolean {
    if (this.batching) return true;
    if (this.isDemo()) { this.notifyChange(); return true; }
    if (this.unreadable) { this.setSyncState('Could not save locally'); return false; }
    let saved = false;
    this.setSyncState('Saving');
    try {
      if (typeof window !== 'undefined') {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
        saved = true;
        const {createdAt, onboarding, reviewed} = this.state.profile;
        const events = this.state.trackEvents.filter(({change}) =>
          change.kind === 'primary' || change.kind === 'mastery' ||
          change.kind === 'revision' || change.kind === 'revisionUndo' ||
          (change.kind === 'practice' && change.source !== undefined));
        if (events.length || onboarding !== 'new') {
          localStorage.setItem(UPGRADE_KEY, JSON.stringify({createdAt, onboarding, reviewed, events}));
        }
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
          setStoredDeviceTheme(this.state.profile.theme);
        }
        if (localStorage.getItem('polaris.layout.v1') === null && this.state.profile.layoutMode) {
          setStoredDeviceLayout(this.state.profile.layoutMode);
        }
      }
      this.setSyncState('Saved');
    } catch {
      this.setSyncState('Could not save locally');
    }
    this.notifyChange();
    return saved;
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
    if (updates.theme !== undefined && isValidUserTheme(updates.theme)) {
      setStoredDeviceTheme(updates.theme);
    }
    if (updates.layoutMode !== undefined && isValidLayoutMode(updates.layoutMode)) {
      setStoredDeviceLayout(updates.layoutMode);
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
    if (updates.status !== undefined) {
      const catalog = getExamTracksCatalog();
      const sharedId = getSharedTopicForGateTopic(catalog, topicId);
      if (sharedId) {
        this.state.trackEvents.push(makeTrackEvent({kind:'mastery',topic:sharedId,exam:'gate-ec',
          value:updates.status==='mastered'?'manual':'auto'},'mastery',this.state.trackEvents));
        this.state.trackEvents.push(
          makeTrackEvent(
            {
              kind: 'study',
              topic: sharedId,
              state: topicStatusToSharedState(updates.status),
            },
            'study',
          ),
        );
      }
    }
    this.saveToStorage();
    return updated;
  }

  // Multi-Exam 7-Track & Shared ECE Checklist
  public getSelectedTrackIds(): ExamTrackId[] {
    return [...this.state.selectedTrackIds];
  }

  public getTrackEvents(): TrackStudyEvent[] {
    return [...this.state.trackEvents];
  }

  private getEffectiveTrackEventsForProjection(): TrackStudyEvent[] {
    const catalog = getExamTracksCatalog();
    const explicitStudyTopics = new Set<string>();
    for (const ev of this.state.trackEvents) {
      if (ev.change.kind === 'study') {
        explicitStudyTopics.add(ev.change.topic);
      }
    }
    const baselineEvents: TrackStudyEvent[] = [];
    for (const [gateId, prog] of Object.entries(this.state.topicProgress)) {
      if (!prog || prog.status === 'not-started') continue;
      const sharedId = getSharedTopicForGateTopic(catalog, gateId);
      if (sharedId && !explicitStudyTopics.has(sharedId)) {
        baselineEvents.push({
          id: `seed-${gateId}`,
          at: prog.updatedAt || '1970-01-01T00:00:00.000Z',
          change: {
            kind: 'study',
            topic: sharedId,
            state: topicStatusToSharedState(prog.status),
          },
        });
      }
    }
    return [...baselineEvents, ...this.state.trackEvents];
  }

  public getTrackWorkspaceState(): TrackWorkspaceState {
    const catalog = getExamTracksCatalog();
    return deriveTrackWorkspaceState(
      catalog,
      this.getEffectiveTrackEventsForProjection(),
      this.state.selectedTrackIds,
    );
  }

  public pinExam(exam: ExamTrackId | null): void {
    if (exam && !this.getTrackWorkspaceState().selectedTracks.includes(exam)) return;
    this.state.trackEvents.push(makeTrackEvent({ kind: 'primary', exam }, 'pin', this.state.trackEvents));
    this.saveToStorage();
  }

  public decideMastery(exam: ExamTrackId, topic: string,
    value: Extract<TrackStudyEvent['change'],{kind:'mastery'}>['value']) {
    const event = makeTrackEvent({ kind: 'mastery', exam, topic, value }, 'mastery', this.state.trackEvents);
    this.state.trackEvents.push(event);
    this.projectMastery();
    this.saveToStorage();
  }

  private projectMastery() {
    const workspace = this.getTrackWorkspaceState();
    for (const [key, decision] of workspace.mastery ?? []) {
      if (!key.startsWith('gate-ec/')) continue;
      const topic = key.slice('gate-ec/'.length);
      const status = decision === 'manual' || decision === 'accepted' ? 'mastered'
        : sharedStateToTopicStatus(workspace.studyStates.get(topic) ?? 'Not started');
      for (const id of getGateTopicsForSharedTopic(getExamTracksCatalog(), topic)) {
        if (this.state.topicProgress[id]?.status !== status)
          this.upsertGateTopicProgressStatus(id, status, new Date().toISOString());
      }
    }
  }

  public setTrackSelected(exam: ExamTrackId, active: boolean): void {
    const nextSet = new Set<ExamTrackId>(this.state.selectedTrackIds);
    if (active) {
      nextSet.add(exam);
    } else {
      nextSet.delete(exam);
    }
    this.state.selectedTrackIds = EXAM_TRACK_IDS.filter((id) => nextSet.has(id));
    this.state.trackEvents.push(makeTrackEvent({ kind: 'select', exam, active }, 'select'));

    const legacyIds = new Set(this.state.profile.activeExamIds);
    const mappedLegacy = toLegacyExamId(exam);
    if (active) {
      legacyIds.add(mappedLegacy);
    } else {
      legacyIds.delete(mappedLegacy);
    }
    this.state.profile.activeExamIds = Array.from(legacyIds);
    this.saveToStorage();
  }

  private upsertGateTopicProgressStatus(
    gateId: string,
    gateStatus: TopicProgress['status'],
    updatedAt: string,
  ): void {
    const existing = this.state.topicProgress[gateId];
    if (existing) {
      this.state.topicProgress[gateId] = {
        ...existing,
        status: gateStatus,
        updatedAt,
      };
      return;
    }
    this.state.topicProgress[gateId] = {
      topicId: gateId,
      lecturesDone: 0,
      revisions: { r1: false, r2: false, r3: false },
      formulaStatus: 'Pending',
      confidence: 1,
      status: gateStatus,
      notes: '',
      externalPyqAttempted: 0,
      externalPyqCorrect: 0,
      updatedAt,
    };
  }

  private syncProjectedStudyStatesToGateProgress(
    studyStates: ReadonlyMap<string, SharedStudyState>,
  ): number {
    const catalog = getExamTracksCatalog();
    const nowIso = new Date().toISOString();
    let synced = 0;
    for (const [sharedId, sharedState] of studyStates.entries()) {
      const mappedGateIds = getGateTopicsForSharedTopic(catalog, sharedId);
      const mappedStatus = sharedStateToTopicStatus(sharedState);
      for (const gateId of mappedGateIds) {
        const prev = this.state.topicProgress[gateId];
        if (prev?.status === 'mastered') continue;
        if (!prev && mappedStatus === 'not-started') {
          continue;
        }
        if (!prev || prev.status !== mappedStatus) {
          this.upsertGateTopicProgressStatus(gateId, mappedStatus, nowIso);
        }
        synced += 1;
      }
    }
    return synced;
  }

  public setSharedTopicState(topicId: string, state: SharedStudyState): TrackStudyEvent {
    const event = makeTrackEvent({ kind: 'study', topic: topicId, state }, 'study');
    this.state.trackEvents.push(event);

    const catalog = getExamTracksCatalog();
    const mappedGateIds = getGateTopicsForSharedTopic(catalog, topicId);
    const gateStatus = sharedStateToTopicStatus(state);
    for (const gateId of mappedGateIds) {
      if (this.state.topicProgress[gateId]?.status !== 'mastered')
        this.upsertGateTopicProgressStatus(gateId, gateStatus, event.at);
    }

    this.saveToStorage();
    return event;
  }

  public incrementSharedTopicRevision(topicId: string): TrackStudyEvent {
    const event = makeTrackEvent(
      { kind: 'revision', topic: topicId, date: getLocalTodayDate() },
      'rev',
    );
    this.state.trackEvents.push(event);
    this.saveToStorage();
    return event;
  }

  public undoLatestSharedTopicRevision(topicId: string): TrackStudyEvent | null {
    const workspace = this.getTrackWorkspaceState();
    const stack = workspace.revisionStacks.get(topicId);
    const latest = stack?.at(-1);
    if (!latest) {
      return null;
    }
    const event = makeTrackEvent(
      { kind: 'revisionUndo', topic: topicId, targetEventId: latest.id },
      'revundo',
    );
    this.state.trackEvents.push(event);
    this.saveToStorage();
    return event;
  }

  public customizeSharedTopic(
    input:
      | { action: 'add'; exam: ExamTrackId; name: string }
      | { action: 'rename'; topicId: string; name: string }
      | { action: 'split'; topicId: string; firstName: string; secondName: string }
      | { action: 'toggleHide'; topicId: string },
  ): TrackStudyEvent[] {
    const workspace = this.getTrackWorkspaceState();
    const created: TrackStudyEvent[] = [];
    const makeCustomId = () => {
      trackEventCounter += 1;
      const suffix =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID().slice(0, 8)
          : `${Date.now().toString(36)}-${trackEventCounter}`;
      return `custom-${suffix}`;
    };

    if (input.action === 'add') {
      const trimmed = input.name.trim();
      if (!trimmed) {
        throw new Error('Topic name must not be empty.');
      }
      created.push(
        makeTrackEvent(
          {
            kind: 'topic',
            topic: makeCustomId(),
            name: trimmed,
            exam: input.exam,
          },
          'topic',
        ),
      );
    } else if (input.action === 'rename') {
      const trimmed = input.name.trim();
      if (!trimmed) {
        throw new Error('Topic name must not be empty.');
      }
      const existingMeta = workspace.customTopics.get(input.topicId);
      created.push(
        makeTrackEvent(
          {
            kind: 'topic',
            topic: input.topicId,
            name: trimmed,
            ...(existingMeta?.parent ? { parent: existingMeta.parent } : {}),
            ...(existingMeta?.exam ? { exam: existingMeta.exam } : {}),
          },
          'rename',
        ),
      );
    } else if (input.action === 'split') {
      const first = input.firstName.trim();
      const second = input.secondName.trim();
      if (!first || !second) {
        throw new Error('Both split topic names must be non-empty.');
      }
      const parentItem = workspace.topics.get(input.topicId);
      const existingMeta = workspace.customTopics.get(input.topicId);
      const parentRef = existingMeta?.parent ?? input.topicId;
      const parentExam = existingMeta?.exam;
      created.push(
        makeTrackEvent(
          {
            kind: 'topic',
            topic: makeCustomId(),
            name: first,
            parent: parentRef,
            ...(parentExam ? { exam: parentExam } : {}),
          },
          'split1',
        ),
        makeTrackEvent(
          {
            kind: 'topic',
            topic: makeCustomId(),
            name: second,
            parent: parentRef,
            ...(parentExam ? { exam: parentExam } : {}),
          },
          'split2',
        ),
      );
      if (parentItem && !workspace.hiddenTopicIds.has(input.topicId)) {
        created.push(
          makeTrackEvent({ kind: 'hide', topic: input.topicId, hidden: true }, 'hide'),
        );
      }
    } else if (input.action === 'toggleHide') {
      const currentlyHidden = workspace.hiddenTopicIds.has(input.topicId);
      created.push(
        makeTrackEvent(
          { kind: 'hide', topic: input.topicId, hidden: !currentlyHidden },
          'hide',
        ),
      );
    }

    if (created.length > 0) {
      this.state.trackEvents.push(...created);
      this.saveToStorage();
    }
    return created;
  }

  public addOutsidePracticeLog(input: {
    exam: ExamTrackId | null;
    stage: string;
    label: string;
    date: string;
    type: OutsidePracticeKind;
    count: number;
    correct?: number;
    score?: number;
    max?: number;
    topic?: string;
    source?: 'outside' | 'builtin';
    scored?: number;
    byTopic?: TrackPracticeRecord['byTopic'];
    submissionId?: string;
    isRetry?: boolean;
    retryOfFlagId?: string;
  }): TrackPracticeRecord {
    const trimmedLabel = input.label.trim();
    if (!trimmedLabel) {
      throw new Error('Enter the source or session name.');
    }
    if (!Number.isInteger(input.count) || input.count < 0) {
      throw new Error('Question count must be a non-negative whole number.');
    }
    if (
      input.correct !== undefined &&
      (!Number.isInteger(input.correct) || input.correct < 0 || input.correct > input.count)
    ) {
      throw new Error('Correct count cannot exceed attempted count.');
    }
    if (input.scored !== undefined && (!Number.isInteger(input.scored) ||
        input.scored < 0 || input.scored > input.count || (input.correct ?? 0) > input.scored ||
        (input.scored > 0 && input.correct === undefined))) {
      throw new Error('Check the scored and correct counts.');
    }
    if (input.max !== undefined && (!Number.isFinite(input.max) || input.max <= 0)) {
      throw new Error('Maximum score must be greater than zero.');
    }
    if (input.exam && !this.state.selectedTrackIds.includes(input.exam)) {
      this.setTrackSelected(input.exam, true);
    }

    const change: TrackStudyEvent['change'] = {
      kind: 'practice',
      exam: input.exam,
      stage: input.stage.trim(),
      label: trimmedLabel,
      date: input.date.trim(),
      type: input.type,
      count: input.count,
      ...(input.correct !== undefined ? { correct: input.correct } : {}),
      ...(input.score !== undefined ? { score: input.score } : {}),
      ...(input.max !== undefined ? { max: input.max } : {}),
      ...(input.topic?.trim() ? { topic: input.topic.trim() } : {}),
      source: input.source ?? 'outside',
      ...(input.scored !== undefined ? {scored:input.scored} : {}),
      ...(input.byTopic ? {byTopic:input.byTopic} : {}),
      ...(input.isRetry ? { isRetry: true } : {}),
      ...(input.retryOfFlagId?.trim() ? { retryOfFlagId: input.retryOfFlagId.trim() } : {}),
    };
    const event = makeTrackEvent(change, 'prac');
    if (input.submissionId) {
      event.id = 'practice-' + input.submissionId;
      const found = this.getTrackWorkspaceState().practice.find(p => p.id === event.id);
      if (found) return found;
    }
    this.state.trackEvents.push(event);
    this.saveToStorage();
    return {
      id: event.id,
      at: event.at,
      exam: input.exam,
      stage: change.stage,
      label: change.label,
      date: change.date,
      type: change.type,
      count: change.count,
      correct: change.correct,
      score: change.score,
      max: change.max,
      topic: change.topic,
      isRetry: change.isRetry,
      retryOfFlagId: change.retryOfFlagId,
    };
  }

  public assignPracticeExam(recordId: string, exam: ExamTrackId): TrackStudyEvent {
    if (!this.state.selectedTrackIds.includes(exam)) {
      this.setTrackSelected(exam, true);
    }
    const event = makeTrackEvent({ kind: 'assign', record: recordId, exam }, 'assign');
    this.state.trackEvents.push(event);
    this.saveToStorage();
    return event;
  }

  public addQuestionFlag(input: {
    sourceKind: FlagSourceKind;
    sourceId: string;
    sourceLabel?: string;
    exam: ExamTrackId | null;
    topic?: string;
    questionRef: string;
    note?: string;
  }): QuestionFlag {
    const trimmedRef = input.questionRef.trim();
    if (!trimmedRef) {
      throw new Error('Enter a question reference, e.g. Q7 or p.42 Q3.');
    }
    const trimmedSourceId = input.sourceId.trim();
    if (!trimmedSourceId) {
      throw new Error('Missing source session for flagged question.');
    }

    const workspace = this.getTrackWorkspaceState();
    const linkedPractice =
      input.sourceKind === 'outside-practice'
        ? workspace.practice.find((rec) => rec.id === trimmedSourceId)
        : undefined;
    const linkedMock =
      input.sourceKind === 'mock-log'
        ? this.state.mocks.find((mock) => mock.id === trimmedSourceId)
        : undefined;

    const resolvedSourceLabel =
      input.sourceLabel?.trim() || linkedPractice?.label || linkedMock?.label;
    const resolvedExam = input.exam ?? linkedPractice?.exam ?? linkedMock?.exam ?? null;
    const resolvedTopic = input.topic?.trim() || linkedPractice?.topic;
    const trimmedNote = input.note?.trim();

    const change: TrackStudyEvent['change'] = {
      kind: 'flag',
      sourceKind: input.sourceKind,
      sourceId: trimmedSourceId,
      ...(resolvedSourceLabel ? { sourceLabel: resolvedSourceLabel } : {}),
      exam: resolvedExam,
      ...(resolvedTopic ? { topic: resolvedTopic } : {}),
      questionRef: trimmedRef,
      ...(trimmedNote ? { note: trimmedNote } : {}),
    };

    const event = makeTrackEvent(change, 'flag');
    this.state.trackEvents.push(event);
    this.saveToStorage();

    return {
      id: event.id,
      at: event.at,
      sourceKind: input.sourceKind,
      sourceId: trimmedSourceId,
      sourceLabel: resolvedSourceLabel,
      exam: resolvedExam,
      topic: resolvedTopic,
      questionRef: trimmedRef,
      note: trimmedNote,
      reviewed: false,
      retryRecordIds: [],
    };
  }

  public setFlagReviewed(flagId: string, reviewed: boolean): TrackStudyEvent {
    const event = makeTrackEvent(
      {
        kind: 'flagReview',
        flagId,
        reviewed,
      },
      'frev',
    );
    this.state.trackEvents.push(event);
    this.saveToStorage();
    return event;
  }

  public logFlagRetry(input: {
    flagId: string;
    date: string;
    count: number;
    correct?: number;
    label?: string;
    stage?: string;
    exam?: ExamTrackId | null;
  }): TrackPracticeRecord {
    const workspace = this.getTrackWorkspaceState();
    const flag = workspace.flags.get(input.flagId);
    if (!flag) {
      throw new Error('Flagged question record not found.');
    }
    if (!Number.isInteger(input.count) || input.count <= 0) {
      throw new Error('Retry attempt count must be at least 1.');
    }

    const linkedPractice =
      flag.sourceKind === 'outside-practice'
        ? workspace.practice.find((rec) => rec.id === flag.sourceId)
        : undefined;
    const resolvedExam = input.exam !== undefined ? input.exam : flag.exam;
    const resolvedStage = input.stage?.trim() || linkedPractice?.stage || '';
    const defaultLabel = flag.sourceLabel
      ? `Retry: ${flag.questionRef} (${flag.sourceLabel})`
      : `Retry: ${flag.questionRef}`;
    const resolvedLabel = input.label?.trim() || defaultLabel;

    return this.addOutsidePracticeLog({
      exam: resolvedExam,
      stage: resolvedStage,
      label: resolvedLabel,
      date: input.date,
      type: 'Questions',
      count: input.count,
      correct: input.correct,
      topic: flag.topic,
      isRetry: true,
      retryOfFlagId: flag.id,
    });
  }

  public saveMilestone(input: {
    exam: ExamTrackId;
    kind: MilestoneKind;
    label: string;
    date: string;
  }): StudyMilestone {
    const trimmedLabel = input.label.trim();
    const trimmedDate = input.date.trim();
    if (!trimmedLabel) {
      throw new Error('Enter a milestone title.');
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmedDate)) {
      throw new Error('Enter a valid milestone date (YYYY-MM-DD).');
    }
    if (!this.state.selectedTrackIds.includes(input.exam)) {
      this.setTrackSelected(input.exam, true);
    }
    const event = makeTrackEvent(
      {
        kind: 'milestone',
        exam: input.exam,
        milestoneKind: input.kind,
        label: trimmedLabel,
        date: trimmedDate,
      },
      'mile',
    );
    this.state.trackEvents.push(event);
    this.saveToStorage();
    return {
      id: event.id,
      at: event.at,
      exam: input.exam,
      kind: input.kind,
      label: trimmedLabel,
      date: trimmedDate,
    };
  }

  public removeMilestone(milestoneId: string): TrackStudyEvent {
    const event = makeTrackEvent({ kind: 'milestoneRemove', milestoneId }, 'mrem');
    this.state.trackEvents.push(event);
    this.saveToStorage();
    return event;
  }

  public setWeeklyAvailability(
    availability: Readonly<Record<WeekdayIndex, number>>,
    effectiveFrom: string = getLocalTodayDate(),
  ): TrackStudyEvent {
    const cleanEffectiveFrom = effectiveFrom.trim() || getLocalTodayDate();
    if (!isValidCalendarDate(cleanEffectiveFrom)) {
      throw new Error('Enter a valid effective date (YYYY-MM-DD).');
    }
    const encoded: Record<string, number> = {};
    for (const day of [0, 1, 2, 3, 4, 5, 6] as const) {
      const raw = availability[day];
      encoded[String(day)] =
        typeof raw === 'number' && Number.isFinite(raw)
          ? Math.max(0, Math.min(1440, Math.round(raw)))
          : 0;
    }
    const event = makeTrackEvent(
      {
        kind: 'availability',
        availability: encoded,
        effectiveFrom: cleanEffectiveFrom,
      },
      'avail',
    );
    this.state.trackEvents.push(event);
    this.saveToStorage();
    return event;
  }

  public createHabit(input: {
    title: string;
    habitKind: HabitKind;
    cue?: string;
    examScope?: HabitExamScope;
    targetValue?: number;
    targetStepText?: string;
    nextStepSuggestion?: string;
    scheduleMode?: HabitScheduleMode;
    customWeekdays?: readonly WeekdayIndex[];
    startedDate?: string;
    templateId?: StarterHabitId;
  }): TrackStudyEvent {
    const template = getStarterTemplate(input.templateId);
    const trimmedTitle = (input.title || template?.title || '').trim();
    if (!trimmedTitle) {
      throw new Error('Enter a habit name.');
    }

    const startedDate = (input.startedDate?.trim() || getLocalTodayDate());
    if (!isValidCalendarDate(startedDate)) {
      throw new Error('Enter a valid start date (YYYY-MM-DD).');
    }

    const habitKind = input.habitKind;
    const defaults = AUTOMATIC_HABIT_DEFAULTS[habitKind];
    const targetValue =
      habitKind === 'manual'
        ? 1
        : Math.max(1, Math.min(10000, Math.round(input.targetValue ?? template?.defaultTargetValue ?? defaults.targetValue)));

    const cue = (input.cue ?? template?.startSmall ?? '').trim();
    const targetStepText =
      (input.targetStepText?.trim() || cue || (habitKind === 'manual' ? trimmedTitle : `${targetValue} ${defaults.unitLabel}`)).trim();
    const nextStepSuggestion = (input.nextStepSuggestion ?? template?.nextStep ?? '').trim() || undefined;
    const scheduleMode: HabitScheduleMode = input.scheduleMode ?? 'study-plan';

    let customWeekdays: WeekdayIndex[] | undefined;
    if (scheduleMode === 'custom') {
      const rawDays = [...new Set(input.customWeekdays ?? [0, 1, 2, 3, 4, 5, 6])]
        .filter((d): d is WeekdayIndex => Number.isInteger(d) && d >= 0 && d <= 6)
        .sort((a, b) => a - b);
      if (rawDays.length === 0) {
        throw new Error('Select at least one weekday for a custom habit schedule.');
      }
      customWeekdays = rawDays;
    }

    trackEventCounter += 1;
    const habitId = `hab-${Date.now().toString(36)}-${trackEventCounter}`;
    const event = makeTrackEvent(
      {
        kind: 'habitCreate',
        habitId,
        title: trimmedTitle,
        habitKind,
        ...(cue ? { cue } : {}),
        ...(habitKind === 'practice' ? { examScope: input.examScope ?? template?.defaultExamScope ?? 'all' } : {}),
        targetValue,
        targetStepText,
        ...(nextStepSuggestion ? { nextStepSuggestion } : {}),
        scheduleMode,
        ...(customWeekdays ? { customWeekdays } : {}),
        startedDate,
        ...(input.templateId ? { templateId: input.templateId } : {}),
      },
      'hab',
    );
    this.state.trackEvents.push(event);
    this.saveToStorage();
    return event;
  }

  public updateHabitSchedule(
    habitId: string,
    input: {
      mode: HabitScheduleMode;
      weekdays?: readonly WeekdayIndex[];
      effectiveFrom?: string;
    },
  ): TrackStudyEvent {
    const workspace = this.getTrackWorkspaceState();
    if (!workspace.habits.has(habitId)) {
      throw new Error('Habit not found.');
    }
    const effectiveFrom = input.effectiveFrom?.trim() || getLocalTodayDate();
    if (!isValidCalendarDate(effectiveFrom)) {
      throw new Error('Enter a valid schedule effective date (YYYY-MM-DD).');
    }
    let cleanWeekdays: WeekdayIndex[] | undefined;
    if (input.mode === 'custom') {
      cleanWeekdays = [...new Set(input.weekdays ?? [])]
        .filter((d): d is WeekdayIndex => Number.isInteger(d) && d >= 0 && d <= 6)
        .sort((a, b) => a - b);
      if (cleanWeekdays.length === 0) {
        throw new Error('Select at least one weekday for a custom schedule.');
      }
    }
    const event = makeTrackEvent(
      {
        kind: 'habitSchedule',
        habitId,
        mode: input.mode,
        ...(cleanWeekdays ? { weekdays: cleanWeekdays } : {}),
        effectiveFrom,
      },
      'hsch',
      this.state.trackEvents,
    );
    this.state.trackEvents.push(event);
    this.saveToStorage();
    return event;
  }

  public applyHabitTargetDecision(
    habitId: string,
    input: {
      action: Exclude<HabitTargetAction, 'initial'>;
      targetValue?: number;
      targetStepText?: string;
      nextStepSuggestion?: string;
      effectiveFrom: string;
      evaluatedWindowEnd?: string;
    },
  ): TrackStudyEvent {
    const workspace = this.getTrackWorkspaceState();
    const habit = workspace.habits.get(habitId);
    if (!habit) {
      throw new Error('Habit not found.');
    }
    const effectiveFrom = input.effectiveFrom.trim();
    if (!isValidCalendarDate(effectiveFrom)) {
      throw new Error('Enter a valid target effective date (YYYY-MM-DD).');
    }
    const current = getEffectiveTargetOnDate(habit, effectiveFrom);
    const nextValue =
      habit.kind === 'manual'
        ? 1
        : Math.max(1, Math.min(10000, Math.round(input.targetValue ?? current.targetValue)));
    const nextStepText =
      (input.targetStepText?.trim() || current.targetStepText || habit.title).trim();
    const cleanNextSuggestion = input.nextStepSuggestion?.trim();

    const event = makeTrackEvent(
      {
        kind: 'habitTarget',
        habitId,
        action: input.action,
        targetValue: nextValue,
        targetStepText: nextStepText,
        ...(cleanNextSuggestion ? { nextStepSuggestion: cleanNextSuggestion } : {}),
        effectiveFrom,
        ...(input.evaluatedWindowEnd?.trim()
          ? { evaluatedWindowEnd: input.evaluatedWindowEnd.trim() }
          : {}),
      },
      'htgt',
      this.state.trackEvents,
    );
    this.state.trackEvents.push(event);
    this.saveToStorage();
    return event;
  }

  public setHabitCheckin(
    habitId: string,
    date: string,
    checked: boolean,
    note?: string,
  ): TrackStudyEvent {
    const cleanDate = date.trim();
    if (!isValidCalendarDate(cleanDate)) {
      throw new Error('Choose a valid check-in date (YYYY-MM-DD).');
    }
    const todayLocal = getLocalTodayDate();
    if (cleanDate > todayLocal) {
      throw new Error('Future check-ins cannot be logged ahead of today.');
    }
    const workspace = this.getTrackWorkspaceState();
    if (!workspace.habits.has(habitId)) {
      throw new Error('Habit not found.');
    }
    const cleanNote = note?.trim();
    const event = makeTrackEvent(
      {
        kind: 'habitCheckin',
        habitId,
        date: cleanDate,
        checked,
        ...(cleanNote ? { note: cleanNote } : {}),
      },
      'hchk',
      this.state.trackEvents,
    );
    this.state.trackEvents.push(event);
    this.saveToStorage();
    return event;
  }

  public setHabitArchived(
    habitId: string,
    archived: boolean,
    archivedDate: string = getLocalTodayDate(),
  ): TrackStudyEvent {
    const cleanDate = archivedDate.trim() || getLocalTodayDate();
    if (!isValidCalendarDate(cleanDate)) {
      throw new Error('Enter a valid date (YYYY-MM-DD).');
    }
    const event = makeTrackEvent(
      {
        kind: 'habitArchive',
        habitId,
        archivedDate: cleanDate,
        archived,
      },
      'harc',
    );
    this.state.trackEvents.push(event);
    this.saveToStorage();
    return event;
  }

  public confirmStudyScheduleDraft(
    draftBookings: readonly StudySessionBooking[],
  ): StudySessionBooking[] {
    const existingById = new Map(
      this.getTrackWorkspaceState().bookings.map((b) => [b.id, b]),
    );
    const created: TrackStudyEvent[] = [];

    for (const item of draftBookings) {
      const existing = existingById.get(item.id);
      if (existing?.status === 'completed') continue;
      if (existing?.status === 'confirmed' && (existing.tasks || !item.tasks)) continue;
      if (item.status === 'completed' || item.status === 'missed' || item.status === 'declined') {
        continue;
      }
      created.push(
        makeTrackEvent(
          {
            kind: 'booking',
            bookingId: item.id,
            date: item.date,
            plannedMinutes: item.plannedMinutes,
            ...(item.tasks ? { tasks: item.tasks } : {}),
            reasonKind: item.reasonKind,
            label: item.label,
            exam: item.exam ?? null,
            ...(item.topicId ? { topicId: item.topicId } : {}),
            ...(item.flagId ? { flagId: item.flagId } : {}),
            ...(item.milestoneId ? { milestoneId: item.milestoneId } : {}),
            status: 'confirmed',
            ...(item.movedFromDate ? { movedFromDate: item.movedFromDate } : {}),
          },
          'book',
        ),
      );
    }

    if (created.length > 0) {
      this.state.trackEvents.push(...created);
      if (!this.saveToStorage()) {
        this.state.trackEvents.splice(this.state.trackEvents.length - created.length, created.length);
        this.notifyChange();
        throw new Error('Could not save the booking on this device. Try again.');
      }
    }
    return this.getTrackWorkspaceState().bookings;
  }

  public applyBookingResolution(
    bookingId: string,
    action: BookingResolutionAction,
    targetDate?: string,
    targetMinutes?: number,
  ): TrackStudyEvent {
    const cleanDate = targetDate?.trim();
    const event = makeTrackEvent(
      {
        kind: 'bookingAction',
        bookingId,
        action,
        ...(cleanDate ? { targetDate: cleanDate } : {}),
        ...(targetMinutes !== undefined ? { targetMinutes } : {}),
      },
      'bkact',
    );
    this.state.trackEvents.push(event);
    this.saveToStorage();
    return event;
  }

  public completeStudySession(input: {
    date: string;
    minutes: number;
    label: string;
    bookingId?: string;
    topicId?: string;
    exam?: ExamTrackId | null;
    flagId?: string;
    markTopicState?: SharedStudyState;
    runId?: string;
  }): LoggedStudySession {
    const minutes = Math.max(1, Math.min(1440, Math.round(input.minutes)));
    const workspace = this.getTrackWorkspaceState();
    if (input.runId) {
      const existing = workspace.studySessions.find((s) => s.runId === input.runId);
      if (existing) {
        return existing;
      }
    }

    const cleanTopicId = input.topicId?.trim() || undefined;
    const cleanLabel = input.label.trim() || 'Focused study session';
    const change: TrackStudyEvent['change'] = {
      kind: 'studySession',
      date: input.date.trim(),
      minutes,
      label: cleanLabel,
      ...(input.bookingId ? { bookingId: input.bookingId } : {}),
      ...(cleanTopicId ? { topicId: cleanTopicId } : {}),
      ...(input.exam !== undefined ? { exam: input.exam } : {}),
      ...(input.flagId ? { flagId: input.flagId } : {}),
      ...(input.markTopicState ? { markTopicState: input.markTopicState } : {}),
      ...(input.runId ? { runId: input.runId } : {}),
    };

    const event = makeTrackEvent(change, 'sess');
    this.state.trackEvents.push(event);

    if (cleanTopicId && input.markTopicState) {
      const currentState = workspace.studyStates.get(cleanTopicId);
      if (currentState !== input.markTopicState) {
        const studyEv = makeTrackEvent(
          { kind: 'study', topic: cleanTopicId, state: input.markTopicState },
          'study',
        );
        this.state.trackEvents.push(studyEv);
        this.syncProjectedStudyStatesToGateProgress(
          deriveTrackWorkspaceState(
            getExamTracksCatalog(),
            this.state.trackEvents,
            this.state.selectedTrackIds,
          ).studyStates,
        );
      }
    }

    this.saveToStorage();
    return {
      id: event.id,
      at: event.at,
      date: change.date,
      minutes: change.minutes,
      bookingId: change.bookingId,
      topicId: change.topicId,
      exam: change.exam ?? null,
      flagId: change.flagId,
      markTopicState: change.markTopicState,
      label: change.label,
      runId: change.runId,
    };
  }

  public appendTrackEvents(incoming: readonly TrackStudyEvent[]): number {
    const valid = normalizeTrackEvents(incoming);
    const beforeLen = this.state.trackEvents.length;
    const merged = mergeTrackEventsById(this.state.trackEvents, valid);
    const addedCount = merged.length - beforeLen;
    if (addedCount > 0) {
      this.state.trackEvents = merged;
      const catalog = getExamTracksCatalog();
      const projected = deriveTrackWorkspaceState(
        catalog,
        this.state.trackEvents,
        this.state.selectedTrackIds,
      );
      if (projected.selectedTracks.length > 0) {
        this.state.selectedTrackIds = projected.selectedTracks;
      }
      this.syncProjectedStudyStatesToGateProgress(projected.studyStates);
      this.projectMastery();
      this.saveToStorage();
    }
    return addedCount;
  }

  public exportV2EventsBackup(): PolarisV2BackupData {
    return {
      schemaVersion: 2,
      events: this.getTrackEvents(),
    };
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
    const deadlineMs = new Date(active.continuation?.deadlineAt ?? active.deadlineAt).getTime();
    const nowMs = now.getTime();
    const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

    const hasSavedSteps = active.kind === 'mission' && Object.values(active.studyChecklist ?? {}).some(Boolean);
    if (!hasSavedSteps && nowMs - deadlineMs > TWENTY_FOUR_HOURS_MS) {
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
    if (this.state.attempts.some(a => a.id === attempt.id)) return;
    this.state.attempts.push(attempt);
    if (!this.saveToStorage()) {
      this.state.attempts.pop();
      throw new Error('Unable to save the attempt. Keep the draft and try again.');
    }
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
    noteTier?: NoteTier;
    fixHeuristic?: string;
    rederivationPrompt?: string;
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
    if (input.noteTier !== undefined && !isValidNoteTier(input.noteTier)) {
      throw new Error(`Invalid blunder note tier: "${String(input.noteTier)}".`);
    }
    if (input.fixHeuristic !== undefined && typeof input.fixHeuristic !== 'string') {
      throw new Error('Fix heuristic must be a string.');
    }
    if (input.rederivationPrompt !== undefined && typeof input.rederivationPrompt !== 'string') {
      throw new Error('Rederivation prompt must be a string.');
    }

    const subject = input.subject.trim();
    const title = input.title.trim();
    const note = input.note.trim();
    const fixHeuristic = input.fixHeuristic?.trim();
    const rederivationPrompt = input.rederivationPrompt?.trim();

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
      ...(input.noteTier ? { noteTier: input.noteTier } : {}),
      ...(fixHeuristic ? { fixHeuristic } : {}),
      ...(rederivationPrompt ? { rederivationPrompt } : {}),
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
      selectedTrackIds: [...this.state.selectedTrackIds],
      trackEvents: [...this.state.trackEvents],
    };
  }

  public importUserData(jsonString: string): { success: boolean; message: string; summary?: Record<string, number> } {
    const before = this.state;
    try {
      // 5 MB max backup size limit per Security spec
      if (typeof jsonString === 'string' && jsonString.length > 5 * 1024 * 1024) {
        return {
          success: false,
          message: 'Import rejected: Backup file exceeds the maximum 5MB size limit.',
        };
      }

      const raw = JSON.parse(jsonString);
      const catalog = getExamTracksCatalog();

      if (raw && typeof raw === 'object' && !Array.isArray(raw) && raw.schemaVersion === 2) {
        const v2Validation = PolarisV2BackupSchema.safeParse(raw);
        if (!v2Validation.success) {
          const issues = v2Validation.error.issues
            .map((i) => `${i.path.join('.')}: ${i.message}`)
            .slice(0, 3)
            .join('; ');
          return {
            success: false,
            message: `Import validation failed: ${issues}`,
          };
        }

        this.state = structuredClone(before);
        const beforeLen = this.state.trackEvents.length;
        const merged = mergeTrackEventsById(
          this.state.trackEvents,
          v2Validation.data.events as TrackStudyEvent[],
        );
        this.state.trackEvents = merged;
        const projected = deriveTrackWorkspaceState(
          catalog,
          merged,
          this.state.selectedTrackIds,
        );
        this.state.selectedTrackIds =
          projected.selectedTracks.length > 0 ? projected.selectedTracks : ['gate-ec'];

        const syncedTopics = this.syncProjectedStudyStatesToGateProgress(projected.studyStates);
        this.projectMastery();

        if (!this.saveToStorage()) throw new Error('Could not persist imported progress.');
        return {
          success: true,
          message: 'Multi-track event backup imported and merged successfully.',
          summary: {
            topicsUpdated: syncedTopics || projected.studyStates.size,
            mocksLoaded: projected.practice.length,
            runsLoaded: this.state.runs.length,
            attemptsLoaded: this.state.attempts.length,
            newEventsMerged: merged.length - beforeLen,
          },
        };
      }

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

      // Build the replacement off the old state so a failed write can roll back.
      this.state = structuredClone(before);
      this.state.profile = {...data.profile, onboarding: data.profile.onboarding ?? 'review'};
      this.state.targets = refreshExamTargets(data.targets ?? {});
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
      this.state.selectedTrackIds = normalizeSelectedTrackIds(
        data.selectedTrackIds,
        data.profile.activeExamIds,
      );

      // Append-only merge of skill events: never delete existing events, add incoming unseen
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

      // Preserve incoming trackEvents or convert historical v1 backup records non-destructively
      const incomingTrackEvents = Array.isArray(data.trackEvents) && data.trackEvents.length > 0
        ? parseTrackEventsResilient(data.trackEvents)
        : convertV1ToTrackEvents(data as unknown as PolarisExportData, catalog);
      this.state.trackEvents = mergeTrackEventsById(
        this.state.trackEvents,
        incomingTrackEvents as TrackStudyEvent[],
      );
      this.projectMastery();
      const projected = deriveTrackWorkspaceState(
        catalog,
        this.state.trackEvents,
        this.state.selectedTrackIds,
      );
      if (projected.selectedTracks.length > 0) {
        this.state.selectedTrackIds = projected.selectedTracks;
      }
      this.syncProjectedStudyStatesToGateProgress(projected.studyStates);

      if (!this.saveToStorage()) throw new Error('Could not persist imported progress.');
      setStoredDeviceTheme(data.profile.theme);
      if (data.profile.layoutMode && isValidLayoutMode(data.profile.layoutMode)) {
        setStoredDeviceLayout(data.profile.layoutMode);
      }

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
      this.state = before;
      this.notifyChange();
      return {
        success: false,
        message: `Import failed: ${err.message}`,
      };
    }
  }

  public deleteAccountData(): void {
    if (this.isDemo()) return;
    this.unreadable = false;
    this.state = getDefaultState();
    if (typeof window !== 'undefined') {
      localStorage.removeItem(STORAGE_KEY);
      clearUserLocalCaches();
    }
    this.notifyChange();
  }
}

export const storageAdapter = new StorageAdapter();
