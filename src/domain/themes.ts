import type { LayoutMode, ThemeCategory, UserTheme } from './types';

export type ShippedThemeId = Exclude<UserTheme, 'system'>;

export const LAYOUT_MODES = ['hairline', 'card'] as const satisfies readonly LayoutMode[];

export function isValidLayoutMode(value: unknown): value is LayoutMode {
  return value === 'hairline' || value === 'card';
}

export const SHIPPED_THEME_IDS = [
  'light',
  'dark',
  'swiss-tear-sheet',
  'bipolar-monochrome',
  'carbon-obsidian',
  'vintage-engineering',
  'editorial-ivory',
  'fountain-pen',
] as const satisfies readonly ShippedThemeId[];

export const USER_THEMES = [
  'system',
  ...SHIPPED_THEME_IDS,
] as const satisfies readonly [UserTheme, ...UserTheme[]];

export type ThemeSwatchRole = 'paper' | 'surface' | 'accent' | 'gold';

export interface ThemeSwatch {
  role: ThemeSwatchRole;
  label: string;
  token: '--paper' | '--surface' | '--accent' | '--gold';
  hex: string;
}

export interface ThemeMetadata {
  id: ShippedThemeId;
  displayName: string;
  accessibleName: string;
  category: ThemeCategory;
  description: string;
  fontPairing: 'Cormorant Garamond / Manrope' | 'Manrope';
  layoutStyle: string;
  swatches: readonly [ThemeSwatch, ThemeSwatch, ThemeSwatch, ThemeSwatch];
}

export const THEME_REGISTRY: readonly ThemeMetadata[] = [
  {
    id: 'light',
    displayName: 'Polaris Light',
    accessibleName: 'Light (Warm Cream Paper)',
    category: 'light',
    description: 'Warm cream paper with forest green accent for long study sessions.',
    fontPairing: 'Cormorant Garamond / Manrope',
    layoutStyle: 'Editorial warm paper',
    swatches: [
      { role: 'paper', label: 'Paper', token: '--paper', hex: '#f8f5ec' },
      { role: 'surface', label: 'Surface', token: '--surface', hex: '#fffdf7' },
      { role: 'accent', label: 'Accent', token: '--accent', hex: '#07553f' },
      { role: 'gold', label: 'Gold', token: '--gold', hex: '#efc56d' },
    ],
  },
  {
    id: 'dark',
    displayName: 'Polaris Dark',
    accessibleName: 'Dark (Forest Warm Dark)',
    category: 'dark',
    description: 'Deep forest green with ivory text and gold accents for evening study.',
    fontPairing: 'Cormorant Garamond / Manrope',
    layoutStyle: 'Deep forest',
    swatches: [
      { role: 'paper', label: 'Paper', token: '--paper', hex: '#003d31' },
      { role: 'surface', label: 'Surface', token: '--surface', hex: '#10382e' },
      { role: 'accent', label: 'Accent', token: '--accent', hex: '#efc56d' },
      { role: 'gold', label: 'Gold', token: '--gold', hex: '#efc56d' },
    ],
  },
  {
    id: 'swiss-tear-sheet',
    displayName: 'Swiss Tear-Sheet',
    accessibleName: 'Swiss Tear-Sheet',
    category: 'light',
    description: 'Crisp off-white technical sheet with high-contrast vermilion emphasis.',
    fontPairing: 'Manrope',
    layoutStyle: 'Swiss hairline grid',
    swatches: [
      { role: 'paper', label: 'Paper', token: '--paper', hex: '#f7f7f5' },
      { role: 'surface', label: 'Surface', token: '--surface', hex: '#ffffff' },
      { role: 'accent', label: 'Accent', token: '--accent', hex: '#b91c1c' },
      { role: 'gold', label: 'Gold', token: '--gold', hex: '#c48a1a' },
    ],
  },
  {
    id: 'bipolar-monochrome',
    displayName: 'Bipolar Monochrome',
    accessibleName: 'Bipolar Monochrome',
    category: 'light',
    description: 'Stark ink-on-paper monochrome with brass highlights for distraction-free focus.',
    fontPairing: 'Manrope',
    layoutStyle: 'High-contrast monochrome',
    swatches: [
      { role: 'paper', label: 'Paper', token: '--paper', hex: '#fafafa' },
      { role: 'surface', label: 'Surface', token: '--surface', hex: '#ffffff' },
      { role: 'accent', label: 'Accent', token: '--accent', hex: '#171717' },
      { role: 'gold', label: 'Gold', token: '--gold', hex: '#a38246' },
    ],
  },
  {
    id: 'carbon-obsidian',
    displayName: 'Carbon Obsidian',
    accessibleName: 'Carbon Obsidian',
    category: 'dark',
    description: 'Deep charcoal engineering desk with warm amber accent for night work.',
    fontPairing: 'Manrope',
    layoutStyle: 'Technical dark sheet',
    swatches: [
      { role: 'paper', label: 'Paper', token: '--paper', hex: '#111315' },
      { role: 'surface', label: 'Surface', token: '--surface', hex: '#191c20' },
      { role: 'accent', label: 'Accent', token: '--accent', hex: '#e0a952' },
      { role: 'gold', label: 'Gold', token: '--gold', hex: '#d4b475' },
    ],
  },
  {
    id: 'vintage-engineering',
    displayName: 'Vintage Engineering Atlas',
    accessibleName: 'Vintage Engineering Atlas',
    category: 'study',
    description: 'Archival buff paper and drafting teal tuned for formulas and circuit diagrams.',
    fontPairing: 'Cormorant Garamond / Manrope',
    layoutStyle: 'Archival engineering folio',
    swatches: [
      { role: 'paper', label: 'Paper', token: '--paper', hex: '#efe8d6' },
      { role: 'surface', label: 'Surface', token: '--surface', hex: '#faf6eb' },
      { role: 'accent', label: 'Accent', token: '--accent', hex: '#1e5650' },
      { role: 'gold', label: 'Gold', token: '--gold', hex: '#c4954b' },
    ],
  },
  {
    id: 'editorial-ivory',
    displayName: 'Editorial Ivory & Burgundy',
    accessibleName: 'Editorial Ivory & Burgundy',
    category: 'study',
    description: 'Bookish ivory folio with deep burgundy ink for theorem synthesis and recall.',
    fontPairing: 'Cormorant Garamond / Manrope',
    layoutStyle: 'Editorial serif folio',
    swatches: [
      { role: 'paper', label: 'Paper', token: '--paper', hex: '#f6f1e7' },
      { role: 'surface', label: 'Surface', token: '--surface', hex: '#fffdf8' },
      { role: 'accent', label: 'Accent', token: '--accent', hex: '#7a1f2b' },
      { role: 'gold', label: 'Gold', token: '--gold', hex: '#c59b52' },
    ],
  },
  {
    id: 'fountain-pen',
    displayName: 'Fountain-Pen Notebook',
    accessibleName: 'Fountain-Pen Notebook',
    category: 'study',
    description: 'Natural parchment paper with sepia-ink contrast for structured note taking.',
    fontPairing: 'Cormorant Garamond / Manrope',
    layoutStyle: 'Ruled notebook folio',
    swatches: [
      { role: 'paper', label: 'Paper', token: '--paper', hex: '#f2efe8' },
      { role: 'surface', label: 'Surface', token: '--surface', hex: '#fcfbf7' },
      { role: 'accent', label: 'Accent', token: '--accent', hex: '#6e3b1e' },
      { role: 'gold', label: 'Gold', token: '--gold', hex: '#c29855' },
    ],
  },
] as const;

export const THEME_BY_ID: Record<ShippedThemeId, ThemeMetadata> = {
  light: THEME_REGISTRY[0]!,
  dark: THEME_REGISTRY[1]!,
  'swiss-tear-sheet': THEME_REGISTRY[2]!,
  'bipolar-monochrome': THEME_REGISTRY[3]!,
  'carbon-obsidian': THEME_REGISTRY[4]!,
  'vintage-engineering': THEME_REGISTRY[5]!,
  'editorial-ivory': THEME_REGISTRY[6]!,
  'fountain-pen': THEME_REGISTRY[7]!,
};

const VALID_THEME_SET = new Set<string>(USER_THEMES);

export function isValidUserTheme(value: unknown): value is UserTheme {
  return typeof value === 'string' && VALID_THEME_SET.has(value);
}

export function resolveTheme(
  theme: UserTheme,
  prefersDark: boolean,
): { themeId: ShippedThemeId; category: ThemeCategory } {
  const themeId: ShippedThemeId =
    theme === 'system' ? (prefersDark ? 'dark' : 'light') : theme;
  return {
    themeId,
    category: THEME_BY_ID[themeId].category,
  };
}
