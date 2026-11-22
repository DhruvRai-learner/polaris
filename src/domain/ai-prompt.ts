import type { Question } from './types';

export function generateAiPrompt(question: Question): string {
  const lines: string[] = [
    `GATE Practice Question (Topic: ${question.topicId || question.subjectId || 'General'}):`,
    `Question Type: ${question.type.toUpperCase()}`,
    `Marks: +${question.marks.correct} / -${question.marks.negative}`,
    '',
    'Question:',
    question.stem,
  ];

  if (question.options && question.options.length > 0) {
    lines.push('', 'Options:');
    for (const opt of question.options) {
      lines.push(`${opt.label}: ${opt.text || ''}`);
    }
  }

  lines.push(
    '',
    'Please act as an expert GATE tutor and guide me through:',
    '1. The core theoretical concepts and formulas needed.',
    '2. Clear step-by-step mathematical derivation.',
    '3. Why the correct answer is valid, and why common wrong approaches fail.'
  );

  return lines.join('\n');
}
