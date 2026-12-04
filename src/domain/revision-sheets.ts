import type { RevisionSheetId, RevisionSheetMeta } from './types';

export const REVISION_SHEET_ORDER = [
  'linear-algebra',
  'numerical-methods',
  'complex-variables',
  'differential-equations',
  'distributions-statistics',
  'probability-random-variables',
] as const satisfies readonly RevisionSheetId[];

export const REVISION_SHEET_IDS = REVISION_SHEET_ORDER;

export const ALLOWED_SVG_CLASSES = [
  's-ax',
  's-grid',
  's-guide',
  's-dim',
  's-cob',
  's-cob-thin',
  's-jump',
  's-circle',
  's-slate',
  's-slate-thin',
  's-curve',
  's-node',
  's-leaf',
  's-leaf-hot',
  's-dot',
  's-dot-ink',
  's-open',
  's-arrow',
  'm-cob',
  'm-ink',
  's-area',
  's-contour-fill',
  's-ax-accent',
  's-t',
  's-tb',
  's-ti',
  's-tm',
  's-tc',
] as const;

export type AllowedSvgClass = (typeof ALLOWED_SVG_CLASSES)[number];

export const REVISION_SHEET_META: readonly RevisionSheetMeta[] = [
  {
    id: 'linear-algebra',
    title: 'Linear Algebra',
    subjectId: 'engineering-mathematics',
    relatedTopicIds: ['eng-math-linear-algebra'],
  },
  {
    id: 'numerical-methods',
    title: 'Numerical Methods',
    subjectId: 'engineering-mathematics',
    relatedTopicIds: ['eng-math-calculus'],
  },
  {
    id: 'complex-variables',
    title: 'Complex Variables',
    subjectId: 'engineering-mathematics',
    relatedTopicIds: ['eng-math-diff-equations-complex'],
  },
  {
    id: 'differential-equations',
    title: 'Differential Equations',
    subjectId: 'engineering-mathematics',
    relatedTopicIds: ['eng-math-diff-equations-complex'],
  },
  {
    id: 'distributions-statistics',
    title: 'Distributions and Statistics',
    subjectId: 'engineering-mathematics',
    relatedTopicIds: ['eng-math-probability-statistics'],
  },
  {
    id: 'probability-random-variables',
    title: 'Probability & Random Variables',
    subjectId: 'engineering-mathematics',
    relatedTopicIds: ['eng-math-probability-statistics'],
  },
] as const;

const META_BY_ID: Record<RevisionSheetId, RevisionSheetMeta> = {
  'linear-algebra': REVISION_SHEET_META[0]!,
  'numerical-methods': REVISION_SHEET_META[1]!,
  'complex-variables': REVISION_SHEET_META[2]!,
  'differential-equations': REVISION_SHEET_META[3]!,
  'distributions-statistics': REVISION_SHEET_META[4]!,
  'probability-random-variables': REVISION_SHEET_META[5]!,
};

const TOPIC_TO_SHEET_IDS: Record<string, readonly RevisionSheetId[]> = {
  'eng-math-linear-algebra': ['linear-algebra'],
  'eng-math-calculus': ['numerical-methods'],
  'eng-math-probability-statistics': [
    'probability-random-variables',
    'distributions-statistics',
  ],
  'eng-math-diff-equations-complex': [
    'differential-equations',
    'complex-variables',
  ],
};

const VALID_SHEET_ID_SET = new Set<string>(REVISION_SHEET_ORDER);

export function isValidRevisionSheetId(value: unknown): value is RevisionSheetId {
  return typeof value === 'string' && VALID_SHEET_ID_SET.has(value);
}

export function getRevisionSheetMeta(sheetId: string): RevisionSheetMeta | null {
  if (!isValidRevisionSheetId(sheetId)) {
    return null;
  }
  return META_BY_ID[sheetId];
}

export function getRevisionSheetsForTopic(topicId: string): RevisionSheetMeta[] {
  if (!Object.hasOwn(TOPIC_TO_SHEET_IDS, topicId)) {
    return [];
  }
  const sheetIds = TOPIC_TO_SHEET_IDS[topicId];
  if (!sheetIds) {
    return [];
  }
  return sheetIds.map((id) => META_BY_ID[id]);
}

export function getRevisionSheetsForSubject(subjectId: string): RevisionSheetMeta[] {
  if (subjectId !== 'engineering-mathematics') {
    return [];
  }
  return [...REVISION_SHEET_META];
}
