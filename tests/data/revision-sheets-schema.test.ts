import fs from 'fs';
import os from 'os';
import path from 'path';
import katex from 'katex';
import { describe, expect, it } from 'vitest';
import { RevisionSheetSchema, SyllabusSchema } from '@/data/content/schemas';
import { ALLOWED_SVG_CLASSES, REVISION_SHEET_ORDER } from '@/domain/revision-sheets';
import { validateAllContent } from '../../scripts/validate-content';

const CONTENT_ROOT = path.resolve(process.cwd(), 'content');
const SHEETS_DIR = path.join(CONTENT_ROOT, 'revision-sheets');
const SYLLABUS_PATH = path.join(CONTENT_ROOT, 'syllabus', 'gate-ece.json');

const DISALLOWED_HTML_RE =
  /<\s*\/?(?:sub|sup|code|span|script|div|p|strong|em|a|table|thead|tbody|tr|th|td|svg|math|semantics|mrow|annotation|link|style|iframe|img|br|h[1-6])\b/i;
const DISALLOWED_CDN_RE = /(?:fonts\.googleapis\.com|fonts\.gstatic\.com|dangerouslySetInnerHTML|javascript:)/i;
const EM_DASH = '—';
const EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B50}\u{FE0F}]/u;
const BANNED_WORD_RES = ['seamless', 'powerful', 'effortless', 'revolutionary', 'cutting-edge'].map(
  (w) => new RegExp(`\\b${w}\\b`, 'i'),
);

function extractInlineAndDisplayMath(text: string): { display: string[]; inline: string[] } {
  const display: string[] = [];
  const inline: string[] = [];

  let i = 0;
  while (i < text.length) {
    if (text[i] === '$' && text[i - 1] !== '\\') {
      if (text[i + 1] === '$') {
        const end = text.indexOf('$$', i + 2);
        expect(end, `Unclosed $$ in: ${text}`).toBeGreaterThan(i + 1);
        display.push(text.slice(i + 2, end).trim());
        i = end + 2;
        continue;
      }
      const end = text.indexOf('$', i + 1);
      expect(end, `Unclosed $ in: ${text}`).toBeGreaterThan(i);
      inline.push(text.slice(i + 1, end).trim());
      i = end + 1;
      continue;
    }
    i += 1;
  }

  return { display, inline };
}

function assertCleanMathText(text: string, label: string): number {
  expect(text, `Em dash in ${label}`).not.toContain(EM_DASH);
  expect(EMOJI_RE.test(text), `Emoji in ${label}`).toBe(false);
  expect(DISALLOWED_HTML_RE.test(text), `Disallowed HTML tag in ${label}: ${text}`).toBe(false);
  expect(DISALLOWED_CDN_RE.test(text), `Disallowed CDN/script in ${label}: ${text}`).toBe(false);
  for (const wordRe of BANNED_WORD_RES) {
    expect(wordRe.test(text), `Banned word in ${label}: ${text}`).toBe(false);
  }

  const { display, inline } = extractInlineAndDisplayMath(text);
  let renderedCount = 0;

  for (const expr of display) {
    expect(expr.length).toBeGreaterThan(0);
    const html = katex.renderToString(expr, { displayMode: true, throwOnError: true });
    expect(html.length).toBeGreaterThan(0);
    renderedCount += 1;
  }
  for (const expr of inline) {
    expect(expr.length).toBeGreaterThan(0);
    const html = katex.renderToString(expr, { displayMode: false, throwOnError: true });
    expect(html.length).toBeGreaterThan(0);
    renderedCount += 1;
  }

  return renderedCount;
}

describe('Revision Sheets Schema, Sanitization & KaTeX Compilation (M4.5)', () => {
  it('validates all 6 sheets with exact counts, syllabus links, SVG classes, and KaTeX expressions', () => {
    const syllabus = SyllabusSchema.parse(JSON.parse(fs.readFileSync(SYLLABUS_PATH, 'utf8')));
    const subjectIds = new Set(syllabus.subjects.map((s) => s.id));
    const topicIds = new Set(syllabus.topics.map((t) => t.id));
    const allowedSvgClassSet = new Set<string>(ALLOWED_SVG_CLASSES);

    const files = fs.readdirSync(SHEETS_DIR).filter((f) => f.endsWith('.json'));
    expect(files).toHaveLength(6);

    let totalDiagrams = 0;
    let totalTables = 0;
    let totalTraps = 0;
    let totalRecallItems = 0;
    let totalLatexExpressions = 0;

    for (const sheetId of REVISION_SHEET_ORDER) {
      const filePath = path.join(SHEETS_DIR, `${sheetId}.json`);
      expect(fs.existsSync(filePath)).toBe(true);

      const raw = fs.readFileSync(filePath, 'utf8');
      expect(DISALLOWED_CDN_RE.test(raw)).toBe(false);

      const parsed = RevisionSheetSchema.safeParse(JSON.parse(raw));
      expect(parsed.success, `Schema failed for ${sheetId}`).toBe(true);
      if (!parsed.success) continue;

      const sheet = parsed.data;
      expect(sheet.id).toBe(sheetId);
      expect(subjectIds.has(sheet.subjectId)).toBe(true);
      for (const tid of sheet.relatedTopicIds) {
        expect(topicIds.has(tid)).toBe(true);
      }

      totalDiagrams += sheet.diagrams.length;
      totalTables += sheet.tables.length;
      totalTraps += sheet.traps.length;
      totalRecallItems += sheet.recallItems.length;

      totalLatexExpressions += assertCleanMathText(sheet.title, `${sheetId}.title`);
      totalLatexExpressions += assertCleanMathText(sheet.heroHeadline, `${sheetId}.heroHeadline`);
      totalLatexExpressions += assertCleanMathText(sheet.lede, `${sheetId}.lede`);
      totalLatexExpressions += assertCleanMathText(sheet.mentalModel, `${sheetId}.mentalModel`);

      sheet.specStrip.forEach((item, idx) => {
        totalLatexExpressions += assertCleanMathText(item.content, `${sheetId}.specStrip[${idx}]`);
      });

      for (const sec of sheet.sections) {
        totalLatexExpressions += assertCleanMathText(sec.tocLabel, `${sheetId}.${sec.id}.tocLabel`);
        totalLatexExpressions += assertCleanMathText(sec.heading, `${sheetId}.${sec.id}.heading`);
        sec.blocks.forEach((block, bi) => {
          if (block.kind === 'equations') {
            block.lines.forEach((line, li) => {
              expect(DISALLOWED_HTML_RE.test(line)).toBe(false);
              const html = katex.renderToString(line, { displayMode: true, throwOnError: true });
              expect(html.length).toBeGreaterThan(0);
              totalLatexExpressions += 1;
              expect(line.trim().length, `${sheetId}.${sec.id}.blocks[${bi}].lines[${li}]`).toBeGreaterThan(0);
            });
          } else {
            totalLatexExpressions += assertCleanMathText(
              block.content,
              `${sheetId}.${sec.id}.blocks[${bi}]`,
            );
          }
        });
      }

      for (const diag of sheet.diagrams) {
        expect(diag.viewBox).toBe('0 0 700 360');
        totalLatexExpressions += assertCleanMathText(diag.headline, `${sheetId}.${diag.id}.headline`);
        totalLatexExpressions += assertCleanMathText(diag.title, `${sheetId}.${diag.id}.title`);
        totalLatexExpressions += assertCleanMathText(diag.desc, `${sheetId}.${diag.id}.desc`);
        totalLatexExpressions += assertCleanMathText(diag.caption, `${sheetId}.${diag.id}.caption`);

        for (const marker of diag.markers) {
          expect(allowedSvgClassSet.has(marker.className)).toBe(true);
        }
        for (const el of diag.elements) {
          if (el.className) {
            for (const token of el.className.split(/\s+/)) {
              expect(allowedSvgClassSet.has(token), `Disallowed SVG class "${token}"`).toBe(true);
            }
          }
          if (el.tag === 'text') {
            for (const run of el.runs) {
              assertCleanMathText(run.text, `${sheetId}.${diag.id}.text`);
            }
          }
        }
      }

      for (const table of sheet.tables) {
        totalLatexExpressions += assertCleanMathText(table.heading, `${sheetId}.table.heading`);
        table.headers.forEach((hdr) => {
          totalLatexExpressions += assertCleanMathText(hdr, `${sheetId}.table.header`);
        });
        table.rows.forEach((row) => {
          totalLatexExpressions += assertCleanMathText(row.rowHeader, `${sheetId}.table.rowHeader`);
          row.cells.forEach((cell) => {
            totalLatexExpressions += assertCleanMathText(cell.content, `${sheetId}.table.cell`);
          });
        });
      }

      for (const trap of sheet.traps) {
        totalLatexExpressions += assertCleanMathText(trap.title, `${sheetId}.trap.title`);
        totalLatexExpressions += assertCleanMathText(trap.body, `${sheetId}.trap.body`);
      }

      sheet.recallItems.forEach((item, idx) => {
        expect(item.number).toBe(idx + 1);
        totalLatexExpressions += assertCleanMathText(item.question, `${sheetId}.recall[${idx}].q`);
        totalLatexExpressions += assertCleanMathText(item.answer, `${sheetId}.recall[${idx}].a`);
        totalLatexExpressions += assertCleanMathText(item.working, `${sheetId}.recall[${idx}].w`);
      });

      if (sheetId === 'linear-algebra') {
        expect(sheet.diagrams[0]?.markers.map((m) => m.id)).toEqual(['mc', 'mi']);
      }
    }

    expect(totalDiagrams).toBe(12);
    expect(totalTables).toBe(18);
    expect(totalTraps).toBe(48);
    expect(totalRecallItems).toBe(24);
    expect(totalLatexExpressions).toBeGreaterThanOrEqual(546);
  });

  it('passes validateAllContent on the repository content root and rejects HTML/CDN injections', () => {
    const res = validateAllContent(CONTENT_ROOT);
    expect(res.valid, res.errors.join('\n')).toBe(true);
    expect(res.stats.revisionSheetsCount).toBe(6);

    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'polaris-sheet-validate-'));
    fs.mkdirSync(path.join(tmpRoot, 'revision-sheets'), { recursive: true });
    try {
      const validRaw = fs.readFileSync(path.join(SHEETS_DIR, 'linear-algebra.json'), 'utf8');
      const mutated = JSON.parse(validRaw) as { traps: { title: string; body: string }[] };
      mutated.traps[0]!.body = 'Injected <sub>k</sub> and fonts.googleapis.com link';
      fs.writeFileSync(
        path.join(tmpRoot, 'revision-sheets', 'linear-algebra.json'),
        JSON.stringify(mutated),
      );

      const invalidRes = validateAllContent(tmpRoot);
      expect(invalidRes.valid).toBe(false);
      expect(invalidRes.errors.some((e) => e.includes('[HTML Tag Error]'))).toBe(true);
      expect(invalidRes.errors.some((e) => e.includes('[CDN/Script Error]'))).toBe(true);
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });
});
