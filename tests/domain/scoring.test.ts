import { describe, it, expect } from 'vitest';
import { scoreAttempt } from '@/domain/scoring';
import type { Question } from '@/domain/types';

describe('scoreAttempt', () => {
  const verifiedMcq1: Question = {
    id: 'gate-ec-2024-q1',
    paperId: 'gate-ec-2024',
    number: 1,
    type: 'mcq',
    subjectId: 'networks',
    stem: 'What is the current $I$?',
    options: [
      { label: 'A', text: '1 A' },
      { label: 'B', text: '2 A' },
    ],
    answer: {
      status: 'verified',
      value: 'B',
      verifiedBy: 'owner',
      verifiedOn: '2026-11-21',
      contentHash: 'hash1',
    },
    marks: { correct: 1, negative: 0.33 },
  };

  const verifiedMcq2: Question = {
    id: 'gate-ec-2024-q2',
    paperId: 'gate-ec-2024',
    number: 2,
    type: 'mcq',
    subjectId: 'networks',
    stem: 'What is the voltage $V$?',
    options: [
      { label: 'A', text: '5 V' },
      { label: 'B', text: '10 V' },
    ],
    answer: {
      status: 'verified',
      value: 'A',
      verifiedBy: 'owner',
      verifiedOn: '2026-11-21',
      contentHash: 'hash2',
    },
    marks: { correct: 2, negative: 0.67 },
  };

  const verifiedNat: Question = {
    id: 'gate-ec-2024-q3',
    paperId: 'gate-ec-2024',
    number: 3,
    type: 'nat',
    subjectId: 'signals',
    stem: 'Calculate the Nyquist rate in Hz.',
    options: [],
    answer: {
      status: 'verified',
      value: 100,
      verifiedBy: 'owner',
      verifiedOn: '2026-11-21',
      contentHash: 'hash3',
    },
    marks: { correct: 2, negative: 0 },
  };

  const verifiedMsq: Question = {
    id: 'gate-ec-2024-q4',
    paperId: 'gate-ec-2024',
    number: 4,
    type: 'msq',
    subjectId: 'signals',
    stem: 'Which are linear systems?',
    options: [
      { label: 'A', text: 'System A' },
      { label: 'B', text: 'System B' },
      { label: 'C', text: 'System C' },
    ],
    answer: {
      status: 'verified',
      value: ['A', 'C'],
      verifiedBy: 'owner',
      verifiedOn: '2026-11-21',
      contentHash: 'hash4',
    },
    marks: { correct: 2, negative: 0 },
  };

  const unverifiedQuestion: Question = {
    id: 'gate-ec-2024-q5',
    paperId: 'gate-ec-2024',
    number: 5,
    type: 'mcq',
    subjectId: 'analog',
    stem: 'Unverified question stem',
    options: [{ label: 'A', text: 'Opt A' }],
    answer: {
      status: 'source-key',
      value: 'A',
    },
    marks: { correct: 1, negative: 0.33 },
  };

  it('correctly scores correct answers and awards positive marks', () => {
    const result = scoreAttempt(
      [verifiedMcq1, verifiedMcq2],
      {
        'gate-ec-2024-q1': 'B',
        'gate-ec-2024-q2': 'A',
      }
    );

    expect(result.scoredCount).toBe(2);
    expect(result.unscoredCount).toBe(0);
    expect(result.correctCount).toBe(2);
    expect(result.wrongCount).toBe(0);
    expect(result.scoredTotal).toBe(3);
    expect(result.maxScoredMarks).toBe(3);
  });

  it('applies negative marking for wrong MCQ answers (1/3 and 2/3 rules)', () => {
    const result = scoreAttempt(
      [verifiedMcq1, verifiedMcq2],
      {
        'gate-ec-2024-q1': 'A', // wrong for 1-mark MCQ -> -0.33
        'gate-ec-2024-q2': 'B', // wrong for 2-mark MCQ -> -0.67
      }
    );

    expect(result.correctCount).toBe(0);
    expect(result.wrongCount).toBe(2);
    expect(result.scoredTotal).toBe(-1); // -0.33 + -0.67 = -1.00
  });

  it('awards zero negative marks for incorrect NAT and MSQ questions', () => {
    const result = scoreAttempt(
      [verifiedNat, verifiedMsq],
      {
        'gate-ec-2024-q3': 999, // wrong NAT
        'gate-ec-2024-q4': ['A'], // partially correct / wrong MSQ
      }
    );

    expect(result.wrongCount).toBe(2);
    expect(result.scoredTotal).toBe(0); // Zero negative marks
  });

  it('scores unanswered questions as 0 without negative penalty', () => {
    const result = scoreAttempt(
      [verifiedMcq1],
      {
        'gate-ec-2024-q1': null,
      }
    );

    expect(result.unansweredCount).toBe(1);
    expect(result.scoredTotal).toBe(0);
  });

  it('segregates unverified questions into unscoredCount without affecting score', () => {
    const result = scoreAttempt(
      [verifiedMcq1, unverifiedQuestion],
      {
        'gate-ec-2024-q1': 'B',
        'gate-ec-2024-q5': 'A',
      }
    );

    expect(result.scoredCount).toBe(1);
    expect(result.unscoredCount).toBe(1);
    expect(result.scoredTotal).toBe(1); // Only verified question scored
  });
});
