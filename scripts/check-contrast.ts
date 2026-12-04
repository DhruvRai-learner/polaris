/**
 * Evaluates WCAG 2.1 relative luminance and contrast ratio across all shipped
 * themes defined in src/styles/tokens.css and cross-checks THEME_REGISTRY swatches.
 */

import fs from 'node:fs';
import path from 'node:path';
import { SHIPPED_THEME_IDS, THEME_REGISTRY, type ShippedThemeId } from '../src/domain/themes';

const REQUIRED_COLOR_TOKENS = [
  '--paper',
  '--surface',
  '--sage',
  '--line',
  '--border-interactive',
  '--ink',
  '--muted',
  '--green',
  '--on-green',
  '--accent',
  '--on-accent',
  '--gold',
  '--gold-text',
  '--correct',
  '--correct-text',
  '--wrong',
  '--wrong-text',
  '--review',
  '--review-text',
  '--missed',
  '--missed-text',
  '--focus-ring-color',
] as const;

type ColorToken = (typeof REQUIRED_COLOR_TOKENS)[number];

interface ContrastPairSpec {
  label: string;
  fg: ColorToken;
  bg: ColorToken;
  min: number;
}

const CONTRAST_PAIR_SPECS: readonly ContrastPairSpec[] = [
  { label: 'ink on paper', fg: '--ink', bg: '--paper', min: 4.5 },
  { label: 'ink on surface', fg: '--ink', bg: '--surface', min: 4.5 },
  { label: 'ink on sage', fg: '--ink', bg: '--sage', min: 4.5 },
  { label: 'muted on paper', fg: '--muted', bg: '--paper', min: 4.5 },
  { label: 'muted on surface', fg: '--muted', bg: '--surface', min: 4.5 },
  { label: 'muted on sage', fg: '--muted', bg: '--sage', min: 4.5 },
  { label: 'on-accent on accent', fg: '--on-accent', bg: '--accent', min: 4.5 },
  { label: 'accent on paper', fg: '--accent', bg: '--paper', min: 4.5 },
  { label: 'accent on surface', fg: '--accent', bg: '--surface', min: 4.5 },
  { label: 'accent on sage', fg: '--accent', bg: '--sage', min: 4.5 },
  { label: 'gold-text on paper', fg: '--gold-text', bg: '--paper', min: 4.5 },
  { label: 'gold-text on surface', fg: '--gold-text', bg: '--surface', min: 4.5 },
  { label: 'gold-text on sage', fg: '--gold-text', bg: '--sage', min: 4.5 },
  { label: 'correct-text on paper', fg: '--correct-text', bg: '--paper', min: 4.5 },
  { label: 'correct-text on surface', fg: '--correct-text', bg: '--surface', min: 4.5 },
  { label: 'correct-text on sage', fg: '--correct-text', bg: '--sage', min: 4.5 },
  { label: 'wrong-text on paper', fg: '--wrong-text', bg: '--paper', min: 4.5 },
  { label: 'wrong-text on surface', fg: '--wrong-text', bg: '--surface', min: 4.5 },
  { label: 'wrong-text on sage', fg: '--wrong-text', bg: '--sage', min: 4.5 },
  { label: 'review-text on paper', fg: '--review-text', bg: '--paper', min: 4.5 },
  { label: 'review-text on surface', fg: '--review-text', bg: '--surface', min: 4.5 },
  { label: 'missed-text on paper', fg: '--missed-text', bg: '--paper', min: 4.5 },
  { label: 'missed-text on surface', fg: '--missed-text', bg: '--surface', min: 4.5 },
  { label: 'focus-ring on paper', fg: '--focus-ring-color', bg: '--paper', min: 3.0 },
  { label: 'focus-ring on surface', fg: '--focus-ring-color', bg: '--surface', min: 3.0 },
  { label: 'focus-ring on sage', fg: '--focus-ring-color', bg: '--sage', min: 3.0 },
  { label: 'border-interactive on paper', fg: '--border-interactive', bg: '--paper', min: 3.0 },
  { label: 'border-interactive on surface', fg: '--border-interactive', bg: '--surface', min: 3.0 },
];

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.substring(0, 2), 16) / 255;
  const g = parseInt(clean.substring(2, 4), 16) / 255;
  const b = parseInt(clean.substring(4, 6), 16) / 255;
  return [r, g, b];
}

function channelLuminance(val: number): number {
  return val <= 0.03928 ? val / 12.92 : Math.pow((val + 0.055) / 1.055, 2.4);
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex);
  return 0.2126 * channelLuminance(r) + 0.7152 * channelLuminance(g) + 0.0722 * channelLuminance(b);
}

export function contrastRatio(hex1: string, hex2: string): number {
  const lum1 = relativeLuminance(hex1);
  const lum2 = relativeLuminance(hex2);
  const lighter = Math.max(lum1, lum2);
  const darker = Math.min(lum1, lum2);
  return Math.round(((lighter + 0.05) / (darker + 0.05)) * 100) / 100;
}

function stripCssComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, '');
}

function parseDeclarations(blockBody: string): Record<string, string> {
  const vars: Record<string, string> = {};
  const regex = /(--[a-zA-Z0-9-]+)\s*:\s*([^;]+);/g;
  let match: RegExpExecArray | null = regex.exec(blockBody);
  while (match !== null) {
    const key = match[1]?.trim();
    const val = match[2]?.trim();
    if (key && val) {
      vars[key] = val;
    }
    match = regex.exec(blockBody);
  }
  return vars;
}

function resolveCssVar(
  token: string,
  vars: Record<string, string>,
  seen = new Set<string>(),
): string | null {
  if (seen.has(token)) return null;
  const raw = vars[token];
  if (!raw) return null;
  if (/^#[0-9a-fA-F]{6}$/.test(raw)) {
    return raw.toLowerCase();
  }
  const varMatch = /^var\(\s*(--[a-zA-Z0-9-]+)\s*\)$/.exec(raw);
  if (!varMatch || !varMatch[1]) return null;
  const nextSeen = new Set(seen);
  nextSeen.add(token);
  return resolveCssVar(varMatch[1], vars, nextSeen);
}

export function parseThemeTokensFromCss(cssContent: string): Record<ShippedThemeId, Record<ColorToken, string>> {
  const cleanCss = stripCssComments(cssContent);
  const rawThemeBlocks = new Map<string, Record<string, string>>();

  const blockRegex = /([^{}]+)\{([^{}]*)\}/g;
  let match: RegExpExecArray | null = blockRegex.exec(cleanCss);
  while (match !== null) {
    const selectorGroup = match[1]?.trim() ?? '';
    const body = match[2] ?? '';
    const decls = parseDeclarations(body);
    if (Object.keys(decls).length > 0) {
      const selectors = selectorGroup.split(',').map((s) => s.trim());
      for (const sel of selectors) {
        if (sel === ':root' || sel === '[data-theme="light"]') {
          const prev = rawThemeBlocks.get('light') ?? {};
          rawThemeBlocks.set('light', { ...prev, ...decls });
        } else {
          const themeMatch = /^\[data-theme="([a-z0-9-]+)"\]$/.exec(sel);
          if (themeMatch && themeMatch[1]) {
            const prev = rawThemeBlocks.get(themeMatch[1]) ?? {};
            rawThemeBlocks.set(themeMatch[1], { ...prev, ...decls });
          }
        }
      }
    }
    match = blockRegex.exec(cleanCss);
  }

  const rootVars = rawThemeBlocks.get('light') ?? {};
  const resolved = {} as Record<ShippedThemeId, Record<ColorToken, string>>;

  for (const themeId of SHIPPED_THEME_IDS) {
    const themeSpecific = rawThemeBlocks.get(themeId);
    if (!themeSpecific) {
      throw new Error(`Missing [data-theme="${themeId}"] block in src/styles/tokens.css`);
    }
    const mergedVars: Record<string, string> = {
      ...rootVars,
      ...themeSpecific,
    };
    const tokenMap = {} as Record<ColorToken, string>;
    for (const token of REQUIRED_COLOR_TOKENS) {
      const hex = resolveCssVar(token, mergedVars);
      if (!hex) {
        throw new Error(`Theme "${themeId}" token "${token}" did not resolve to a 6-digit hex color`);
      }
      tokenMap[token] = hex;
    }
    resolved[themeId] = tokenMap;
  }

  return resolved;
}

export function runContrastCheck(): {
  pass: boolean;
  results: { pair: string; ratio: number; required: number; pass: boolean }[];
} {
  const tokensPath = path.resolve(process.cwd(), 'src/styles/tokens.css');
  const cssContent = fs.readFileSync(tokensPath, 'utf8');
  const themeTokens = parseThemeTokensFromCss(cssContent);

  const results: { pair: string; ratio: number; required: number; pass: boolean }[] = [];
  let allPass = true;

  // Cross-check THEME_REGISTRY swatches against parsed tokens.css
  for (const meta of THEME_REGISTRY) {
    const tokens = themeTokens[meta.id];
    for (const swatch of meta.swatches) {
      const cssHex = tokens[swatch.token];
      const registryHex = swatch.hex.toLowerCase();
      const match = cssHex === registryHex;
      if (!match) {
        allPass = false;
        results.push({
          pair: `${meta.id}: registry swatch ${swatch.token} (${registryHex}) matches tokens.css (${cssHex})`,
          ratio: 0,
          required: 1,
          pass: false,
        });
      }
    }
  }

  // Evaluate 28 WCAG 2.1 contrast pairs for every shipped theme (8 x 28 = 224)
  for (const themeId of SHIPPED_THEME_IDS) {
    const tokens = themeTokens[themeId];
    for (const spec of CONTRAST_PAIR_SPECS) {
      const fg = tokens[spec.fg];
      const bg = tokens[spec.bg];
      const ratio = contrastRatio(fg, bg);
      const pass = ratio >= spec.min;
      if (!pass) allPass = false;
      results.push({
        pair: `${themeId}: ${spec.label}`,
        ratio,
        required: spec.min,
        pass,
      });
    }
  }

  return { pass: allPass, results };
}

if (process.argv[1]?.endsWith('check-contrast.ts')) {
  console.log('Running WCAG 2.1 color contrast checks for all 8 Style Atlas themes...\n');
  const { pass, results } = runContrastCheck();

  for (const r of results) {
    const symbol = r.pass ? '✓' : '✗';
    console.log(`${symbol} ${r.pair.padEnd(46)} -> ${r.ratio}:1 (required: ${r.required}:1)`);
  }

  console.log(`\nTotal checks evaluated: ${results.length}`);
  if (pass) {
    console.log('All token contrast checks passed WCAG AA requirements across all 8 themes.');
    process.exit(0);
  } else {
    console.error('Some contrast checks failed.');
    process.exit(1);
  }
}
