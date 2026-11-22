import { describe, it, expect } from 'vitest';
import { pickTopic } from '@/domain/picker';
import type { Topic } from '@/domain/types';

describe('pickTopic', () => {
  const sampleTopics: Topic[] = [
    { id: 't1', subjectId: 's1', name: 'Topic 1', lectureTotal: 5, order: 1 },
    { id: 't2', subjectId: 's1', name: 'Topic 2', lectureTotal: 8, order: 2 },
    { id: 't3', subjectId: 's2', name: 'Topic 3', lectureTotal: 10, order: 3 },
  ];

  it('excludes mastered topics by default', () => {
    const mastered = new Set(['t1', 't3']);
    // Seeded random returning 0.5 -> picks from single remaining eligible: t2
    const picked = pickTopic(sampleTopics, mastered, false, () => 0.5);
    expect(picked).not.toBeNull();
    expect(picked?.id).toBe('t2');
  });

  it('includes mastered topics when includeMastered is true', () => {
    const mastered = new Set(['t1', 't2', 't3']);
    // When includeMastered is false, returns null because pool is empty
    expect(pickTopic(sampleTopics, mastered, false, () => 0)).toBeNull();

    // When includeMastered is true, draws from all 3
    const picked = pickTopic(sampleTopics, mastered, true, () => 0.1);
    expect(picked?.id).toBe('t1');
  });

  it('returns null when the eligible pool is empty', () => {
    expect(pickTopic([], () => false, false, () => 0)).toBeNull();
  });

  it('never mutates the input pool', () => {
    const original = [...sampleTopics];
    pickTopic(sampleTopics, new Set(['t1']), false, () => 0.7);
    expect(sampleTopics).toEqual(original);
  });

  it('is repeatable with deterministic random generator', () => {
    const picked1 = pickTopic(sampleTopics, new Set(), false, () => 0.6);
    const picked2 = pickTopic(sampleTopics, new Set(), false, () => 0.6);
    expect(picked1).toEqual(picked2);
  });

  it('biases selection toward low-confidence or high-weightage topics when weighted is true', () => {
    // t1 has confidence 1 (low confidence -> high weight), t2 has confidence 5 (high confidence -> low weight)
    const progressMap: Record<string, { confidence: number }> = {
      t1: { confidence: 1 },
      t2: { confidence: 5 },
    };
    const tierMap: Record<string, string> = {
      s1: 'Tier 1',
    };

    const options = {
      weighted: true,
      getProgress: (id: string) => progressMap[id],
      getSubjectTier: (subId: string) => tierMap[subId],
    };

    // t1 weight = (6 - 1) * 4 = 20
    // t2 weight = (6 - 5) * 4 = 4
    // total = 24. t1 occupies [0, 20/24) = [0, 0.833)
    const pickedFirst = pickTopic(sampleTopics.slice(0, 2), new Set(), false, () => 0.5, options);
    expect(pickedFirst?.id).toBe('t1');

    // random at 0.9 occupies [20/24, 1.0) = t2
    const pickedSecond = pickTopic(sampleTopics.slice(0, 2), new Set(), false, () => 0.9, options);
    expect(pickedSecond?.id).toBe('t2');
  });
});
