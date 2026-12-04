import { describe, expect, it } from 'vitest';
import {
  LAYOUT_MODES,
  SHIPPED_THEME_IDS,
  THEME_BY_ID,
  THEME_REGISTRY,
  USER_THEMES,
  isValidLayoutMode,
  isValidUserTheme,
  resolveTheme,
} from '@/domain/themes';

describe('Style Atlas Theme Registry (M2)', () => {
  it('defines 8 shipped themes and 9 UserTheme options including system', () => {
    expect(SHIPPED_THEME_IDS).toHaveLength(8);
    expect(USER_THEMES).toHaveLength(9);
    expect(USER_THEMES[0]).toBe('system');
    expect(THEME_REGISTRY).toHaveLength(8);
    expect(LAYOUT_MODES).toEqual(['hairline', 'card']);
  });

  it('validates user themes and layout modes strictly', () => {
    for (const id of USER_THEMES) {
      expect(isValidUserTheme(id)).toBe(true);
    }
    expect(isValidUserTheme('neon-purple')).toBe(false);
    expect(isValidUserTheme('')).toBe(false);
    expect(isValidUserTheme(null)).toBe(false);

    expect(isValidLayoutMode('hairline')).toBe(true);
    expect(isValidLayoutMode('card')).toBe(true);
    expect(isValidLayoutMode('grid')).toBe(false);
    expect(isValidLayoutMode(undefined)).toBe(false);
  });

  it('resolves system theme against prefersDark and concrete themes to their category', () => {
    expect(resolveTheme('system', false)).toEqual({ themeId: 'light', category: 'light' });
    expect(resolveTheme('system', true)).toEqual({ themeId: 'dark', category: 'dark' });

    for (const meta of THEME_REGISTRY) {
      expect(resolveTheme(meta.id, false)).toEqual({
        themeId: meta.id,
        category: meta.category,
      });
      expect(resolveTheme(meta.id, true)).toEqual({
        themeId: meta.id,
        category: meta.category,
      });
    }
  });

  it('preserves Polaris Light/Dark accessible names and defines 4 valid swatches per theme', () => {
    expect(THEME_BY_ID.light.accessibleName).toBe('Light (Warm Cream Paper)');
    expect(THEME_BY_ID.dark.accessibleName).toBe('Dark (Forest Warm Dark)');

    for (const meta of THEME_REGISTRY) {
      expect(meta.swatches).toHaveLength(4);
      const roles = meta.swatches.map((s) => s.role);
      expect(roles).toEqual(['paper', 'surface', 'accent', 'gold']);
      for (const swatch of meta.swatches) {
        expect(swatch.hex).toMatch(/^#[0-9a-f]{6}$/i);
      }
    }
  });
});
