import { describe, it, expect } from 'vitest';
import {
  evaluateExpression,
  factorial,
  formatCalculatorNumber,
  tokenize,
} from '@/domain/calculator';

describe('Calculator Domain Logic', () => {
  it('evaluates indexed roots with real results and rejects invalid indices', () => {
    expect(evaluateExpression('4 √ 16')).toBe(2);
    expect(evaluateExpression('3 √ (-27)')).toBeCloseTo(-3);
    expect(evaluateExpression('(-2) √ 16')).toBe(0.25);
    expect(() => evaluateExpression('0 √ 4')).toThrow();
    expect(() => evaluateExpression('2 √ (-4)')).toThrow();
  });

  describe('tokenize', () => {
    it('tokenizes simple arithmetic expressions', () => {
      const tokens = tokenize('12 + 3.4 * (5 - 2)');
      expect(tokens).toEqual([
        { type: 'number', value: '12' },
        { type: 'operator', value: '+' },
        { type: 'number', value: '3.4' },
        { type: 'operator', value: '*' },
        { type: 'lparen', value: '(' },
        { type: 'number', value: '5' },
        { type: 'operator', value: '-' },
        { type: 'number', value: '2' },
        { type: 'rparen', value: ')' },
      ]);
    });

    it('identifies unary minus properly', () => {
      const tokens = tokenize('-5 + (-3)');
      expect(tokens).toEqual([
        { type: 'operator', value: 'u-' },
        { type: 'number', value: '5' },
        { type: 'operator', value: '+' },
        { type: 'lparen', value: '(' },
        { type: 'operator', value: 'u-' },
        { type: 'number', value: '3' },
        { type: 'rparen', value: ')' },
      ]);
    });

    it('identifies scientific functions and constants', () => {
      const tokens = tokenize('sin(pi / 2) + ln(e)');
      expect(tokens).toEqual([
        { type: 'function', value: 'sin' },
        { type: 'lparen', value: '(' },
        { type: 'constant', value: 'pi' },
        { type: 'operator', value: '/' },
        { type: 'number', value: '2' },
        { type: 'rparen', value: ')' },
        { type: 'operator', value: '+' },
        { type: 'function', value: 'ln' },
        { type: 'lparen', value: '(' },
        { type: 'constant', value: 'e' },
        { type: 'rparen', value: ')' },
      ]);
    });
  });

  describe('evaluateExpression', () => {
    it('evaluates basic arithmetic following PEMDAS precedence', () => {
      expect(evaluateExpression('2 + 3 * 4')).toBe(14);
      expect(evaluateExpression('(2 + 3) * 4')).toBe(20);
      expect(evaluateExpression('10 - 4 / 2')).toBe(8);
      expect(evaluateExpression('2 ^ 3 ^ 2')).toBe(512); // right-associative power
    });

    it('evaluates trigonometric functions in Deg and Rad modes', () => {
      // Deg mode
      expect(evaluateExpression('sin(30)', 'deg')).toBeCloseTo(0.5, 5);
      expect(evaluateExpression('cos(60)', 'deg')).toBeCloseTo(0.5, 5);
      expect(evaluateExpression('tan(45)', 'deg')).toBeCloseTo(1, 5);
      expect(evaluateExpression('asin(0.5)', 'deg')).toBeCloseTo(30, 5);

      // Rad mode
      expect(evaluateExpression('sin(pi / 2)', 'rad')).toBeCloseTo(1, 5);
      expect(evaluateExpression('cos(pi)', 'rad')).toBeCloseTo(-1, 5);
    });

    it('evaluates logarithms and exponentials', () => {
      expect(evaluateExpression('log(100)')).toBeCloseTo(2, 5);
      expect(evaluateExpression('ln(e)')).toBeCloseTo(1, 5);
      expect(evaluateExpression('sqrt(16)')).toBe(4);
      expect(evaluateExpression('cbrt(27)')).toBe(3);
    });

    it('supports implicit multiplication and postfix factorial', () => {
      expect(evaluateExpression('5pi')).toBeCloseTo(5 * Math.PI, 5);
      expect(evaluateExpression('2(3)')).toBe(6);
      expect(evaluateExpression('(2)(3)')).toBe(6);
      expect(evaluateExpression('2(3 + 4)')).toBe(14);
      expect(evaluateExpression('5sin(30)', 'deg')).toBeCloseTo(2.5, 5);
      expect(evaluateExpression('5!')).toBe(120);
      expect(evaluateExpression('2 + 3!')).toBe(8);
      expect(evaluateExpression('(2 + 3)!')).toBe(120);
    });

    it('evaluates numbers with scientific notation and unary operators', () => {
      expect(evaluateExpression('1e-12 * 2')).toBe(2e-12);
      expect(evaluateExpression('2.5e3 + 500')).toBe(3000);
      expect(evaluateExpression('+5')).toBe(5);
      expect(evaluateExpression('-(-5)')).toBe(5);
      expect(evaluateExpression('5 + (-3)')).toBe(2);
    });

    it('evaluates factorial correctly', () => {
      expect(factorial(0)).toBe(1);
      expect(factorial(1)).toBe(1);
      expect(factorial(5)).toBe(120);
      expect(factorial(7)).toBe(5040);
      expect(Number.isNaN(factorial(-1))).toBe(true);
      expect(Number.isNaN(factorial(2.5))).toBe(true);
      expect(evaluateExpression('fact(5)')).toBe(120);
    });

    it('handles division by zero and errors gracefully', () => {
      expect(() => evaluateExpression('1 / 0')).toThrow(/Division by zero/);
      expect(() => evaluateExpression('sqrt(-4)')).toThrow();
      expect(() => evaluateExpression('ln(-1)')).toThrow();
      expect(() => evaluateExpression('((1 + 2)')).toThrow(/Mismatched parentheses/);
    });
  });

  describe('formatCalculatorNumber', () => {
    it('cleans float representation without trailing precision artifacts', () => {
      expect(formatCalculatorNumber(0.1 + 0.2)).toBe('0.3');
      expect(formatCalculatorNumber(100)).toBe('100');
      expect(formatCalculatorNumber(NaN)).toBe('Error');
      expect(formatCalculatorNumber(Infinity)).toBe('Error');
    });

    it('preserves small engineering quantities without truncating to zero', () => {
      expect(formatCalculatorNumber(1e-12)).toBe('1e-12');
      expect(formatCalculatorNumber(1.6e-19)).toBe('1.6e-19');
      expect(formatCalculatorNumber(2.5e-9)).toBe('2.5e-9');
    });
  });
});
