import React, { useState, useEffect, useCallback } from 'react';
import { Dialog } from '@/ui/Dialog';
import {
  evaluateExpression,
  formatCalculatorNumber,
  type AngleMode,
} from '@/domain/calculator';

interface GateCalculatorProps {
  isOpen: boolean;
  onClose: () => void;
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
        if (/(?:[\s+\-*/^(]|^)0$/.test(prev)) {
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
      if (/(?:[\s+\-*/^(]|^)$/.test(prev)) return prev + '0.';
      const lastToken = prev.split(/[\s+\-*/^()]/).pop() || '';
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
      if (/\s[+\-*/^]\s$/.test(prev)) {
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
      const lastToken = trimmed.length > 0 ? trimmed.split(/[\s+\-*/^()]/).pop() || '0' : '0';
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
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)', maxWidth: '480px', margin: '0 auto' }}>
        {/* Calculator Display Panel */}
        <div
          style={{
            backgroundColor: 'var(--paper)',
            border: '1px solid var(--line)',
            borderRadius: 'var(--radius-md)',
            padding: 'var(--space-3) var(--space-4)',
            textAlign: 'right',
          }}
        >
          {/* Top Status line: Deg/Rad & Memory Status */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              fontSize: 'var(--font-label-size)',
              color: 'var(--muted)',
              marginBottom: 'var(--space-1)',
            }}
          >
            <div style={{ display: 'flex', gap: 'var(--space-2)', alignItems: 'center' }}>
              <span
                style={{
                  fontWeight: 600,
                  color: angleMode === 'deg' ? 'var(--green)' : 'var(--muted)',
                }}
              >
                [{angleMode.toUpperCase()}]
              </span>
              {memory !== 0 && (
                <span style={{ color: 'var(--gold-text)', fontWeight: 700 }}>
                  [M = {formatCalculatorNumber(memory)}]
                </span>
              )}
            </div>

            <span
              className="tabular-nums"
              style={{
                fontSize: 'var(--font-small-size)',
                color: 'var(--muted)',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
                maxWidth: '240px',
              }}
            >
              {expression || ' '}
            </span>
          </div>

          {/* Large Main Display */}
          <div
            className="tabular-nums"
            style={{
              fontSize: 'var(--font-h1-size)',
              lineHeight: 'var(--font-h1-line)',
              fontWeight: 700,
              color: display === 'Error' ? 'var(--wrong-text)' : 'var(--ink)',
              minHeight: '40px',
              overflowX: 'auto',
            }}
          >
            {display}
          </div>
        </div>

        {/* Deg/Rad & Memory Control Bar */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(6, 1fr)',
            gap: 'var(--space-1)',
          }}
        >
          <button
            onClick={() => setAngleMode((prev) => (prev === 'deg' ? 'rad' : 'deg'))}
            style={{
              minHeight: '44px',
              backgroundColor: 'var(--sage)',
              color: 'var(--green)',
              fontWeight: 700,
              border: '1px solid var(--line)',
              borderRadius: 'var(--radius-sm)',
              cursor: 'pointer',
              fontSize: 'var(--font-label-size)',
            }}
            title="Toggle Degree / Radian"
          >
            {angleMode.toUpperCase()}
          </button>
          <button
            onClick={handleMemoryClear}
            style={btnControl}
          >
            MC
          </button>
          <button
            onClick={handleMemoryRecall}
            style={btnControl}
          >
            MR
          </button>
          <button
            onClick={handleMemoryStore}
            style={btnControl}
          >
            MS
          </button>
          <button
            onClick={handleMemoryAdd}
            style={btnControl}
          >
            M+
          </button>
          <button
            onClick={handleMemorySubtract}
            style={btnControl}
          >
            M-
          </button>
        </div>

        {/* Scientific & Arithmetic Keypad */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(6, 1fr)',
            gap: 'var(--space-1)',
          }}
        >
          {/* Row 1 */}
          <button onClick={() => handleFunction('sin')} style={btnSecondary}>sin</button>
          <button onClick={() => handleFunction('cos')} style={btnSecondary}>cos</button>
          <button onClick={() => handleFunction('tan')} style={btnSecondary}>tan</button>
          <button onClick={() => handleFunction('ln')} style={btnSecondary}>ln</button>
          <button onClick={() => handleFunction('log')} style={btnSecondary}>log</button>
          <button onClick={handleAllClear} style={{ ...btnSecondary, color: 'var(--wrong-text)', fontWeight: 700 }}>AC</button>

          {/* Row 2 */}
          <button onClick={() => handleFunction('asin')} style={btnSecondary}>asin</button>
          <button onClick={() => handleFunction('acos')} style={btnSecondary}>acos</button>
          <button onClick={() => handleFunction('atan')} style={btnSecondary}>atan</button>
          <button onClick={() => handlePower('exp')} style={btnSecondary}>eˣ</button>
          <button onClick={() => handlePower('tenPow')} style={btnSecondary}>10ˣ</button>
          <button onClick={handleBackspace} style={btnSecondary} aria-label="Backspace">⌫</button>

          {/* Row 3 */}
          <button onClick={() => handleFunction('sinh')} style={btnSecondary}>sinh</button>
          <button onClick={() => handleFunction('cosh')} style={btnSecondary}>cosh</button>
          <button onClick={() => handleFunction('tanh')} style={btnSecondary}>tanh</button>
          <button onClick={() => handlePower('sq')} style={btnSecondary}>x²</button>
          <button onClick={() => handlePower('cb')} style={btnSecondary}>x³</button>
          <button onClick={() => handleOperator('÷')} style={btnOp}>÷</button>

          {/* Row 4 */}
          <button onClick={() => handleFunction('sqrt')} style={btnSecondary}>√x</button>
          <button onClick={() => handleFunction('cbrt')} style={btnSecondary}>∛x</button>
          <button onClick={() => handlePower('pow')} style={btnSecondary}>xʸ</button>
          <button onClick={() => handleDigit('7')} style={btnNum}>7</button>
          <button onClick={() => handleDigit('8')} style={btnNum}>8</button>
          <button onClick={() => handleDigit('9')} style={btnNum}>9</button>

          {/* Row 5 */}
          <button onClick={() => handlePower('inv')} style={btnSecondary}>1/x</button>
          <button onClick={() => handleFunction('fact')} style={btnSecondary}>n!</button>
          <button onClick={() => handleOperator('×')} style={btnOp}>×</button>
          <button onClick={() => handleDigit('4')} style={btnNum}>4</button>
          <button onClick={() => handleDigit('5')} style={btnNum}>5</button>
          <button onClick={() => handleDigit('6')} style={btnNum}>6</button>

          {/* Row 6 */}
          <button onClick={() => handleConstant('pi')} style={btnSecondary}>π</button>
          <button onClick={() => handleConstant('e')} style={btnSecondary}>e</button>
          <button onClick={() => handleOperator('-')} style={btnOp}>-</button>
          <button onClick={() => handleDigit('1')} style={btnNum}>1</button>
          <button onClick={() => handleDigit('2')} style={btnNum}>2</button>
          <button onClick={() => handleDigit('3')} style={btnNum}>3</button>

          {/* Row 7 */}
          <button onClick={() => handleParenthesis('(')} style={btnSecondary}>(</button>
          <button onClick={() => handleParenthesis(')')} style={btnSecondary}>)</button>
          <button onClick={() => handleOperator('+')} style={btnOp}>+</button>
          <button onClick={handleNegate} style={btnSecondary}>+/-</button>
          <button onClick={() => handleDigit('0')} style={btnNum}>0</button>
          <button onClick={handleDecimal} style={btnNum}>.</button>
        </div>

        {/* Row 8: Equals and Clear */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 'var(--space-2)', marginTop: 'var(--space-1)' }}>
          <button
            onClick={handleClear}
            style={{
              minHeight: '44px',
              backgroundColor: 'var(--paper)',
              color: 'var(--muted)',
              border: '1px solid var(--line)',
              borderRadius: 'var(--radius-sm)',
              fontWeight: 600,
              cursor: 'pointer',
              fontSize: 'var(--font-body-size)',
            }}
          >
            Clear (C)
          </button>
          <button
            onClick={handleCalculate}
            style={{
              minHeight: '44px',
              backgroundColor: 'var(--green)',
              color: 'var(--on-green)',
              border: 'none',
              borderRadius: 'var(--radius-sm)',
              fontWeight: 700,
              fontSize: 'var(--font-h3-size)',
              cursor: 'pointer',
            }}
          >
            =
          </button>
        </div>
      </div>
    </Dialog>
  );
};

const btnControl: React.CSSProperties = {
  minHeight: '44px',
  backgroundColor: 'var(--surface)',
  color: 'var(--ink)',
  border: '1px solid var(--line)',
  borderRadius: 'var(--radius-sm)',
  cursor: 'pointer',
  fontSize: 'var(--font-label-size)',
  fontWeight: 600,
};

const btnSecondary: React.CSSProperties = {
  minHeight: '44px',
  backgroundColor: 'var(--surface)',
  color: 'var(--ink)',
  border: '1px solid var(--line)',
  borderRadius: 'var(--radius-sm)',
  fontSize: 'var(--font-label-size)',
  fontWeight: 500,
  cursor: 'pointer',
};

const btnOp: React.CSSProperties = {
  minHeight: '44px',
  backgroundColor: 'var(--sage)',
  color: 'var(--green)',
  border: '1px solid var(--line)',
  borderRadius: 'var(--radius-sm)',
  fontSize: 'var(--font-body-size)',
  fontWeight: 700,
  cursor: 'pointer',
};

const btnNum: React.CSSProperties = {
  minHeight: '44px',
  backgroundColor: 'var(--surface)',
  color: 'var(--ink)',
  border: '1px solid var(--line)',
  borderRadius: 'var(--radius-sm)',
  fontSize: 'var(--font-body-size)',
  fontWeight: 600,
  cursor: 'pointer',
};
