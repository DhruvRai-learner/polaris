/**
 * Evaluates WCAG 2.1 relative luminance and contrast ratio between foreground and background hex colors.
 */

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

export function runContrastCheck(): { pass: boolean; results: { pair: string; ratio: number; required: number; pass: boolean }[] } {
  const lightPairs = [
    { name: 'Light: ink on paper', fg: '#283e35', bg: '#f3f1e9', min: 4.5 },
    { name: 'Light: ink on surface', fg: '#283e35', bg: '#fffef9', min: 4.5 },
    { name: 'Light: muted on paper', fg: '#5b6358', bg: '#f3f1e9', min: 4.5 },
    { name: 'Light: muted on surface', fg: '#5b6358', bg: '#fffef9', min: 4.5 },
    { name: 'Light: muted on sage', fg: '#5b6358', bg: '#e4e9dc', min: 4.5 },
    { name: 'Light: green on paper', fg: '#284f42', bg: '#f3f1e9', min: 4.5 },
    { name: 'Light: on-green on green', fg: '#fffef9', bg: '#284f42', min: 4.5 },
    { name: 'Light: gold-text on paper', fg: '#7a5a1e', bg: '#f3f1e9', min: 4.5 },
    { name: 'Light: correct-text on paper', fg: '#1c6b3b', bg: '#f3f1e9', min: 4.5 },
    { name: 'Light: wrong-text on paper', fg: '#a8231f', bg: '#f3f1e9', min: 4.5 },
    { name: 'Light: review-text on paper', fg: '#8a4b08', bg: '#f3f1e9', min: 4.5 },
    { name: 'Light: missed-text on paper', fg: '#8f4a3d', bg: '#f3f1e9', min: 4.5 },
  ];

  const darkPairs = [
    { name: 'Dark: text on bg', fg: '#ece9dc', bg: '#121a16', min: 4.5 },
    { name: 'Dark: text on surface', fg: '#ece9dc', bg: '#1a2520', min: 4.5 },
    { name: 'Dark: muted on bg', fg: '#a4ab9b', bg: '#121a16', min: 4.5 },
    { name: 'Dark: accent-green on bg', fg: '#a9c79b', bg: '#121a16', min: 4.5 },
    { name: 'Dark: text on accent-green button', fg: '#121a16', bg: '#a9c79b', min: 4.5 },
    { name: 'Dark: gold on bg', fg: '#d9b877', bg: '#121a16', min: 4.5 },
    { name: 'Dark: correct on bg', fg: '#6fd08c', bg: '#121a16', min: 4.5 },
    { name: 'Dark: wrong on bg', fg: '#f08a80', bg: '#121a16', min: 4.5 },
    { name: 'Dark: review on bg', fg: '#e7b45f', bg: '#121a16', min: 4.5 },
    { name: 'Dark: missed on bg', fg: '#e0a091', bg: '#121a16', min: 4.5 },
  ];

  const allPairs = [...lightPairs, ...darkPairs];
  let allPass = true;
  const results = allPairs.map((p) => {
    const ratio = contrastRatio(p.fg, p.bg);
    const pass = ratio >= p.min;
    if (!pass) allPass = false;
    return { pair: p.name, ratio, required: p.min, pass };
  });

  return { pass: allPass, results };
}

if (process.argv[1]?.endsWith('check-contrast.ts')) {
  console.log('Running WCAG 2.1 color contrast checks for design system tokens...\n');
  const { pass, results } = runContrastCheck();

  for (const r of results) {
    const symbol = r.pass ? '✓' : '✗';
    console.log(`${symbol} ${r.pair.padEnd(36)} -> ${r.ratio}:1 (required: ${r.required}:1)`);
  }

  if (pass) {
    console.log('\nAll token contrast checks passed WCAG AA requirements.');
    process.exit(0);
  } else {
    console.error('\nSome contrast checks failed.');
    process.exit(1);
  }
}
