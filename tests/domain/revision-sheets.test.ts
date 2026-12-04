import { describe, expect, it } from 'vitest';
import {
  ALLOWED_SVG_CLASSES,
  REVISION_SHEET_IDS,
  REVISION_SHEET_META,
  REVISION_SHEET_ORDER,
  getRevisionSheetMeta,
  getRevisionSheetsForSubject,
  getRevisionSheetsForTopic,
  isValidRevisionSheetId,
} from '@/domain/revision-sheets';
import {
  contentLoader,
  getRevisionSheet,
  getRevisionSheets,
} from '@/data/content/loader';

describe('Revision Sheets Domain Registry & Loader (M4.5)', () => {
  it('defines the 6 Engineering Mathematics sheets in canonical order', () => {
    expect(REVISION_SHEET_ORDER).toEqual([
      'linear-algebra',
      'numerical-methods',
      'complex-variables',
      'differential-equations',
      'distributions-statistics',
      'probability-random-variables',
    ]);
    expect(REVISION_SHEET_IDS).toEqual(REVISION_SHEET_ORDER);
    expect(REVISION_SHEET_META.map((m) => m.id)).toEqual(REVISION_SHEET_ORDER);
    expect(ALLOWED_SVG_CLASSES.length).toBeGreaterThanOrEqual(25);
  });

  it('validates sheet IDs and looks up metadata safely', () => {
    for (const id of REVISION_SHEET_ORDER) {
      expect(isValidRevisionSheetId(id)).toBe(true);
      const meta = getRevisionSheetMeta(id);
      expect(meta).not.toBeNull();
      expect(meta?.id).toBe(id);
      expect(meta?.subjectId).toBe('engineering-mathematics');
      expect(meta?.relatedTopicIds.length).toBeGreaterThanOrEqual(1);
    }

    expect(isValidRevisionSheetId('unknown-sheet')).toBe(false);
    expect(isValidRevisionSheetId('')).toBe(false);
    expect(isValidRevisionSheetId(null)).toBe(false);
    expect(getRevisionSheetMeta('unknown-sheet')).toBeNull();
  });

  it('maps all 4 eng-math-* syllabus topics to their expected revision sheets', () => {
    expect(getRevisionSheetsForTopic('eng-math-linear-algebra').map((s) => s.id)).toEqual([
      'linear-algebra',
    ]);
    expect(getRevisionSheetsForTopic('eng-math-calculus').map((s) => s.id)).toEqual([
      'numerical-methods',
    ]);
    expect(getRevisionSheetsForTopic('eng-math-probability-statistics').map((s) => s.id)).toEqual([
      'probability-random-variables',
      'distributions-statistics',
    ]);
    expect(getRevisionSheetsForTopic('eng-math-diff-equations-complex').map((s) => s.id)).toEqual([
      'differential-equations',
      'complex-variables',
    ]);
  });

  it('returns empty arrays for non-engineering-mathematics topics and unknown IDs', () => {
    expect(getRevisionSheetsForTopic('networks-kcl-kvl-theorems')).toEqual([]);
    expect(getRevisionSheetsForTopic('general-aptitude-numerical-ability')).toEqual([]);
    expect(getRevisionSheetsForTopic('unknown-topic')).toEqual([]);
    expect(getRevisionSheetsForTopic('')).toEqual([]);
    expect(getRevisionSheetsForTopic('constructor')).toEqual([]);
    expect(getRevisionSheetsForTopic('toString')).toEqual([]);
    expect(getRevisionSheetsForTopic('__proto__')).toEqual([]);
  });

  it('maps engineering-mathematics subject to all 6 sheets and non-math subjects to empty', () => {
    const mathSheets = getRevisionSheetsForSubject('engineering-mathematics');
    expect(mathSheets.map((s) => s.id)).toEqual(REVISION_SHEET_ORDER);
    expect(getRevisionSheetsForSubject('networks')).toEqual([]);
    expect(getRevisionSheetsForSubject('general-aptitude')).toEqual([]);
    expect(getRevisionSheetsForSubject('')).toEqual([]);
  });

  it('loads all 6 validated revision sheets via getRevisionSheets and getRevisionSheet', () => {
    const sheets = getRevisionSheets();
    expect(sheets).toHaveLength(6);
    expect(sheets.map((s) => s.id)).toEqual(REVISION_SHEET_ORDER);
    expect(contentLoader.getRevisionSheets().map((s) => s.id)).toEqual(REVISION_SHEET_ORDER);

    for (const id of REVISION_SHEET_ORDER) {
      const sheet = getRevisionSheet(id);
      expect(sheet).not.toBeNull();
      expect(sheet?.id).toBe(id);
      expect(contentLoader.getRevisionSheet(id)?.title).toBe(sheet?.title);
    }

    expect(getRevisionSheet('does-not-exist')).toBeNull();
    expect(contentLoader.getRevisionSheet('')).toBeNull();
  });
});
