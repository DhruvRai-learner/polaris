import type { PolarisExportData, SkillEvent } from './types';

export const CURRENT_SCHEMA_VERSION = 1;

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
  if (rawText.length > 5_000_000) {
    return { ok: false, error: 'Backup file exceeds the 5 MB safety limit.' };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, error: 'File is not valid JSON. Existing data was not changed.' };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'Backup root must be a JSON object.' };
  }
  const obj = parsed as Record<string, unknown>;
  if (obj['schemaVersion'] !== CURRENT_SCHEMA_VERSION) {
    return {
      ok: false,
      error: `Unsupported schemaVersion (${String(obj['schemaVersion'])}). Expected ${CURRENT_SCHEMA_VERSION}.`,
    };
  }
  if (
    typeof obj['targets'] !== 'object' ||
    obj['targets'] === null ||
    typeof obj['topicProgress'] !== 'object' ||
    obj['topicProgress'] === null ||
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

  const bundle = parsed as PolarisExportData;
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
