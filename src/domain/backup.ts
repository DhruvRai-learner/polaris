import type {
  BlunderErrorType,
  FormulaStatus,
  PolarisExportData,
  SkillEvent,
  SprintStatus,
  SprintTier,
  TestSeriesCategory,
  TestSeriesProvider,
  TestSeriesStatus,
} from './types';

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
  }
  return null;
}

export interface BackupValidationResult {
  ok: true;
  bundle: PolarisExportData;
  summary: {
    targets: number;
    topics: number;
    mocks: number;
    attempts: number;
    runs: number;
    events: number;
  };
}

export interface BackupValidationError {
  ok: false;
  error: string;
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
    return { ok: false, error: 'File is not valid JSON. Existing data was not changed.' };
  }

  if (!isPlainObject(parsed)) {
    return { ok: false, error: 'Backup root must be a JSON object.' };
  }
  const obj = parsed;
  if (obj['schemaVersion'] !== CURRENT_SCHEMA_VERSION) {
    return {
      ok: false,
      error: `Unsupported schemaVersion (${String(obj['schemaVersion'])}). Expected ${CURRENT_SCHEMA_VERSION}.`,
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
    (obj['resolvedBlunderIds'] !== undefined && !Array.isArray(obj['resolvedBlunderIds']))
  ) {
    return {
      ok: false,
      error: 'Backup file is missing required collections. Existing data was not changed.',
    };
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
  return {
    ok: true,
    bundle,
    summary: {
      targets: Object.keys(bundle.targets || {}).length,
      topics: Object.keys(bundle.topicProgress || {}).length,
      mocks: (bundle.mocks || []).length,
      attempts: (bundle.attempts || []).length,
      runs: (bundle.runs || []).length,
      events: (bundle.events || []).length,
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
