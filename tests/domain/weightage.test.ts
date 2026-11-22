import { describe, it, expect } from 'vitest';
import { computeYearlyWeightage } from '@/domain/weightage';
import { contentLoader } from '@/data/content/loader';

describe('Weightage Domain Logic', () => {
  const papers = contentLoader.getPapers('gate-ece');

  it('computes year-wise weightage for all questions in paper', () => {
    const summary = computeYearlyWeightage(papers);
    expect(summary.rows.length).toBe(1);
    const row2024 = summary.rows[0];
    expect(row2024?.year).toBe(2024);
    expect(row2024?.questionCount).toBe(10);
    expect(row2024?.mcqCount).toBe(7);
    expect(row2024?.msqCount).toBe(1);
    expect(row2024?.natCount).toBe(2);
    expect(row2024?.totalMarks).toBe(13); // 7 questions of 1 mark, 3 of 2 marks = 13 marks
    expect(summary.totalQuestions).toBe(10);
    expect(summary.totalMarks).toBe(13);
  });

  it('filters weightage by subject', () => {
    // networks has 2 questions (q1: 1 mark, q7: 2 marks = 3 marks)
    const summary = computeYearlyWeightage(papers, { subjectId: 'networks' });
    expect(summary.rows.length).toBe(1);
    expect(summary.totalQuestions).toBe(2);
    expect(summary.totalMarks).toBe(3);
    expect(summary.rows[0]?.mcqCount).toBe(1);
    expect(summary.rows[0]?.natCount).toBe(1);
  });

  it('filters weightage by topic', () => {
    // topic networks-kcl-kvl-theorems has 1 question of 1 mark
    const summary = computeYearlyWeightage(papers, { topicId: 'networks-kcl-kvl-theorems' });
    expect(summary.rows.length).toBe(1);
    expect(summary.totalQuestions).toBe(1);
    expect(summary.totalMarks).toBe(1);
  });

  it('returns empty rows when no questions match topic', () => {
    const summary = computeYearlyWeightage(papers, { topicId: 'non-existent-topic' });
    expect(summary.rows.length).toBe(0);
    expect(summary.totalQuestions).toBe(0);
    expect(summary.totalMarks).toBe(0);
  });
});
