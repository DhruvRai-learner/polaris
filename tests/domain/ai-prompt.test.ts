import { describe, it, expect } from 'vitest';
import { generateAiPrompt } from '@/domain/ai-prompt';
import { contentLoader } from '@/data/content/loader';

describe('AI Prompt Generator', () => {
  const paper = contentLoader.getPaper('gate-ec-2024');
  const questions = paper?.questions ?? [];

  it('formats MCQ question into copyable tutor prompt with options and marks', () => {
    const q1 = questions.find((q) => q.type === 'mcq')!;
    const prompt = generateAiPrompt(q1);

    expect(prompt).toContain('GATE Practice Question');
    expect(prompt).toContain('Question Type: MCQ');
    expect(prompt).toContain('Marks: +1 / -0.33');
    expect(prompt).toContain(q1.stem);
    expect(prompt).toContain('Options:');
    expect(prompt).toContain('A:');
    expect(prompt).toContain('B:');
    expect(prompt).toContain('Please act as an expert GATE tutor');
  });

  it('formats NAT question without options section', () => {
    const qNat = questions.find((q) => q.type === 'nat')!;
    const prompt = generateAiPrompt(qNat);

    expect(prompt).toContain('Question Type: NAT');
    expect(prompt).toContain('Marks: +2 / -0');
    expect(prompt).not.toContain('Options:');
    expect(prompt).toContain('The core theoretical concepts and formulas needed');
  });
});
