import React, { useState, useEffect, useCallback } from 'react';
import { Dialog } from '@/ui/Dialog';
import {
  evaluateExpression,
  formatCalculatorNumber,
  type AngleMode,
} from '@/domain/calculator';
import './GateCalculator.css';

interface GateCalculatorProps {
  isOpen: boolean;
  onClose: () => void;
}

function RadicalIcon({ index }: { index?: 'cube' | 'nth' }) {
  return (
    <svg width="24" height="20" viewBox="0 0 24 20" fill="none" stroke="currentColor"
      strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m2 11 3-1 3 7 4-14h10m-9 5 6 6m0-6-6 6" />
      {index === 'cube' && <path d="M2 2.5c3-1.5 4 1.5 1 2 3-.2 2 3-1 2.5" />}
      {index === 'nth' && <path d="M2 7V3.5M2 5c1-2.5 4-2.5 4 0v2" />}
    </svg>
  );
}

export const GateCalculator: React.FC<GateCalculatorProps> = ({ isOpen, onClose }) => {
  const [expression, setExpression] = useState<string>('');
  const [display, setDisplay] = useState<string>('0');
  const [angleMode, setAngleMode] = useState<AngleMode>('deg');
  const [memory, setMemory] = useState<number>(0);
  const [isEvaluated, setIsEvaluated] = useState<boolean>(false);

  // Auto-close any unclosed left parentheses before evaluating
  const closeParentheses = (expr: string): string => {
    let openCount = 0;
    for (const ch of expr) {
      if (ch === '(') openCount++;
      else if (ch === ')') openCount--;
    }
    if (openCount > 0) {
      return expr + ')'.repeat(openCount);
    }
    return expr;
  };

  const handleDigit = useCallback((digit: string) => {
    if (isEvaluated) {
      setDisplay(digit);
      setExpression(digit);
      setIsEvaluated(false);
    } else {
      setDisplay((prev) => (prev === '0' || prev === 'Error' ? digit : prev + digit));
      setExpression((prev) => {
        if (prev === '0' || prev === 'Error') return digit;
        // If trailing character is 0 after an operator or lparen, replace with digit
        if (/(?:[\s+\-*/^√(]|^)0$/.test(prev)) {
          return prev.slice(0, -1) + digit;
        }
        return prev + digit;
      });
    }
  }, [isEvaluated]);

  const handleDecimal = useCallback(() => {
    if (isEvaluated) {
      setDisplay('0.');
      setExpression('0.');
      setIsEvaluated(false);
      return;
    }
    setDisplay((prev) => {
      if (prev === 'Error' || prev === '0') return '0.';
      if (!prev.includes('.')) return prev + '.';
      return prev;
    });
    setExpression((prev) => {
      if (!prev || prev === 'Error') return '0.';
      if (/(?:[\s+\-*/^√(]|^)$/.test(prev)) return prev + '0.';
      const lastToken = prev.split(/[\s+\-*/^√()]/).pop() || '';
      if (!lastToken.includes('.')) return prev + '.';
      return prev;
    });
  }, [isEvaluated]);

  const handleOperator = useCallback((op: string) => {
    const internalOp = op === '×' ? '*' : op === '÷' ? '/' : op;
    setIsEvaluated(false);

    if (display === 'Error') {
      setDisplay('0');
      setExpression('');
      return;
    }

    setExpression((prev) => {
      if (!prev || prev === 'Error') return '0 ' + internalOp + ' ';
      // If trailing is already an operator with spaces, replace it
      if (/\s[+\-*/^√]\s$/.test(prev)) {
        return prev.slice(0, -3) + ' ' + internalOp + ' ';
      }
      return prev + ' ' + internalOp + ' ';
    });
    setDisplay('0');
  }, [display]);

  const handleFunction = useCallback((fnName: string) => {
    setIsEvaluated(false);
    setExpression((prev) => {
      if (prev === 'Error') return fnName + '(';
      return prev + fnName + '(';
    });
    setDisplay('0');
  }, []);

  const handleParenthesis = useCallback((p: '(' | ')') => {
    setIsEvaluated(false);
    setExpression((prev) => (prev === 'Error' ? p : prev + p));
  }, []);

  const handleConstant = useCallback((c: 'pi' | 'e') => {
    setIsEvaluated(false);
    const constVal = c === 'pi' ? Math.PI : Math.E;
    setDisplay(formatCalculatorNumber(constVal));
    setExpression((prev) => (prev === 'Error' ? c : prev + c));
  }, []);

  const handlePower = useCallback((p: string) => {
    setIsEvaluated(false);
    if (p === 'sq') {
      if (isEvaluated && display !== 'Error') {
        const val = parseFloat(display);
        if (!Number.isNaN(val)) {
          const res = val * val;
          const formatted = formatCalculatorNumber(res);
          setDisplay(formatted);
          setExpression(formatted);
          setIsEvaluated(true);
          return;
        }
      }
      setExpression((prev) => (prev ? `(${prev})^2` : '0^2'));
    } else if (p === 'cb') {
      if (isEvaluated && display !== 'Error') {
        const val = parseFloat(display);
        if (!Number.isNaN(val)) {
          const res = val * val * val;
          const formatted = formatCalculatorNumber(res);
          setDisplay(formatted);
          setExpression(formatted);
          setIsEvaluated(true);
          return;
        }
      }
      setExpression((prev) => (prev ? `(${prev})^3` : '0^3'));
    } else if (p === 'pow') {
      setExpression((prev) => prev + '^');
      setDisplay('0');
    } else if (p === 'exp') {
      setExpression((prev) => prev + 'e^(');
      setDisplay('0');
    } else if (p === 'tenPow') {
      setExpression((prev) => prev + '10^(');
      setDisplay('0');
    } else if (p === 'inv') {
      if (isEvaluated && display !== 'Error') {
        const val = parseFloat(display);
        if (!Number.isNaN(val) && val !== 0) {
          const formatted = formatCalculatorNumber(1 / val);
          setDisplay(formatted);
          setExpression(formatted);
          setIsEvaluated(true);
          return;
        }
      }
      setExpression((prev) => (prev ? `(1/(${prev}))` : '0'));
    }
  }, [display, isEvaluated]);

  const handleNegate = useCallback(() => {
    if (isEvaluated && display !== 'Error') {
      const val = parseFloat(display);
      if (!Number.isNaN(val)) {
        const negated = -val;
        const formatted = formatCalculatorNumber(negated);
        setDisplay(formatted);
        setExpression(formatted);
        return;
      }
    }

    if (display !== '0' && display !== 'Error') {
      if (display.startsWith('-')) {
        const pos = display.slice(1);
        setDisplay(pos);
      } else {
        setDisplay('-' + display);
      }
    }
    setExpression((prev) => {
      if (!prev || prev === '0' || prev === 'Error') return '(-0)';
      return `(-(${prev}))`;
    });
  }, [display, isEvaluated]);

  const handleBackspace = useCallback(() => {
    if (isEvaluated) {
      setExpression('');
      setDisplay('0');
      setIsEvaluated(false);
      return;
    }
    if (expression.length > 0) {
      const trimmed = expression.slice(0, -1).trimEnd();
      setExpression(trimmed);
      const lastToken = trimmed.length > 0 ? trimmed.split(/[\s+\-*/^√()]/).pop() || '0' : '0';
      setDisplay(lastToken);
    }
  }, [expression, isEvaluated]);

  // Clear (C) clears current operand entry; All Clear (AC) clears entire session
  const handleClear = useCallback(() => {
    if (isEvaluated) {
      setExpression('');
      setDisplay('0');
      setIsEvaluated(false);
      return;
    }
    setDisplay('0');
    setExpression((prev) => {
      // Remove trailing digits / dots from expression
      const match = prev.match(/^(.*?)[\d.]+$/);
      return match ? match[1] || '' : prev;
    });
  }, [isEvaluated]);

  const handleAllClear = useCallback(() => {
    setExpression('');
    setDisplay('0');
    setIsEvaluated(false);
  }, []);

  const handleCalculate = useCallback(() => {
    if (!expression.trim()) return;
    try {
      const closed = closeParentheses(expression);
      const result = evaluateExpression(closed, angleMode);
      const formatted = formatCalculatorNumber(result);
      setDisplay(formatted);
      setExpression(formatted);
      setIsEvaluated(true);
    } catch {
      setDisplay('Error');
      setIsEvaluated(true);
    }
  }, [angleMode, expression]);

  // Memory operations
  const handleMemoryClear = useCallback(() => setMemory(0), []);
  const handleMemoryRecall = useCallback(() => {
    const formatted = formatCalculatorNumber(memory);
    setDisplay(formatted);
    if (isEvaluated) {
      setExpression(formatted);
      setIsEvaluated(false);
    } else {
      setExpression((prev) => prev + formatted);
    }
  }, [isEvaluated, memory]);

  const handleMemoryStore = useCallback(() => {
    const current = parseFloat(display);
    if (!Number.isNaN(current)) {
      setMemory(current);
    }
  }, [display]);

  const handleMemoryAdd = useCallback(() => {
    const current = parseFloat(display);
    if (!Number.isNaN(current)) {
      setMemory((prev) => prev + current);
    }
  }, [display]);

  const handleMemorySubtract = useCallback(() => {
    const current = parseFloat(display);
    if (!Number.isNaN(current)) {
      setMemory((prev) => prev - current);
    }
  }, [display]);

  // Keyboard support when dialog is open
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
      const key = e.key;

      if (key >= '0' && key <= '9') {
        e.preventDefault();
        handleDigit(key);
      } else if (key === '.') {
        e.preventDefault();
        handleDecimal();
      } else if (key === '+') {
        e.preventDefault();
        handleOperator('+');
      } else if (key === '-') {
        e.preventDefault();
        handleOperator('-');
      } else if (key === '*') {
        e.preventDefault();
        handleOperator('×');
      } else if (key === '/') {
        e.preventDefault();
        handleOperator('÷');
      } else if (key === '(' || key === ')') {
        e.preventDefault();
        handleParenthesis(key);
      } else if (key === 'Enter' || key === '=') {
        e.preventDefault();
        handleCalculate();
      } else if (key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
      } else if (key === 'Delete' || key === 'Escape') {
        // Escape is handled by Dialog onClose
      } else if (key === 'c' || key === 'C') {
        e.preventDefault();
        handleClear();
      } else if (key === 'p' || key === 'P') {
        e.preventDefault();
        handleConstant('pi');
      } else if (key === 'e' || key === 'E') {
        e.preventDefault();
        handleConstant('e');
      } else if (key === '!') {
        e.preventDefault();
        handleFunction('fact');
      } else if (key === '^') {
        e.preventDefault();
        handlePower('pow');
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    isOpen,
    handleDigit,
    handleDecimal,
    handleOperator,
    handleParenthesis,
    handleCalculate,
    handleBackspace,
    handleClear,
    handleConstant,
    handleFunction,
    handlePower,
  ]);

  return (
    <Dialog isOpen={isOpen} onClose={onClose} title="GATE Scientific Calculator">
      <div className="calc-root">
        {/* Calculator Display Panel */}
        <div className="calc-display-panel">
          {/* Top Status line: Deg/Rad & Memory Status */}
          <div className="calc-status-row">
            <div className="calc-status-badges">
              <span
                className={
                  angleMode === 'deg' ? 'calc-angle-badge calc-angle-badge--deg' : 'calc-angle-badge'
                }
              >
                [{angleMode.toUpperCase()}]
              </span>
              {memory !== 0 && (
                <span className="calc-memory-badge tabular-nums">
                  [M = {formatCalculatorNumber(memory)}]
                </span>
              )}
            </div>

            <span className="calc-expression tabular-nums">
              {expression || ' '}
            </span>
          </div>

          {/* Large Main Display */}
          <div
            className={
              display === 'Error'
                ? 'calc-main-display calc-main-display--error tabular-nums'
                : 'calc-main-display tabular-nums'
            }
          >
            {display}
          </div>
        </div>

        {/* Scrollable Keypad Wrapper for 320px safety */}
        <div className="calc-keypad-scroll">
          {/* Deg/Rad & Memory Control Bar */}
          <div className="calc-control-row">
            <button
              type="button"
              onClick={() => setAngleMode((prev) => (prev === 'deg' ? 'rad' : 'deg'))}
              className="calc-key calc-key--deg"
              title="Toggle Degree / Radian"
            >
              {angleMode.toUpperCase()}
            </button>
            <button type="button" onClick={handleMemoryClear} className="calc-key calc-key--control">
              MC
            </button>
            <button type="button" onClick={handleMemoryRecall} className="calc-key calc-key--control">
              MR
            </button>
            <button type="button" onClick={handleMemoryStore} className="calc-key calc-key--control">
              MS
            </button>
            <button type="button" onClick={handleMemoryAdd} className="calc-key calc-key--control">
              M+
            </button>
            <button type="button" onClick={handleMemorySubtract} className="calc-key calc-key--control">
              M-
            </button>
          </div>

          {/* Scientific & Arithmetic Keypad */}
          <div className="calc-keypad-grid">
            {/* Row 1 */}
            <button type="button" onClick={() => handleFunction('sin')} className="calc-key calc-key--secondary">sin</button>
            <button type="button" onClick={() => handleFunction('cos')} className="calc-key calc-key--secondary">cos</button>
            <button type="button" onClick={() => handleFunction('tan')} className="calc-key calc-key--secondary">tan</button>
            <button type="button" onClick={() => handleFunction('ln')} className="calc-key calc-key--secondary">ln</button>
            <button type="button" onClick={() => handleFunction('log')} className="calc-key calc-key--secondary">log</button>
            <button type="button" onClick={handleAllClear} className="calc-key calc-key--secondary calc-key--ac">AC</button>

            {/* Row 2 */}
            <button type="button" onClick={() => handleFunction('asin')} className="calc-key calc-key--secondary">asin</button>
            <button type="button" onClick={() => handleFunction('acos')} className="calc-key calc-key--secondary">acos</button>
            <button type="button" onClick={() => handleFunction('atan')} className="calc-key calc-key--secondary">atan</button>
            <button type="button" onClick={() => handlePower('exp')} className="calc-key calc-key--secondary">eˣ</button>
            <button type="button" onClick={() => handlePower('tenPow')} className="calc-key calc-key--secondary">10ˣ</button>
            <button type="button" onClick={handleBackspace} className="calc-key calc-key--secondary" aria-label="Backspace">
              <svg width="21" height="18" viewBox="0 0 24 20" fill="none" stroke="currentColor"
                strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
                <path d="M9 3h12v14H9l-7-7zM11 7l6 6m0-6-6 6" />
              </svg>
            </button>

            {/* Row 3 */}
            <button type="button" onClick={() => handleFunction('sinh')} className="calc-key calc-key--secondary">sinh</button>
            <button type="button" onClick={() => handleFunction('cosh')} className="calc-key calc-key--secondary">cosh</button>
            <button type="button" onClick={() => handleFunction('tanh')} className="calc-key calc-key--secondary">tanh</button>
            <button type="button" onClick={() => handlePower('sq')} className="calc-key calc-key--secondary">x²</button>
            <button type="button" onClick={() => handlePower('cb')} className="calc-key calc-key--secondary">x³</button>
            <button type="button" onClick={() => handleOperator('÷')} className="calc-key calc-key--op">÷</button>

            {/* Row 4 */}
            <button type="button" onClick={() => handleFunction('sqrt')} className="calc-key calc-key--secondary" aria-label="Square root"><RadicalIcon /></button>
            <button type="button" onClick={() => handleFunction('cbrt')} className="calc-key calc-key--secondary" aria-label="Cube root"><RadicalIcon index="cube" /></button>
            <button type="button" onClick={() => handlePower('pow')} className="calc-key calc-key--secondary">xʸ</button>
            <button type="button" onClick={() => handleDigit('7')} className="calc-key calc-key--num">7</button>
            <button type="button" onClick={() => handleDigit('8')} className="calc-key calc-key--num">8</button>
            <button type="button" onClick={() => handleDigit('9')} className="calc-key calc-key--num">9</button>

            {/* Row 5 */}
            <button type="button" onClick={() => handlePower('inv')} className="calc-key calc-key--secondary">1/x</button>
            <button type="button" onClick={() => handleFunction('fact')} className="calc-key calc-key--secondary">n!</button>
            <button type="button" onClick={() => handleOperator('×')} className="calc-key calc-key--op">×</button>
            <button type="button" onClick={() => handleDigit('4')} className="calc-key calc-key--num">4</button>
            <button type="button" onClick={() => handleDigit('5')} className="calc-key calc-key--num">5</button>
            <button type="button" onClick={() => handleDigit('6')} className="calc-key calc-key--num">6</button>

            {/* Row 6 */}
            <button type="button" onClick={() => handleConstant('pi')} className="calc-key calc-key--secondary">π</button>
            <button type="button" onClick={() => handleConstant('e')} className="calc-key calc-key--secondary">e</button>
            <button type="button" onClick={() => handleOperator('-')} className="calc-key calc-key--op">-</button>
            <button type="button" onClick={() => handleDigit('1')} className="calc-key calc-key--num">1</button>
            <button type="button" onClick={() => handleDigit('2')} className="calc-key calc-key--num">2</button>
            <button type="button" onClick={() => handleDigit('3')} className="calc-key calc-key--num">3</button>

            {/* Row 7 */}
            <button type="button" onClick={() => handleParenthesis('(')} className="calc-key calc-key--secondary">(</button>
            <button type="button" onClick={() => handleParenthesis(')')} className="calc-key calc-key--secondary">)</button>
            <button type="button" onClick={() => handleOperator('+')} className="calc-key calc-key--op">+</button>
            <button type="button" onClick={handleNegate} className="calc-key calc-key--secondary">+/-</button>
            <button type="button" onClick={() => handleDigit('0')} className="calc-key calc-key--num">0</button>
            <button type="button" onClick={handleDecimal} className="calc-key calc-key--num">.</button>
          </div>
        </div>

        {/* Row 8: Equals and Clear */}
        <div className="calc-bottom-row">
          <button type="button" onClick={() => handleOperator('√')} className="calc-key calc-key--secondary"
            aria-label="Nth root" title="Enter the index, press nth root, then enter the radicand">
            <RadicalIcon index="nth" />
          </button>
          <button type="button" onClick={handleClear} className="calc-key--clear">
            Clear (C)
          </button>
          <button type="button" onClick={handleCalculate} className="calc-key--equals">
            =
          </button>
        </div>
      </div>
    </Dialog>
  );
};
