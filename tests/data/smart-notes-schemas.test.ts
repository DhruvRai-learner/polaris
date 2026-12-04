import fs from 'fs';
import os from 'os';
import path from 'path';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  BlunderEntrySchema,
  MissionSchema,
  NoteTierSchema,
  PolarisExportDataSchema,
  QuestionSchema,
  RecallPromptSchema,
  SoiSummarySchema,
  TopicProgressSchema,
} from '@/data/content/schemas';
import { StorageAdapter, storageAdapter } from '@/data/storage/storage-adapter';
import { validateBackupJson } from '@/domain/backup';
import { validateAllContent } from '../../scripts/validate-content';

describe('Smart-Notes schemas, backup validation, and storage preservation', () => {
  beforeEach(() => {
    localStorage.clear();
    storageAdapter.deleteAccountData();
  });

  it('validates NoteTier, RecallPrompt, SoiSummary, and optional fields on content/user schemas', () => {
    expect(NoteTierSchema.safeParse('permanent').success).toBe(true);
    expect(NoteTierSchema.safeParse('invalid-tier').success).toBe(false);
    expect(RecallPromptSchema.safeParse({ prompt: 'Q?', answer: 'A.' }).success).toBe(true);
    expect(RecallPromptSchema.safeParse({ prompt: '', answer: 'A.' }).success).toBe(false);
    expect(
      SoiSummarySchema.safeParse({
        coreClaim: 'Claim',
        boundaryConditions: 'Boundary',
        connectedConcepts: ['networks-kcl-kvl-theorems'],
      }).success,
    ).toBe(true);

    const legacyQuestion = {
      id: 'gate-ec-2024-q1',
      paperId: 'gate-ec-2024',
      number: 1,
      type: 'mcq',
      subjectId: 'networks',
      stem: 'Find Rth.',
      options: [{ label: 'A', text: '4' }],
      answer: { status: 'source-key', value: 'A' },
      marks: { correct: 1, negative: 0.33 },
    };
    expect(QuestionSchema.safeParse(legacyQuestion).success).toBe(true);
    expect(
      QuestionSchema.safeParse({
        ...legacyQuestion,
        noteTier: 'literature',
        feynmanIntuition: 'Ratio of Voc to Isc.',
        trapNote: 'Deactivate independent sources only.',
        recallPrompts: [{ prompt: 'How to handle dependent sources?', answer: 'Use 1V test source.' }],
      }).success,
    ).toBe(true);

    const legacyMission = {
      id: 'networks-kcl-kvl-theorems',
      topicId: 'networks-kcl-kvl-theorems',
      reviewStatus: 'draft',
      why: 'Important topic.',
      scope: { in: ['KCL'], out: [] },
      startHere: 'Start with nodal.',
      studySteps: [{ title: 'Step 1', body: 'Body', estimateMinutes: 15 }],
      practice: { topicId: 'networks-kcl-kvl-theorems', questionCount: 3, secondsPerQuestion: 120 },
      outcome: 'Master nodal analysis.',
      test: { questionCount: 2, secondsPerQuestion: 120, passPercent: 50 },
      parMinutes: 30,
    };
    expect(MissionSchema.safeParse(legacyMission).success).toBe(true);
    expect(
      MissionSchema.safeParse({
        ...legacyMission,
        noteTier: 'permanent',
        feynmanIntuition: 'Charge conservation at a node.',
        commonTraps: ['Supernode sign error'],
        recallPrompts: [{ prompt: 'When is a supernode needed?', answer: 'Voltage source between non-reference nodes.' }],
        soiSummary: {
          coreClaim: 'KCL + KVL solve linear circuits.',
          boundaryConditions: 'Lumped parameters only.',
          connectedConcepts: ['networks-two-port-mpt'],
        },
      }).success,
    ).toBe(true);

    expect(
      TopicProgressSchema.safeParse({
        topicId: 'networks-kcl-kvl-theorems',
        lecturesDone: 2,
        revisions: { r1: true, r2: false, r3: false },
        formulaStatus: 'In Progress',
        confidence: 3,
        status: 'in-progress',
        notes: 'Plain note',
        externalPyqAttempted: 5,
        externalPyqCorrect: 4,
        updatedAt: '2026-12-01T00:00:00.000Z',
        noteTier: 'rapid-revision',
        coreClaim: 'Linear superposition holds.',
        feynmanNote: 'Add single-source responses.',
        boundaryConditions: 'Linear bilateral elements.',
        connectedConcepts: '[[networks-two-port-mpt]]',
        recallPrompts: [{ prompt: 'What happens to power?', answer: 'Not superposable.' }],
      }).success,
    ).toBe(true);

    expect(
      BlunderEntrySchema.safeParse({
        id: 'custom-1',
        source: 'custom',
        sourceId: 'custom-1',
        subject: 'Networks',
        errorType: 'Conceptual',
        title: 'Dependent source trap',
        note: 'Do not turn off dependent sources.',
        resolved: false,
        canDelete: true,
        createdAt: '2026-12-01T00:00:00.000Z',
        noteTier: 'mistake-trap',
        fixHeuristic: 'Apply 1V test source.',
        rederivationPrompt: 'Derive Rth with controlled current source.',
      }).success,
    ).toBe(true);
  });

  it('persists TopicProgress Smart-Notes fields and preserves BlunderEntry optional fields across reload and export/import', () => {
    const updatedProgress = storageAdapter.updateProgress('networks-kcl-kvl-theorems', {
      noteTier: 'rapid-revision',
      coreClaim: 'Work-rate scales linearly.',
      feynmanNote: 'More active workers finish proportionally faster.',
      boundaryConditions: 'Constant productivity.',
      connectedConcepts: '[[networks-two-port-mpt]]',
      recallPrompts: [{ prompt: 'Check assumption?', answer: 'Zero overhead.' }],
    });
    expect(updatedProgress.noteTier).toBe('rapid-revision');

    const addedBlunder = storageAdapter.addBlunder({
      subject: 'Networks',
      errorType: 'Conceptual',
      title: 'Thevenin Dependent Source',
      note: 'Keep dependent sources active.',
      noteTier: 'mistake-trap',
      fixHeuristic: '  Use 1V test source.  ',
      rederivationPrompt: '  Compute Voc/Isc.  ',
    });
    expect(addedBlunder.noteTier).toBe('mistake-trap');
    expect(addedBlunder.fixHeuristic).toBe('Use 1V test source.');
    expect(addedBlunder.rederivationPrompt).toBe('Compute Voc/Isc.');

    // Rejects invalid noteTier in addBlunder
    expect(() =>
      storageAdapter.addBlunder({
        subject: 'Networks',
        errorType: 'Conceptual',
        title: 'Bad tier',
        note: 'Note',
        noteTier: 'bad-tier' as never,
      }),
    ).toThrow();

    // Reload from localStorage via fresh StorageAdapter instance
    const reloaded = new StorageAdapter();
    const loadedProgress = reloaded.getProgress('networks-kcl-kvl-theorems');
    expect(loadedProgress?.noteTier).toBe('rapid-revision');
    expect(loadedProgress?.coreClaim).toBe('Work-rate scales linearly.');
    expect(loadedProgress?.feynmanNote).toBe('More active workers finish proportionally faster.');
    expect(loadedProgress?.boundaryConditions).toBe('Constant productivity.');
    expect(loadedProgress?.connectedConcepts).toBe('[[networks-two-port-mpt]]');
    expect(loadedProgress?.recallPrompts).toEqual([
      { prompt: 'Check assumption?', answer: 'Zero overhead.' },
    ]);

    const loadedBlunder = reloaded.getBlunders().find((b) => b.id === addedBlunder.id);
    expect(loadedBlunder?.noteTier).toBe('mistake-trap');
    expect(loadedBlunder?.fixHeuristic).toBe('Use 1V test source.');
    expect(loadedBlunder?.rederivationPrompt).toBe('Compute Voc/Isc.');

    // Round-trip export and import under schemaVersion: 1
    const exported = reloaded.exportUserData();
    expect(exported.schemaVersion).toBe(1);
    expect(PolarisExportDataSchema.safeParse(exported).success).toBe(true);
    expect(validateBackupJson(JSON.stringify(exported)).ok).toBe(true);

    reloaded.deleteAccountData();
    const importRes = reloaded.importUserData(JSON.stringify(exported));
    expect(importRes.success).toBe(true);
    const importedBlunder = reloaded.getBlunders().find((b) => b.id === addedBlunder.id);
    expect(importedBlunder?.noteTier).toBe('mistake-trap');
    expect(importedBlunder?.fixHeuristic).toBe('Use 1V test source.');
    expect(importedBlunder?.rederivationPrompt).toBe('Compute Voc/Isc.');
  });

  it('keeps legacy schemaVersion 1 backups compatible while rejecting malformed optional Smart-Notes fields', () => {
    const legacyExport = storageAdapter.exportUserData();
    const legacyBlunder = {
      id: 'custom-legacy-1',
      source: 'custom' as const,
      sourceId: 'custom-legacy-1',
      subject: 'Networks',
      errorType: 'Silly' as const,
      title: 'Sign flip',
      note: 'Watch minus sign.',
      resolved: false,
      canDelete: true,
      createdAt: '2026-11-20T00:00:00.000Z',
    };
    const legacyBundle = {
      ...legacyExport,
      customBlunders: [legacyBlunder],
    };

    expect(validateBackupJson(JSON.stringify(legacyBundle)).ok).toBe(true);
    expect(storageAdapter.importUserData(JSON.stringify(legacyBundle)).success).toBe(true);

    const invalidTierBundle = {
      ...legacyExport,
      customBlunders: [{ ...legacyBlunder, noteTier: 'unknown-tier' }],
    };
    expect(validateBackupJson(JSON.stringify(invalidTierBundle)).ok).toBe(false);
    expect(storageAdapter.importUserData(JSON.stringify(invalidTierBundle)).success).toBe(false);

    const invalidHeuristicBundle = {
      ...legacyExport,
      customBlunders: [{ ...legacyBlunder, fixHeuristic: 123 }],
    };
    expect(validateBackupJson(JSON.stringify(invalidHeuristicBundle)).ok).toBe(false);
  });

  it('rejects Unicode emojis in validateAllContent across question and mission Smart-Notes fields', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'polaris-content-check-'));
    fs.mkdirSync(path.join(tmpDir, 'missions', 'gate-ece'), { recursive: true });
    try {
      fs.writeFileSync(
        path.join(tmpDir, 'missions', 'gate-ece', 'sample.json'),
        JSON.stringify({
          id: 'sample-topic',
          topicId: 'sample-topic',
          reviewStatus: 'draft',
          why: 'Valid text.',
          scope: { in: ['Valid in'], out: ['Out \u{1F680}'] },
          startHere: 'Start cleanly.',
          studySteps: [{ title: 'Step', body: 'Body', estimateMinutes: 10 }],
          practice: { topicId: 'sample-topic', questionCount: 2, secondsPerQuestion: 60 },
          outcome: 'Outcome.',
          test: { questionCount: 1, secondsPerQuestion: 60, passPercent: 50 },
          parMinutes: 20,
          feynmanIntuition: 'Intuition with emoji \u{2705}',
        }),
      );

      const res = validateAllContent(tmpDir);
      expect(res.valid).toBe(false);
      expect(res.errors.some((e) => e.includes('[Emoji Error]') && e.includes('scope.out'))).toBe(
        true,
      );
      expect(
        res.errors.some((e) => e.includes('[Emoji Error]') && e.includes('feynmanIntuition')),
      ).toBe(true);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('rejects invalid topicProgress Smart-Notes fields in validateBackupJson()', () => {
    const baseExport = storageAdapter.exportUserData();
    const firstTopicKey = Object.keys(baseExport.topicProgress)[0]!;
    const badTier = {
      ...baseExport,
      topicProgress: {
        ...baseExport.topicProgress,
        [firstTopicKey]: {
          ...baseExport.topicProgress[firstTopicKey]!,
          noteTier: 'bogus-tier',
        },
      },
    };
    const res1 = validateBackupJson(JSON.stringify(badTier));
    expect(res1.ok).toBe(false);

    const nonObj = {
      ...baseExport,
      topicProgress: {
        ...baseExport.topicProgress,
        [firstTopicKey]: 'not-an-object',
      },
    };
    const res2 = validateBackupJson(JSON.stringify(nonObj));
    expect(res2.ok).toBe(false);
  });
});
