import type {
  BlunderErrorType,
  ExamTracksCatalog,
  FormulaStatus,
  PolarisExportData,
  PolarisV2BackupData,
  SkillEvent,
  SprintStatus,
  SprintTier,
  TestSeriesCategory,
  TestSeriesProvider,
  TestSeriesStatus,
  TrackStudyEvent,
} from './types';
import {
  isValidExamTrackId,
  toTrackId,
  topicStatusToSharedState,
} from './exam-tracks';
import { isValidNoteTier } from './smart-notes';
import { PolarisV2BackupSchema } from '../data/content/schemas';

export const CURRENT_SCHEMA_VERSION = 1;
export const MAX_BACKUP_BYTES = 5 * 1024 * 1024;

const VALID_SPRINT_TIERS = new Set<SprintTier>(['Tier 1', 'Tier 2', 'Tier 3', 'Tier 4']);
const VALID_FORMULA_STATUSES = new Set<FormulaStatus>(['Pending', 'In Progress', 'Updated']);
const VALID_SPRINT_STATUSES = new Set<SprintStatus>(['Not Started', 'In Progress', 'Mastered']);
const VALID_TEST_SERIES = new Set<TestSeriesProvider>(['Made Easy', 'NPTEL']);
const VALID_TEST_PRIORITIES = new Set(['Primary', 'Least Priority']);
const VALID_TEST_CATEGORIES = new Set<TestSeriesCategory>([
  'Demo Test',
  'Topic-wise',
  'Subject-wise',
  'Full Subject',
  'Mock Test',
  'NPTEL Test',
  'Assigned Test',
]);
const VALID_TEST_STATES = new Set(['Active', 'Upcoming']);
const VALID_TEST_STATUSES = new Set<TestSeriesStatus>(['Not Started', 'In Progress', 'Completed']);
const VALID_BLUNDER_ERROR_TYPES = new Set<BlunderErrorType>(['Conceptual', 'Silly', 'Formula']);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function validateSprintTopicsArray(items: unknown[]): string | null {
  const seenDays = new Set<number>();
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (!isPlainObject(item)) {
      return `Invalid sprintTopics[${i}]: expected object.`;
    }
    const day = item['day'];
    if (typeof day !== 'number' || !Number.isInteger(day) || day < 1 || day > 40) {
      return `Invalid sprintTopics[${i}].day: expected integer between 1 and 40.`;
    }
    if (seenDays.has(day)) {
      return `Duplicate sprintTopics day: ${day}.`;
    }
    seenDays.add(day);

    if (!VALID_SPRINT_TIERS.has(item['tier'] as SprintTier)) {
      return `Invalid sprintTopics[${i}].tier.`;
    }
    if (typeof item['subject'] !== 'string' || item['subject'].trim().length === 0) {
      return `Invalid sprintTopics[${i}].subject.`;
    }
    if (typeof item['topic'] !== 'string' || item['topic'].trim().length === 0) {
      return `Invalid sprintTopics[${i}].topic.`;
    }
    if (
      typeof item['pp'] !== 'boolean' ||
      typeof item['r1'] !== 'boolean' ||
      typeof item['r2'] !== 'boolean' ||
      typeof item['r3'] !== 'boolean'
    ) {
      return `Invalid sprintTopics[${i}] boolean flags.`;
    }
    const done = item['done'];
    const total = item['total'];
    const att = item['att'];
    const cor = item['cor'];
    if (
      typeof done !== 'number' ||
      !Number.isInteger(done) ||
      done < 0 ||
      typeof total !== 'number' ||
      !Number.isInteger(total) ||
      total < 0 ||
      typeof att !== 'number' ||
      !Number.isInteger(att) ||
      att < 0 ||
      typeof cor !== 'number' ||
      !Number.isInteger(cor) ||
      cor < 0 ||
      cor > att
    ) {
      return `Invalid sprintTopics[${i}] counts (must be non-negative integers with cor <= att).`;
    }
    if (!VALID_FORMULA_STATUSES.has(item['formula'] as FormulaStatus)) {
      return `Invalid sprintTopics[${i}].formula.`;
    }
    if (!VALID_SPRINT_STATUSES.has(item['status'] as SprintStatus)) {
      return `Invalid sprintTopics[${i}].status.`;
    }
    if (typeof item['note'] !== 'string') {
      return `Invalid sprintTopics[${i}].note.`;
    }
  }
  return null;
}

function validateTestSeriesArray(items: unknown[]): string | null {
  const seenIds = new Set<string>();
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (!isPlainObject(item)) {
      return `Invalid testSeries[${i}]: expected object.`;
    }
    const id = item['id'];
    if (typeof id !== 'string' || id.trim().length === 0) {
      return `Invalid testSeries[${i}].id.`;
    }
    if (seenIds.has(id)) {
      return `Duplicate testSeries id: ${id}.`;
    }
    seenIds.add(id);

    if (typeof item['title'] !== 'string') {
      return `Invalid testSeries[${i}].title.`;
    }
    if (!VALID_TEST_SERIES.has(item['series'] as TestSeriesProvider)) {
      return `Invalid testSeries[${i}].series.`;
    }
    if (!VALID_TEST_PRIORITIES.has(String(item['priority']))) {
      return `Invalid testSeries[${i}].priority.`;
    }
    if (!VALID_TEST_CATEGORIES.has(item['category'] as TestSeriesCategory)) {
      return `Invalid testSeries[${i}].category.`;
    }
    const mins = item['mins'];
    const qs = item['qs'];
    const maxMarks = item['maxMarks'];
    if (typeof mins !== 'number' || !Number.isInteger(mins) || mins <= 0) {
      return `Invalid testSeries[${i}].mins.`;
    }
    if (qs !== null && (typeof qs !== 'number' || !Number.isInteger(qs) || qs < 0)) {
      return `Invalid testSeries[${i}].qs.`;
    }
    if (typeof maxMarks !== 'number' || !Number.isFinite(maxMarks) || maxMarks <= 0) {
      return `Invalid testSeries[${i}].maxMarks.`;
    }
    if (typeof item['availability'] !== 'string') {
      return `Invalid testSeries[${i}].availability.`;
    }
    if (!VALID_TEST_STATES.has(String(item['state']))) {
      return `Invalid testSeries[${i}].state.`;
    }
    if (!VALID_TEST_STATUSES.has(item['status'] as TestSeriesStatus)) {
      return `Invalid testSeries[${i}].status.`;
    }
    if (typeof item['date'] !== 'string' || typeof item['action'] !== 'string') {
      return `Invalid testSeries[${i}] date or action.`;
    }
    const marks = item['marks'];
    if (
      marks !== null &&
      (typeof marks !== 'number' || !Number.isFinite(marks) || marks < -33 || marks > maxMarks)
    ) {
      return `Invalid testSeries[${i}].marks.`;
    }
    const timeTaken = item['timeTaken'];
    if (
      timeTaken !== null &&
      (typeof timeTaken !== 'number' || !Number.isFinite(timeTaken) || timeTaken < 0)
    ) {
      return `Invalid testSeries[${i}].timeTaken.`;
    }
    const silly = item['silly'];
    const conceptual = item['conceptual'];
    if (
      typeof silly !== 'number' ||
      !Number.isInteger(silly) ||
      silly < 0 ||
      typeof conceptual !== 'number' ||
      !Number.isInteger(conceptual) ||
      conceptual < 0
    ) {
      return `Invalid testSeries[${i}] error counts.`;
    }
  }
  return null;
}

function validateCustomBlundersArray(items: unknown[]): string | null {
  const seenIds = new Set<string>();
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (!isPlainObject(item)) {
      return `Invalid customBlunders[${i}]: expected object.`;
    }
    const id = item['id'];
    if (typeof id !== 'string' || id.trim().length === 0) {
      return `Invalid customBlunders[${i}].id.`;
    }
    const trimmedId = id.trim();
    if (/^(topic|test|mock)-/.test(trimmedId)) {
      return `Invalid customBlunders[${i}].id: reserved prefix.`;
    }
    if (seenIds.has(trimmedId)) {
      return `Duplicate customBlunders id: ${trimmedId}.`;
    }
    seenIds.add(trimmedId);

    if (item['source'] !== 'custom') {
      return `Invalid customBlunders[${i}].source: expected "custom".`;
    }
    if (typeof item['sourceId'] !== 'string') {
      return `Invalid customBlunders[${i}].sourceId.`;
    }
    if (typeof item['subject'] !== 'string' || item['subject'].trim().length === 0) {
      return `Invalid customBlunders[${i}].subject.`;
    }
    if (!VALID_BLUNDER_ERROR_TYPES.has(item['errorType'] as BlunderErrorType)) {
      return `Invalid customBlunders[${i}].errorType.`;
    }
    if (typeof item['title'] !== 'string' || item['title'].trim().length === 0) {
      return `Invalid customBlunders[${i}].title.`;
    }
    if (typeof item['note'] !== 'string' || item['note'].trim().length === 0) {
      return `Invalid customBlunders[${i}].note.`;
    }
    if (
      typeof item['resolved'] !== 'boolean' ||
      typeof item['canDelete'] !== 'boolean' ||
      typeof item['createdAt'] !== 'string'
    ) {
      return `Invalid customBlunders[${i}] metadata.`;
    }
    if (item['noteTier'] !== undefined && !isValidNoteTier(item['noteTier'])) {
      return `Invalid customBlunders[${i}].noteTier.`;
    }
    if (item['fixHeuristic'] !== undefined && typeof item['fixHeuristic'] !== 'string') {
      return `Invalid customBlunders[${i}].fixHeuristic.`;
    }
    if (item['rederivationPrompt'] !== undefined && typeof item['rederivationPrompt'] !== 'string') {
      return `Invalid customBlunders[${i}].rederivationPrompt.`;
    }
  }
  return null;
}

function validateTopicProgressMap(rawMap: Record<string, unknown>): string | null {
  for (const [key, entry] of Object.entries(rawMap)) {
    if (!isPlainObject(entry)) {
      return `Invalid topicProgress["${key}"]: expected object.`;
    }
    if (entry['noteTier'] !== undefined && !isValidNoteTier(entry['noteTier'])) {
      return `Invalid topicProgress["${key}"].noteTier.`;
    }
    for (const field of ['coreClaim', 'feynmanNote', 'boundaryConditions', 'connectedConcepts'] as const) {
      if (entry[field] !== undefined && typeof entry[field] !== 'string') {
        return `Invalid topicProgress["${key}"].${field}.`;
      }
    }
    if (entry['recallPrompts'] !== undefined) {
      if (!Array.isArray(entry['recallPrompts'])) {
        return `Invalid topicProgress["${key}"].recallPrompts.`;
      }
      for (let i = 0; i < entry['recallPrompts'].length; i++) {
        const rp = entry['recallPrompts'][i];
        if (
          !isPlainObject(rp) ||
          typeof rp['prompt'] !== 'string' ||
          rp['prompt'].trim().length === 0 ||
          typeof rp['answer'] !== 'string' ||
          rp['answer'].trim().length === 0
        ) {
          return `Invalid topicProgress["${key}"].recallPrompts[${i}].`;
        }
      }
    }
  }
  return null;
}

export interface BackupValidationSummary {
  targets: number;
  topics: number;
  mocks: number;
  attempts: number;
  runs: number;
  events: number;
  trackEvents?: number;
  habits?: number;
}

export interface BackupValidationV1Result {
  ok: true;
  schemaVersion: 1;
  bundle: PolarisExportData;
  summary: BackupValidationSummary;
}

export interface BackupValidationV2Result {
  ok: true;
  schemaVersion: 2;
  v2Bundle: PolarisV2BackupData;
  summary: BackupValidationSummary;
}

export type BackupValidationResult = BackupValidationV1Result | BackupValidationV2Result;

export interface BackupValidationError {
  ok: false;
  error: string;
}

export function hashDeterministicKey(input: string): string {
  // Dual 32-bit FNV-1a hash producing a fixed 16-hex deterministic suffix without async crypto.
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= code + (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');
}

export function mergeTrackEventsById(
  existing: readonly TrackStudyEvent[],
  incoming: readonly TrackStudyEvent[],
): TrackStudyEvent[] {
  const seen = new Set(existing.map((ev) => ev.id));
  const merged = [...existing];
  for (const item of incoming) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      merged.push(item);
    }
  }
  return merged;
}

/**
 * Extracts deterministic archive events ("Original records from earlier Polaris versions")
 * and baseline 7-track projections from an imported schemaVersion 1 backup when trackEvents are absent.
 */
export function convertV1ToTrackEvents(
  v1: PolarisExportData,
  catalog: ExamTracksCatalog,
): TrackStudyEvent[] {
  const out: TrackStudyEvent[] = [];
  const baseAt = '1970-01-01T00:00:00.000Z';
  const push = (key: string, change: TrackStudyEvent['change'], at = baseAt) => {
    out.push({
      id: `v1-${hashDeterministicKey(key)}`,
      at,
      change,
    });
  };

  for (const examId of v1.profile?.activeExamIds ?? []) {
    const trackId = toTrackId(examId);
    if (trackId) {
      push(`selected/${trackId}`, { kind: 'select', exam: trackId, active: true });
    }
  }

  for (const [gateId, prog] of Object.entries(v1.topicProgress ?? {})) {
    if (!isPlainObject(prog)) continue;
    const mapped = catalog.gateTopicCrosswalk[gateId];
    if (mapped) {
      if (prog.status) {
        push(`study/${gateId}`, {
          kind: 'study',
          topic: mapped,
          state: topicStatusToSharedState(prog.status),
        });
      }
      if ((prog.externalPyqAttempted ?? 0) > 0 || (prog.externalPyqCorrect ?? 0) > 0) {
        push(`outside/${gateId}`, {
          kind: 'practice',
          type: 'Questions',
          exam: 'gate-ec',
          stage: '',
          topic: mapped,
          label: `Outside practice · ${gateId.replace(/[-_]/g, ' ')}`,
          date: typeof prog.updatedAt === 'string' ? prog.updatedAt.slice(0, 10) : '',
          count: prog.externalPyqAttempted ?? 0,
          ...(prog.externalPyqCorrect == null ? {} : {correct:prog.externalPyqCorrect}),
        });
      }
    }
  }

  for (const [field, value] of Object.entries(v1 as unknown as Record<string, unknown>)) {
    if (value === undefined || ['schemaVersion', 'exportedAt', 'lastExportedAt', 'trackEvents'].includes(field)) {
      continue;
    }
    const serialized = JSON.stringify(value);
    if (!serialized || serialized === '[]' || serialized === '{}') continue;
    const fieldKey = `${field} / ${hashDeterministicKey(serialized).slice(0, 12)}`;
    const chunkSize = 40000;
    for (let offset = 0; offset < serialized.length; offset += chunkSize) {
      const part = Math.floor(offset / chunkSize);
      if (part > 512) break;
      push(`legacy/${fieldKey}/${part}`, {
        kind: 'legacy',
        field: fieldKey,
        part,
        value: serialized.slice(offset, offset + chunkSize),
      });
    }
  }

  return out;
}

export function validateBackupJson(
  rawText: string,
): BackupValidationResult | BackupValidationError {
  if (rawText.length > MAX_BACKUP_BYTES) {
    return { ok: false, error: 'Backup file exceeds the 5 MB safety limit.' };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, error: 'Malformed JSON: File is not valid JSON. Existing data was not changed.' };
  }

  if (!isPlainObject(parsed)) {
    return { ok: false, error: 'Backup root must be a JSON object.' };
  }
  const obj = parsed;

  if (obj['schemaVersion'] === 2) {
    const v2 = PolarisV2BackupSchema.safeParse(obj);
    if (!v2.success) {
      const issue = v2.error.issues[0];
      return {
        ok: false,
        error: `Unsupported or invalid backup schema version 2 (${issue?.path.join('.') || 'root'} ${issue?.message ?? 'validation failed'}).`,
      };
    }
    const studyTopicIds = new Set<string>();
    const habitIds = new Set<string>();
    let practiceCount = 0;
    for (const ev of v2.data.events) {
      if (ev.change.kind === 'study') {
        studyTopicIds.add(ev.change.topic);
      } else if (ev.change.kind === 'practice') {
        practiceCount += 1;
      } else if (ev.change.kind === 'habitCreate') {
        habitIds.add(ev.change.habitId);
      }
    }
    return {
      ok: true,
      schemaVersion: 2,
      v2Bundle: v2.data,
      summary: {
        targets: 0,
        topics: studyTopicIds.size,
        mocks: practiceCount,
        attempts: 0,
        runs: 0,
        events: v2.data.events.length,
        trackEvents: v2.data.events.length,
        ...(habitIds.size > 0 ? { habits: habitIds.size } : {}),
      },
    };
  }

  if (obj['schemaVersion'] !== CURRENT_SCHEMA_VERSION) {
    return {
      ok: false,
      error: `Unsupported or invalid backup schema version (${String(obj['schemaVersion'])}). Expected ${CURRENT_SCHEMA_VERSION} or 2.`,
    };
  }
  if (
    !isPlainObject(obj['targets']) ||
    !isPlainObject(obj['topicProgress']) ||
    !Array.isArray(obj['mocks']) ||
    !Array.isArray(obj['attempts']) ||
    !Array.isArray(obj['runs']) ||
    !Array.isArray(obj['events']) ||
    (obj['sprintTopics'] !== undefined && !Array.isArray(obj['sprintTopics'])) ||
    (obj['testSeries'] !== undefined && !Array.isArray(obj['testSeries'])) ||
    (obj['customBlunders'] !== undefined && !Array.isArray(obj['customBlunders'])) ||
    (obj['resolvedBlunderIds'] !== undefined && !Array.isArray(obj['resolvedBlunderIds'])) ||
    (obj['selectedTrackIds'] !== undefined && !Array.isArray(obj['selectedTrackIds'])) ||
    (obj['trackEvents'] !== undefined && !Array.isArray(obj['trackEvents']))
  ) {
    return {
      ok: false,
      error: 'Backup file is missing required collections. Existing data was not changed.',
    };
  }

  if (Array.isArray(obj['selectedTrackIds'])) {
    for (let i = 0; i < obj['selectedTrackIds'].length; i++) {
      if (!isValidExamTrackId(obj['selectedTrackIds'][i])) {
        return {
          ok: false,
          error: `Invalid selectedTrackIds[${i}]: expected known exam track id.`,
        };
      }
    }
  }
  if (Array.isArray(obj['trackEvents'])) {
    const evCheck = PolarisV2BackupSchema.shape.events.safeParse(obj['trackEvents']);
    if (!evCheck.success) {
      return {
        ok: false,
        error: `Invalid trackEvents: ${evCheck.error.issues[0]?.message ?? 'invalid entry'}.`,
      };
    }
  }

  if (isPlainObject(obj['topicProgress'])) {
    const err = validateTopicProgressMap(obj['topicProgress']);
    if (err) return { ok: false, error: err };
  }
  if (Array.isArray(obj['sprintTopics'])) {
    const err = validateSprintTopicsArray(obj['sprintTopics']);
    if (err) return { ok: false, error: err };
  }
  if (Array.isArray(obj['testSeries'])) {
    const err = validateTestSeriesArray(obj['testSeries']);
    if (err) return { ok: false, error: err };
  }
  if (Array.isArray(obj['customBlunders'])) {
    const err = validateCustomBlundersArray(obj['customBlunders']);
    if (err) return { ok: false, error: err };
  }
  if (Array.isArray(obj['resolvedBlunderIds'])) {
    for (let i = 0; i < obj['resolvedBlunderIds'].length; i++) {
      if (typeof obj['resolvedBlunderIds'][i] !== 'string') {
        return {
          ok: false,
          error: `Invalid resolvedBlunderIds[${i}]: expected string.`,
        };
      }
    }
  }

  const bundle = parsed as unknown as PolarisExportData;
  const v1HabitIds = new Set<string>();
  for (const ev of bundle.trackEvents ?? []) {
    if (ev.change.kind === 'habitCreate') {
      v1HabitIds.add(ev.change.habitId);
    }
  }
  return {
    ok: true,
    schemaVersion: 1,
    bundle,
    summary: {
      targets: Object.keys(bundle.targets || {}).length,
      topics: Object.keys(bundle.topicProgress || {}).length,
      mocks: (bundle.mocks || []).length,
      attempts: (bundle.attempts || []).length,
      runs: (bundle.runs || []).length,
      events: (bundle.events || []).length,
      ...(Array.isArray(bundle.trackEvents)
        ? { trackEvents: bundle.trackEvents.length }
        : {}),
      ...(v1HabitIds.size > 0 ? { habits: v1HabitIds.size } : {}),
    },
  };
}

/**
 * Merges incoming events by id without deleting or overwriting existing events.
 */
export function mergeEventsById(
  existing: readonly SkillEvent[],
  incoming: readonly SkillEvent[],
): SkillEvent[] {
  const seen = new Set(existing.map((e) => e.id));
  const merged = [...existing];
  for (const item of incoming) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      merged.push(item);
    }
  }
  return merged;
}
