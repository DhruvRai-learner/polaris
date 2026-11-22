import type {
  Attempt,
  ExamTarget,
  MockLogEntry,
  PolarisExportData,
  Run,
  SkillEvent,
  TopicProgress,
  UserProfile,
} from '@/domain/types';
import { PolarisExportDataSchema } from '../content/schemas';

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
  };
}

class StorageAdapter {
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
      const parsed = JSON.parse(raw);
      if (parsed.profile && parsed.profile.schemaVersion === 1) {
        return parsed as StorageState;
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
    const newEntry: MockLogEntry = {
      ...entry,
      id: `mock-${Date.now()}`,
    };
    this.state.mocks.push(newEntry);
    this.saveToStorage();
    return newEntry;
  }

  public updateMock(id: string, updates: Partial<MockLogEntry>): void {
    const idx = this.state.mocks.findIndex((m) => m.id === id);
    if (idx !== -1) {
      this.state.mocks[idx] = { ...this.state.mocks[idx]!, ...updates };
      this.saveToStorage();
    }
  }

  public deleteMock(id: string): void {
    this.state.mocks = this.state.mocks.filter((m) => m.id !== id);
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
      this.saveToStorage();
    }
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
    }
    this.saveToStorage();
  }
}

export const storageAdapter = new StorageAdapter();
