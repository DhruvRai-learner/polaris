export type AngleMode = 'deg' | 'rad';

export interface CalculatorState {
  expression: string;
  display: string;
  angleMode: AngleMode;
  memory: number;
  isEvaluated: boolean;
}

export function formatCalculatorNumber(val: number): string {
  if (Number.isNaN(val) || !Number.isFinite(val)) {
    return 'Error';
  }
  // Trim float precision noise with 12 significant digits without truncating small engineering magnitudes
  const num = Number(val.toPrecision(12));
  return String(num);
}

export function factorial(n: number): number {
  if (!Number.isInteger(n) || n < 0) return NaN;
  if (n === 0 || n === 1) return 1;
  if (n > 170) return Infinity;
  let result = 1;
  for (let i = 2; i <= n; i++) {
    result *= i;
  }
  return result;
}

// Token definition for safe mathematical expression parsing
type TokenType = 'number' | 'operator' | 'function' | 'constant' | 'lparen' | 'rparen' | 'postfix';

interface Token {
  type: TokenType;
  value: string;
}

const FUNCTIONS = new Set([
  'sin', 'cos', 'tan',
  'asin', 'acos', 'atan',
  'sinh', 'cosh', 'tanh',
  'ln', 'log',
  'sqrt', 'cbrt',
  'fact',
]);

const CONSTANTS: Record<string, number> = {
  pi: Math.PI,
  e: Math.E,
};

export function tokenize(expr: string): Token[] {
  const rawTokens: Token[] = [];
  let i = 0;
  const s = expr.replace(/\s+/g, '');

  while (i < s.length) {
    const ch = s[i]!;

    // Numbers with optional decimal point and exponential notation (e.g. 1e-12, 2.5e+6)
    if (/[0-9]/.test(ch) || (ch === '.' && i + 1 < s.length && /[0-9]/.test(s[i + 1]!))) {
      let numStr = '';
      while (i < s.length && /[0-9.]/.test(s[i]!)) {
        numStr += s[i];
        i++;
      }
      // Check for scientific exponential part: e.g. 1e-12 or 2.5E+6
      if (i < s.length && (s[i] === 'e' || s[i] === 'E')) {
        const nextChar = s[i + 1];
        if (nextChar && (/[0-9]/.test(nextChar) || (['+', '-'].includes(nextChar) && i + 2 < s.length && /[0-9]/.test(s[i + 2]!)))) {
          numStr += s[i]; // 'e' or 'E'
          i++;
          if (s[i] === '+' || s[i] === '-') {
            numStr += s[i];
            i++;
          }
          while (i < s.length && /[0-9]/.test(s[i]!)) {
            numStr += s[i];
            i++;
          }
        }
      }
      rawTokens.push({ type: 'number', value: numStr });
      continue;
    }

    // Isolated decimal point without digits
    if (ch === '.') {
      rawTokens.push({ type: 'number', value: '0' });
      i++;
      continue;
    }

    // Identifiers (functions or constants)
    if (/[a-zA-Z]/.test(ch)) {
      let ident = '';
      while (i < s.length && /[a-zA-Z]/.test(s[i]!)) {
        ident += s[i];
        i++;
      }
      const lower = ident.toLowerCase();
      if (FUNCTIONS.has(lower)) {
        rawTokens.push({ type: 'function', value: lower });
      } else if (lower in CONSTANTS) {
        rawTokens.push({ type: 'constant', value: lower });
      } else {
        throw new Error(`Unknown identifier: ${ident}`);
      }
      continue;
    }

    // Parentheses
    if (ch === '(') {
      rawTokens.push({ type: 'lparen', value: '(' });
      i++;
      continue;
    }
    if (ch === ')') {
      rawTokens.push({ type: 'rparen', value: ')' });
      i++;
      continue;
    }

    // Postfix factorial operator !
    if (ch === '!') {
      rawTokens.push({ type: 'postfix', value: '!' });
      i++;
      continue;
    }

    // Operators: +, -, *, /, ^, %
    if (['+', '-', '*', '/', '^', '%', '√'].includes(ch)) {
      const prev = rawTokens[rawTokens.length - 1];
      const isUnary = !prev || prev.type === 'operator' || prev.type === 'lparen';

      if (ch === '-' && isUnary) {
        rawTokens.push({ type: 'operator', value: 'u-' });
        i++;
        continue;
      }
      if (ch === '+' && isUnary) {
        rawTokens.push({ type: 'operator', value: 'u+' });
        i++;
        continue;
      }

      rawTokens.push({ type: 'operator', value: ch });
      i++;
      continue;
    }

    throw new Error(`Unexpected character: ${ch}`);
  }

  // Insert implicit multiplication where standard:
  // e.g. 5pi -> 5 * pi, 2(3) -> 2 * (3), (2)(3) -> (2) * (3), 5sin(30) -> 5 * sin(30)
  const tokens: Token[] = [];
  for (let j = 0; j < rawTokens.length; j++) {
    const cur = rawTokens[j]!;
    if (j > 0) {
      const prev = rawTokens[j - 1]!;
      const prevCanMultiply =
        prev.type === 'number' ||
        prev.type === 'constant' ||
        prev.type === 'rparen' ||
        prev.type === 'postfix';

      const curNeedsMultiply =
        cur.type === 'function' ||
        cur.type === 'constant' ||
        cur.type === 'lparen' ||
        (prev.type === 'rparen' && cur.type === 'number') ||
        (prev.type === 'postfix' && cur.type === 'number');

      if (prevCanMultiply && curNeedsMultiply) {
        tokens.push({ type: 'operator', value: '*' });
      }
    }
    tokens.push(cur);
  }

  return tokens;
}

const PRECEDENCE: Record<string, number> = {
  '+': 1,
  '-': 1,
  '*': 2,
  '/': 2,
  '%': 2,
  '^': 3,
  '√': 3,
  'u-': 4,
  'u+': 4,
  '!': 5,
};

export function evaluateExpression(expr: string, angleMode: AngleMode = 'deg'): number {
  if (!expr || expr.trim() === '') return 0;
  const tokens = tokenize(expr);
  if (tokens.length === 0) return 0;

  // Shunting-Yard algorithm: convert infix tokens to RPN
  const outputQueue: Token[] = [];
  const operatorStack: Token[] = [];

  for (const token of tokens) {
    if (token.type === 'number' || token.type === 'constant') {
      outputQueue.push(token);
    } else if (token.type === 'postfix') {
      // Postfix operators have immediate precedence over operand already queued
      outputQueue.push(token);
    } else if (token.type === 'function') {
      operatorStack.push(token);
    } else if (token.type === 'operator') {
      const p1 = PRECEDENCE[token.value] ?? 0;
      const isRightAssoc = ['^', '√', 'u-', 'u+'].includes(token.value);

      while (operatorStack.length > 0) {
        const top = operatorStack[operatorStack.length - 1]!;
        if (top.type === 'operator') {
          const p2 = PRECEDENCE[top.value] ?? 0;
          if ((!isRightAssoc && p1 <= p2) || (isRightAssoc && p1 < p2)) {
            outputQueue.push(operatorStack.pop()!);
            continue;
          }
        } else if (top.type === 'function') {
          outputQueue.push(operatorStack.pop()!);
          continue;
        }
        break;
      }
      operatorStack.push(token);
    } else if (token.type === 'lparen') {
      operatorStack.push(token);
    } else if (token.type === 'rparen') {
      let foundLparen = false;
      while (operatorStack.length > 0) {
        const top = operatorStack.pop()!;
        if (top.type === 'lparen') {
          foundLparen = true;
          break;
        }
        outputQueue.push(top);
      }
      if (!foundLparen) {
        throw new Error('Mismatched parentheses');
      }
      if (
        operatorStack.length > 0 &&
        operatorStack[operatorStack.length - 1]!.type === 'function'
      ) {
        outputQueue.push(operatorStack.pop()!);
      }
    }
  }

  while (operatorStack.length > 0) {
    const top = operatorStack.pop()!;
    if (top.type === 'lparen' || top.type === 'rparen') {
      throw new Error('Mismatched parentheses');
    }
    outputQueue.push(top);
  }

  // Evaluate RPN
  const evalStack: number[] = [];

  for (const token of outputQueue) {
    if (token.type === 'number') {
      const val = parseFloat(token.value);
      if (Number.isNaN(val)) throw new Error(`Invalid number: ${token.value}`);
      evalStack.push(val);
    } else if (token.type === 'constant') {
      evalStack.push(CONSTANTS[token.value] ?? 0);
    } else if (token.type === 'postfix') {
      if (token.value === '!') {
        const a = evalStack.pop();
        if (a === undefined) throw new Error('Missing operand for factorial');
        evalStack.push(factorial(a));
      }
    } else if (token.type === 'operator') {
      if (token.value === 'u-') {
        const a = evalStack.pop();
        if (a === undefined) throw new Error('Missing operand for unary minus');
        evalStack.push(-a);
      } else if (token.value === 'u+') {
        const a = evalStack.pop();
        if (a === undefined) throw new Error('Missing operand for unary plus');
        evalStack.push(+a);
      } else {
        const b = evalStack.pop();
        const a = evalStack.pop();
        if (a === undefined || b === undefined) {
          throw new Error(`Missing operand for operator ${token.value}`);
        }
        switch (token.value) {
          case '+':
            evalStack.push(a + b);
            break;
          case '-':
            evalStack.push(a - b);
            break;
          case '*':
            evalStack.push(a * b);
            break;
          case '/':
            if (b === 0) throw new Error('Division by zero');
            evalStack.push(a / b);
            break;
          case '%':
            evalStack.push(a % b);
            break;
          case '^':
            evalStack.push(Math.pow(a, b));
            break;
          case '√':
            if (!Number.isInteger(a) || a === 0 || (b < 0 && a % 2 === 0)) {
              throw new Error('Root requires a nonzero integer index and a real result');
            }
            evalStack.push(Math.sign(b) * Math.pow(Math.abs(b), 1 / a));
            break;
          default:
            throw new Error(`Unknown operator: ${token.value}`);
        }
      }
    } else if (token.type === 'function') {
      const a = evalStack.pop();
      if (a === undefined) throw new Error(`Missing argument for function ${token.value}`);

      const toRad = (deg: number) => (deg * Math.PI) / 180;
      const toDeg = (rad: number) => (rad * 180) / Math.PI;

      switch (token.value) {
        case 'sin':
          evalStack.push(Math.sin(angleMode === 'deg' ? toRad(a) : a));
          break;
        case 'cos':
          evalStack.push(Math.cos(angleMode === 'deg' ? toRad(a) : a));
          break;
        case 'tan':
          evalStack.push(Math.tan(angleMode === 'deg' ? toRad(a) : a));
          break;
        case 'asin': {
          const res = Math.asin(a);
          evalStack.push(angleMode === 'deg' ? toDeg(res) : res);
          break;
        }
        case 'acos': {
          const res = Math.acos(a);
          evalStack.push(angleMode === 'deg' ? toDeg(res) : res);
          break;
        }
        case 'atan': {
          const res = Math.atan(a);
          evalStack.push(angleMode === 'deg' ? toDeg(res) : res);
          break;
        }
        case 'sinh':
          evalStack.push(Math.sinh(a));
          break;
        case 'cosh':
          evalStack.push(Math.cosh(a));
          break;
        case 'tanh':
          evalStack.push(Math.tanh(a));
          break;
        case 'ln':
          if (a <= 0) throw new Error('Invalid ln argument');
          evalStack.push(Math.log(a));
          break;
        case 'log':
          if (a <= 0) throw new Error('Invalid log argument');
          evalStack.push(Math.log10(a));
          break;
        case 'sqrt':
          if (a < 0) throw new Error('Invalid sqrt of negative number');
          evalStack.push(Math.sqrt(a));
          break;
        case 'cbrt':
          evalStack.push(Math.cbrt(a));
          break;
        case 'fact':
          evalStack.push(factorial(a));
          break;
        default:
          throw new Error(`Unknown function: ${token.value}`);
      }
    }
  }

  if (evalStack.length !== 1) {
    throw new Error('Malformed expression');
  }

  return evalStack[0]!;
}
