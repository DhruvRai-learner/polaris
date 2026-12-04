import { describe, expect, it } from 'vitest';
import {
  NOTE_TIERS,
  NOTE_TIER_LABELS,
  getBlunderSmartNoteMeta,
  getMissionSmartNoteMeta,
  getNoteTierLabel,
  getQuestionSmartNoteMeta,
  isValidNoteTier,
  parseWikilinks,
  resolveWikilink,
  splitMathAndProse,
  validateFeynmanNote,
} from '@/domain/smart-notes';
import type { BlunderEntry, Mission, Question, Subject, Topic } from '@/domain/types';

const EMOJI_PATTERN = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B50}\u{FE0F}]/u;

describe('smart-notes domain module', () => {
  it('validates NoteTier values and returns human-readable labels', () => {
    expect(NOTE_TIERS).toEqual(['permanent', 'literature', 'mistake-trap', 'rapid-revision']);
    for (const tier of NOTE_TIERS) {
      expect(isValidNoteTier(tier)).toBe(true);
      expect(getNoteTierLabel(tier)).toBe(NOTE_TIER_LABELS[tier]);
      expect(EMOJI_PATTERN.test(getNoteTierLabel(tier))).toBe(false);
    }
    expect(isValidNoteTier('fleeting')).toBe(false);
    expect(isValidNoteTier(null)).toBe(false);
    expect(isValidNoteTier(42)).toBe(false);
  });

  describe('splitMathAndProse', () => {
    it('keeps $x \\in [[0, 1]]$ inside inline-math so wikilinks never split math delimiters', () => {
      const segments = splitMathAndProse('Interval $x \\in [[0, 1]]$ and [[networks-kcl-kvl-theorems]].');
      expect(segments).toEqual([
        { kind: 'prose', raw: 'Interval ' },
        { kind: 'inline-math', raw: '$x \\in [[0, 1]]$' },
        { kind: 'prose', raw: ' and [[networks-kcl-kvl-theorems]].' },
      ]);

      const proseOnlyLinks = segments
        .filter((s) => s.kind === 'prose')
        .flatMap((s) => parseWikilinks(s.raw))
        .filter((c) => c.kind === 'wikilink');
      expect(proseOnlyLinks).toHaveLength(1);
      expect(proseOnlyLinks[0]?.kind === 'wikilink' && proseOnlyLinks[0].rawTarget).toBe(
        'networks-kcl-kvl-theorems',
      );
    });

    it('respects escaped \\$ signs and captures display math $$...$$', () => {
      const input = 'Cost is \\$5, inline $a + \\$b$, and display $$\\int_0^1 x\\,dx$$ end.';
      expect(splitMathAndProse(input)).toEqual([
        { kind: 'prose', raw: 'Cost is \\$5, inline ' },
        { kind: 'inline-math', raw: '$a + \\$b$' },
        { kind: 'prose', raw: ', and display ' },
        { kind: 'display-math', raw: '$$\\int_0^1 x\\,dx$$' },
        { kind: 'prose', raw: ' end.' },
      ]);
    });

    it('treats unclosed $ or currency-like lone $ on a line as prose', () => {
      expect(splitMathAndProse('Budget is $50\nFormula is $E = mc^2$')).toEqual([
        { kind: 'prose', raw: 'Budget is $50\nFormula is ' },
        { kind: 'inline-math', raw: '$E = mc^2$' },
      ]);
      expect(splitMathAndProse('Unclosed $x + y')).toEqual([
        { kind: 'prose', raw: 'Unclosed $x + y' },
      ]);
      expect(splitMathAndProse('Unclosed $$x + y')).toEqual([
        { kind: 'prose', raw: 'Unclosed $$x + y' },
      ]);
    });
  });

  describe('parseWikilinks', () => {
    it('parses id, title, and piped label wikilinks and ignores empty or unclosed brackets', () => {
      const input =
        'See [[networks-kcl-kvl-theorems]], [[KCL, KVL, Thevenin & Norton Theorems]], and [[networks-two-port-mpt|Two-Port MPT]]. Ignore [[   ]], [[  |Empty Target]], and [[broken.';
      const chunks = parseWikilinks(input);

      const links = chunks.filter((c) => c.kind === 'wikilink');
      expect(links).toEqual([
        {
          kind: 'wikilink',
          raw: '[[networks-kcl-kvl-theorems]]',
          rawTarget: 'networks-kcl-kvl-theorems',
          displayLabel: 'networks-kcl-kvl-theorems',
        },
        {
          kind: 'wikilink',
          raw: '[[KCL, KVL, Thevenin & Norton Theorems]]',
          rawTarget: 'KCL, KVL, Thevenin & Norton Theorems',
          displayLabel: 'KCL, KVL, Thevenin & Norton Theorems',
        },
        {
          kind: 'wikilink',
          raw: '[[networks-two-port-mpt|Two-Port MPT]]',
          rawTarget: 'networks-two-port-mpt',
          displayLabel: 'Two-Port MPT',
        },
      ]);

      expect(chunks.map((c) => c.raw).join('')).toBe(input);
    });
  });

  describe('resolveWikilink', () => {
    const subjects: Subject[] = [
      { id: 'networks', examId: 'gate-ece', name: 'Networks', tier: 'Tier 1' },
      { id: 'signals-and-systems', examId: 'gate-ece', name: 'Signals and Systems', tier: 'Tier 1' },
    ];
    const topics: Topic[] = [
      {
        id: 'networks-kcl-kvl-theorems',
        subjectId: 'networks',
        name: 'KCL, KVL, Thevenin & Norton Theorems',
        lectureTotal: 10,
        order: 1,
      },
      {
        id: 'networks-two-port-mpt',
        subjectId: 'networks',
        name: 'Two-Port Networks & MPT',
        lectureTotal: 8,
        order: 2,
      },
    ];
    const missions: Mission[] = [
      {
        id: 'mission-custom-id',
        topicId: 'networks-two-port-mpt',
        reviewStatus: 'reviewed',
        why: 'Core network parameters',
        scope: { in: ['Z, Y, ABCD parameters'], out: ['Three-phase'] },
        startHere: 'Derive Z and Y matrices.',
        studySteps: [{ title: 'Z parameters', body: 'Open-circuit tests.', estimateMinutes: 20 }],
        practice: { topicId: 'networks-two-port-mpt', questionCount: 5, secondsPerQuestion: 120 },
        outcome: 'Convert between Z, Y, h, and ABCD matrices.',
        test: { questionCount: 3, secondsPerQuestion: 120, passPercent: 66 },
        parMinutes: 40,
      },
    ];
    const blunders: BlunderEntry[] = [
      {
        id: 'custom-1700',
        source: 'custom',
        sourceId: 'custom-1700',
        subject: 'Networks',
        errorType: 'Formula',
        title: 'Norton vs Thevenin Sign',
        note: 'Verify source polarity.',
        resolved: false,
        canDelete: true,
        createdAt: '2026-12-01T00:00:00.000Z',
      },
    ];
    const context = { topics, subjects, missions, blunders };

    it('resolves topics by exact id, case-insensitive title, and unique slug', () => {
      expect(resolveWikilink('networks-kcl-kvl-theorems', context)).toEqual({
        resolved: true,
        kind: 'topic',
        id: 'networks-kcl-kvl-theorems',
        title: 'KCL, KVL, Thevenin & Norton Theorems',
        route: '/missions?topicId=networks-kcl-kvl-theorems',
      });

      expect(resolveWikilink('kcl, kvl, thevenin & norton theorems', context)).toEqual({
        resolved: true,
        kind: 'topic',
        id: 'networks-kcl-kvl-theorems',
        title: 'KCL, KVL, Thevenin & Norton Theorems',
        route: '/missions?topicId=networks-kcl-kvl-theorems',
      });

      expect(resolveWikilink('two port networks mpt', context)).toEqual({
        resolved: true,
        kind: 'topic',
        id: 'networks-two-port-mpt',
        title: 'Two-Port Networks & MPT',
        route: '/missions?topicId=networks-two-port-mpt',
      });
    });

    it('resolves mission, subject, and blunder prefixed and unprefixed targets', () => {
      expect(resolveWikilink('mission:mission-custom-id', context)).toEqual({
        resolved: true,
        kind: 'mission',
        id: 'mission-custom-id',
        title: 'Two-Port Networks & MPT',
        route: '/missions?topicId=networks-two-port-mpt',
      });

      expect(resolveWikilink('mission-custom-id', context).route).toBe(
        '/missions?topicId=networks-two-port-mpt',
      );

      expect(resolveWikilink('subject:Signals and Systems', context)).toEqual({
        resolved: true,
        kind: 'subject',
        id: 'signals-and-systems',
        title: 'Signals and Systems',
        route: '/practice?tab=subject&subjectId=signals-and-systems',
      });

      expect(resolveWikilink('blunder:custom-1700', context)).toEqual({
        resolved: true,
        kind: 'blunder',
        id: 'custom-1700',
        title: 'Norton vs Thevenin Sign',
        route: '/tracker?tab=blunders&blunderId=custom-1700',
      });

      expect(resolveWikilink('custom-1700', context).route).toBe(
        '/tracker?tab=blunders&blunderId=custom-1700',
      );
    });

    it('returns unresolved metadata for missing targets without throwing', () => {
      expect(resolveWikilink('nonexistent-topic-xyz', context)).toEqual({
        resolved: false,
        kind: 'unresolved',
        rawTarget: 'nonexistent-topic-xyz',
        route: null,
      });

      expect(resolveWikilink('blunder:missing', context)).toEqual({
        resolved: false,
        kind: 'unresolved',
        rawTarget: 'blunder:missing',
        route: null,
      });
    });
  });

  it('validates Feynman notes with inline guard message', () => {
    expect(validateFeynmanNote('')).toBe('Enter your plain-language explanation before saving.');
    expect(validateFeynmanNote('   \n\t  ')).toBe(
      'Enter your plain-language explanation before saving.',
    );
    expect(validateFeynmanNote('Rth equals Voc divided by Isc.')).toBeNull();
  });

  it('builds deterministic emoji-free and em-dash-free fallbacks for questions, missions, and blunders', () => {
    const verifiedQ: Question = {
      id: 'gate-ec-2024-q1',
      paperId: 'gate-ec-2024',
      number: 1,
      type: 'mcq',
      subjectId: 'networks',
      topicId: 'networks-kcl-kvl-theorems',
      stem: 'Find Rth.',
      options: [{ label: 'A', text: '2' }, { label: 'B', text: '4' }],
      answer: { status: 'verified', value: 'B', verifiedBy: 'owner', verifiedOn: '2026-11-21' },
      marks: { correct: 1, negative: 0.33 },
      solution: 'Rth = 12 / 3 = 4 ohm.',
    };

    const qMeta = getQuestionSmartNoteMeta(verifiedQ, 'KCL & KVL');
    expect(qMeta.noteTier).toBe('permanent');
    expect(qMeta.recallPrompts[0]?.answer).toContain('Rth = 12 / 3 = 4 ohm.');
    expect(EMOJI_PATTERN.test(JSON.stringify(qMeta))).toBe(false);
    expect(JSON.stringify(qMeta)).not.toContain('—');

    const unverifiedQ: Question = {
      ...verifiedQ,
      id: 'gate-ec-2024-q7',
      number: 7,
      answer: { status: 'needs-review', value: null },
      solution: undefined,
      reviewNotes: 'Official key ambiguous between A and C.',
    };
    const unverifiedMeta = getQuestionSmartNoteMeta(unverifiedQ);
    expect(unverifiedMeta.noteTier).toBe('mistake-trap');
    expect(unverifiedMeta.trapNote).toMatch(/Pending key verification/i);
    expect(unverifiedMeta.recallPrompts[0]?.answer).toMatch(/Pending key verification/i);
    expect(unverifiedMeta.recallPrompts[0]?.answer).not.toContain('Key value');

    const mission: Mission = {
      id: 'networks-kcl-kvl-theorems',
      topicId: 'networks-kcl-kvl-theorems',
      reviewStatus: 'draft',
      why: 'Foundation of circuit analysis.',
      scope: { in: ['KCL', 'KVL'], out: ['Three-phase'] },
      startHere: 'Check dependent source conventions.',
      studySteps: [{ title: 'Nodal', body: 'Write KCL at supernodes.', estimateMinutes: 20 }],
      practice: { topicId: 'networks-kcl-kvl-theorems', questionCount: 5, secondsPerQuestion: 180 },
      outcome: 'Solve dependent circuits quickly.',
      test: { questionCount: 3, secondsPerQuestion: 180, passPercent: 66 },
      parMinutes: 85,
    };
    const mMeta = getMissionSmartNoteMeta(mission, 'KCL, KVL, Thevenin & Norton Theorems');
    expect(mMeta.noteTier).toBe('permanent');
    expect(mMeta.soiSummary.coreClaim).toBe('Foundation of circuit analysis.');
    expect(mMeta.soiSummary.connectedConcepts).toEqual(['networks-kcl-kvl-theorems']);
    expect(mMeta.recallPrompts).toHaveLength(1);
    expect(EMOJI_PATTERN.test(JSON.stringify(mMeta))).toBe(false);
    expect(JSON.stringify(mMeta)).not.toContain('—');

    const blunder: BlunderEntry = {
      id: 'custom-1',
      source: 'custom',
      sourceId: 'custom-1',
      subject: 'Networks',
      errorType: 'Formula',
      title: 'Thevenin test source',
      note: 'Deactivate independent sources first.',
      resolved: false,
      canDelete: true,
      createdAt: '2026-12-01T00:00:00.000Z',
    };
    const bMeta = getBlunderSmartNoteMeta(blunder);
    expect(bMeta.noteTier).toBe('mistake-trap');
    expect(bMeta.fixHeuristic.length).toBeGreaterThan(10);
    expect(bMeta.rederivationPrompt).toContain('Thevenin test source');
    expect(EMOJI_PATTERN.test(JSON.stringify(bMeta))).toBe(false);
    expect(JSON.stringify(bMeta)).not.toContain('—');
  });

  it('resolves SUBJECT, MISSION, and BLUNDER prefixes case-insensitively', () => {
    const ctx = {
      topics: [],
      subjects: [
        { id: 'signals-and-systems', examId: 'gate-ece', name: 'Signals & Systems', tier: 'Tier 1' },
      ],
      missions: [
        {
          id: 'networks-kcl-kvl-theorems',
          topicId: 'networks-kcl-kvl-theorems',
          reviewStatus: 'draft' as const,
          why: 'Core KCL/KVL',
          scope: { in: ['KCL'], out: [] },
          startHere: 'Check node',
          studySteps: [{ title: 'Nodal', body: 'Solve', estimateMinutes: 10 }],
          practice: { topicId: 'networks-kcl-kvl-theorems', questionCount: 1, secondsPerQuestion: 60 },
          outcome: 'Done',
          test: { questionCount: 1, secondsPerQuestion: 60, passPercent: 50 },
          parMinutes: 15,
        },
      ],
      blunders: [
        {
          id: 'custom-blunder-1',
          source: 'custom' as const,
          sourceId: 'custom-blunder-1',
          subject: 'Networks',
          errorType: 'Formula' as const,
          title: 'Sign flip',
          note: 'Watch sign',
          resolved: false,
          canDelete: true,
          createdAt: '2026-12-01T00:00:00.000Z',
        },
      ],
    };

    expect(resolveWikilink('SUBJECT:SIGNALS-AND-SYSTEMS', ctx)).toMatchObject({
      resolved: true,
      kind: 'subject',
      id: 'signals-and-systems',
    });
    expect(resolveWikilink('MISSION:NETWORKS-KCL-KVL-THEOREMS', ctx)).toMatchObject({
      resolved: true,
      kind: 'mission',
      id: 'networks-kcl-kvl-theorems',
    });
    expect(resolveWikilink('BLUNDER:CUSTOM-BLUNDER-1', ctx)).toMatchObject({
      resolved: true,
      kind: 'blunder',
      id: 'custom-blunder-1',
    });
  });
});
