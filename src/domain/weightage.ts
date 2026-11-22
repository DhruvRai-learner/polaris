import type { Paper, Question } from './types';

export interface YearWeightageRow {
  year: number;
  paperId: string;
  paperTitle: string;
  questionCount: number;
  totalMarks: number;
  mcqCount: number;
  msqCount: number;
  natCount: number;
  verifiedCount: number;
}

export interface WeightageSummary {
  rows: YearWeightageRow[];
  totalQuestions: number;
  totalMarks: number;
  totalVerified: number;
}

export function computeYearlyWeightage(
  papers: (Paper & { questions: Question[] })[],
  filter?: { topicId?: string | null; subjectId?: string | null }
): WeightageSummary {
  const rows: YearWeightageRow[] = [];
  let totalQuestions = 0;
  let totalMarks = 0;
  let totalVerified = 0;

  // Sort papers by year descending
  const sortedPapers = [...papers].sort((a, b) => b.year - a.year);

  for (const paper of sortedPapers) {
    let matchedQuestions = paper.questions || [];

    if (filter?.topicId) {
      matchedQuestions = matchedQuestions.filter((q) => q.topicId === filter.topicId);
    } else if (filter?.subjectId) {
      matchedQuestions = matchedQuestions.filter((q) => q.subjectId === filter.subjectId);
    }

    if (matchedQuestions.length === 0) {
      continue;
    }

    let pMarks = 0;
    let mcq = 0;
    let msq = 0;
    let nat = 0;
    let verified = 0;

    for (const q of matchedQuestions) {
      pMarks += q.marks.correct;
      if (q.type === 'mcq') mcq++;
      else if (q.type === 'msq') msq++;
      else if (q.type === 'nat') nat++;

      if (q.answer.status === 'verified') {
        verified++;
      }
    }

    rows.push({
      year: paper.year,
      paperId: paper.id,
      paperTitle: paper.title,
      questionCount: matchedQuestions.length,
      totalMarks: Math.round(pMarks * 100) / 100,
      mcqCount: mcq,
      msqCount: msq,
      natCount: nat,
      verifiedCount: verified,
    });

    totalQuestions += matchedQuestions.length;
    totalMarks += pMarks;
    totalVerified += verified;
  }

  return {
    rows,
    totalQuestions,
    totalMarks: Math.round(totalMarks * 100) / 100,
    totalVerified,
  };
}
