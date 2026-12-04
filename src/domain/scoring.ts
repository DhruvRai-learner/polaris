import type { AttemptScore, Question } from './types';

export function hasResponse(response: string | number | string[] | null | undefined): boolean {
  if (Array.isArray(response)) {
    return response.length > 0;
  }
  return response !== undefined && response !== null && response !== '';
}

function arraysEqual(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const sortedA = [...a].sort();
  const sortedB = [...b].sort();
  return sortedA.every((val, idx) => val === sortedB[idx]);
}

function evaluateNatMatch(userVal: number, targetAnswer: unknown): boolean {
  if (typeof targetAnswer === 'number') {
    return Math.abs(userVal - targetAnswer) <= 0.01;
  }

  if (Array.isArray(targetAnswer) && targetAnswer.length === 2) {
    const [min, max] = targetAnswer.map(Number);
    if (!isNaN(min!) && !isNaN(max!)) {
      return userVal >= min! - 0.0001 && userVal <= max! + 0.0001;
    }
  }

  if (typeof targetAnswer === 'string') {
    const parsed = parseFloat(targetAnswer);
    if (!isNaN(parsed)) {
      return Math.abs(userVal - parsed) <= 0.01;
    }
  }

  return false;
}

/**
 * Scores an attempt according to GATE exam rules.
 * STRICT SECURITY/INTEGRITY RULE: Only questions with answer.status === 'verified'
 * contribute to the scoredTotal or receive negative marking.
 * Unverified questions (source-key, needs-review, none) are segregated into unscoredCount.
 */
export function scoreAttempt(
  questions: readonly Question[],
  responses: Record<string, string | number | string[] | null | undefined>
): AttemptScore {
  let scoredTotal = 0;
  let maxScoredMarks = 0;
  let scoredCount = 0;
  let unscoredCount = 0;
  let correctCount = 0;
  let wrongCount = 0;
  let unansweredCount = 0;

  const questionResults = questions.map((question) => {
    const isVerified = question.answer.status === 'verified';
    const userResp = responses[question.id];

    if (!isVerified) {
      unscoredCount++;
      return {
        questionId: question.id,
        isVerified: false,
        isCorrect: false,
        marksAwarded: 0,
        userResponse: userResp ?? null,
      };
    }

    scoredCount++;
    maxScoredMarks += question.marks.correct;

    if (!hasResponse(userResp)) {
      unansweredCount++;
      return {
        questionId: question.id,
        isVerified: true,
        isCorrect: false,
        marksAwarded: 0,
        userResponse: null,
      };
    }

    let isCorrect = false;

    if (question.type === 'mcq') {
      const respStr = String(userResp).trim();
      const ansStr = String(question.answer.value ?? '').trim();
      isCorrect = respStr.toLowerCase() === ansStr.toLowerCase();
    } else if (question.type === 'msq') {
      const respArr = Array.isArray(userResp)
        ? userResp.map((v) => String(v).trim())
        : [String(userResp).trim()];
      const ansArr = Array.isArray(question.answer.value)
        ? question.answer.value.map((v) => String(v).trim())
        : [String(question.answer.value ?? '').trim()];
      isCorrect = arraysEqual(respArr, ansArr);
    } else if (question.type === 'nat') {
      const userNum = typeof userResp === 'number' ? userResp : parseFloat(String(userResp).trim());
      if (!isNaN(userNum)) {
        isCorrect = evaluateNatMatch(userNum, question.answer.value);
      }
    }

    let marksAwarded = 0;
    if (isCorrect) {
      marksAwarded = question.marks.correct;
      correctCount++;
    } else {
      // In GATE, NAT and MSQ have zero negative marking
      if (question.type === 'mcq') {
        marksAwarded = -Math.abs(question.marks.negative);
      } else {
        marksAwarded = 0;
      }
      wrongCount++;
    }

    scoredTotal += marksAwarded;

    return {
      questionId: question.id,
      isVerified: true,
      isCorrect,
      marksAwarded: Math.round(marksAwarded * 100) / 100,
      userResponse: userResp ?? null,
    };
  });

  return {
    scoredTotal: Math.round(scoredTotal * 100) / 100,
    maxScoredMarks: Math.round(maxScoredMarks * 100) / 100,
    scoredCount,
    unscoredCount,
    correctCount,
    wrongCount,
    unansweredCount,
    questionResults,
  };
}
