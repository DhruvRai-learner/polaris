import fs from 'node:fs';
import path from 'node:path';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getRevisionSheets } from '@/data/content/loader';
import { storageAdapter } from '@/data/storage/storage-adapter';
import { REVISION_SHEET_ORDER } from '@/domain/revision-sheets';
import { RevisionSheetsView } from '@/features/sheets/RevisionSheetsView';
import { SheetDiagramFigure } from '@/features/sheets/SheetDiagrams';
import { PolarisMotionProvider } from '@/ui/motion';

function renderSheetsRoute(initialEntry = '/sheets') {
  return render(
    <PolarisMotionProvider>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/sheets" element={<RevisionSheetsView />} />
          <Route path="/sheets/:sheetId" element={<RevisionSheetsView />} />
        </Routes>
      </MemoryRouter>
    </PolarisMotionProvider>,
  );
}

describe('RevisionSheetsView & SheetDiagrams (M4.5)', () => {
  const allSheets = getRevisionSheets();

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('defaults /sheets to Linear Algebra and marks its selector link active', () => {
    renderSheetsRoute('/sheets');

    const selectorNav = screen.getByRole('navigation', { name: 'Revision sheets' });
    const links = within(selectorNav).getAllByRole('link');
    expect(links).toHaveLength(6);

    const activeLink = within(selectorNav).getByRole('link', { name: 'Linear Algebra' });
    expect(activeLink).toHaveAttribute('aria-current', 'page');

    expect(
      screen.getByRole('heading', {
        level: 1,
        name: /Recognise the pattern and the determinant, rank and eigenvalues come free\./i,
      }),
    ).toBeInTheDocument();
  });

  it('supports ?sheet= search parameter on /sheets', () => {
    renderSheetsRoute('/sheets?sheet=complex-variables');

    const selectorNav = screen.getByRole('navigation', { name: 'Revision sheets' });
    expect(
      within(selectorNav).getByRole('link', { name: 'Complex Variables' }),
    ).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      /Cauchy–Riemann test/i,
    );
  });

  it('updates a sheet’s lecture bar when its linked topic progress changes', () => {
    renderSheetsRoute();
    const sheet = screen.getByRole('link', { name: 'Linear Algebra' });
    const bar = within(sheet).getByRole('progressbar');
    act(() => { storageAdapter.updateProgress('eng-math-linear-algebra', { lecturesDone: 2 }); });
    expect(bar).toHaveAttribute('value', '2');
    expect(sheet).toHaveAccessibleDescription(/2 \/ \d+ topic lectures/);
  });

  it('renders an accessible empty StateBlock fallback for an unknown :sheetId and navigates back to /sheets', () => {
    renderSheetsRoute('/sheets/non-existent-sheet');

    expect(screen.getByRole('status')).toHaveTextContent(/Revision sheet not found/i);
    const backButton = screen.getByRole('button', {
      name: /Open Linear Algebra sheet/i,
    });
    fireEvent.click(backButton);

    const selectorNav = screen.getByRole('navigation', { name: 'Revision sheets' });
    expect(
      within(selectorNav).getByRole('link', { name: 'Linear Algebra' }),
    ).toHaveAttribute('aria-current', 'page');
  });

  it('switches sheets via the Sheet Selector nav links', () => {
    renderSheetsRoute('/sheets/linear-algebra');

    const selectorNav = screen.getByRole('navigation', { name: 'Revision sheets' });
    fireEvent.click(
      within(selectorNav).getByRole('link', { name: 'Numerical Methods' }),
    );

    expect(
      within(selectorNav).getByRole('link', { name: 'Numerical Methods' }),
    ).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      /three families of formulas/i,
    );
  });

  it.each(REVISION_SHEET_ORDER)(
    'renders full 12-col Swiss Tear-Sheet anatomy for /sheets/%s',
    (sheetId) => {
      const sheet = allSheets.find((s) => s.id === sheetId)!;
      const { container } = renderSheetsRoute(`/sheets/${sheetId}`);

      // Hero, lede, mental model
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
        sheet.heroHeadline,
      );
      expect(container.querySelector('.sheet-lede')).not.toBeNull();
      expect(
        screen.getByRole('heading', { level: 2, name: 'Core mental model' }),
      ).toBeInTheDocument();

      // 4-column spec strip
      const stripCells = container.querySelectorAll('.sheet-strip-cell');
      expect(stripCells).toHaveLength(4);
      expect(
        Array.from(container.querySelectorAll('.sheet-k')).map((n) => n.textContent),
      ).toEqual([
        'Key formula',
        'Units and dimensions',
        'Typical GATE weight',
        '#1 common mistake',
      ]);

      // KaTeX math rendering present
      expect(container.querySelectorAll('.katex').length).toBeGreaterThan(0);

      // ToC links cover all content sections + 4 fixed anchors
      const tocNav = screen.getByRole('navigation', { name: 'On this page' });
      const tocLinks = within(tocNav).getAllByRole('link');
      expect(tocLinks).toHaveLength(sheet.sections.length + 4);

      // 2 SVG diagrams with <title>, <desc>, <figcaption>, and keyboard-scrollable region
      const figures = container.querySelectorAll('figure.sheet-fig');
      expect(figures).toHaveLength(2);
      sheet.diagrams.forEach((diag, idx) => {
        const fig = figures[idx]!;
        const scrollRegion = within(fig as HTMLElement).getByRole('region', {
          name: diag.title,
        });
        expect(scrollRegion).toHaveAttribute('tabindex', '0');

        const svg = within(fig as HTMLElement).getByRole('img');
        expect(svg).toHaveAttribute('aria-labelledby');
        const titleEl = fig.querySelector('svg title');
        const descEl = fig.querySelector('svg desc');
        expect(titleEl?.textContent).toBe(diag.title);
        expect(descEl?.textContent).toBe(diag.desc);
        expect(fig.querySelector('figcaption')?.textContent?.length).toBeGreaterThan(0);
      });

      // 3 comparison tables inside keyboard-scrollable regions + layout/min-width flags
      const tableRegions = container.querySelectorAll('.sheet-tbl');
      expect(tableRegions).toHaveLength(3);
      sheet.tables.forEach((tbl, idx) => {
        const region = tableRegions[idx]!;
        expect(region).toHaveAttribute('tabindex', '0');
        expect(region).toHaveAttribute('role', 'region');
        expect(region).toHaveAttribute('aria-label', tbl.heading);
      });

      const tablesWrapper = container.querySelector('.sheet-tables');
      expect(tablesWrapper).not.toBeNull();
      if (sheet.tablesWideMinWidth) {
        expect(tablesWrapper).toHaveClass('sheet-tables--wide-min');
      } else {
        expect(tablesWrapper).not.toHaveClass('sheet-tables--wide-min');
      }

      const hasHotCell = sheet.tables.some((t) =>
        t.rows.some((r) => r.cells.some((c) => c.hot)),
      );
      if (hasHotCell) {
        expect(container.querySelectorAll('.sheet-cell--hot').length).toBeGreaterThan(0);
      }

      // 8 traps inside the GATE traps band
      const trapsBand = container.querySelector('.sheet-band');
      expect(trapsBand).not.toBeNull();
      expect(trapsBand!.querySelectorAll('.sheet-trap')).toHaveLength(8);

      // 4 Active-Recall Quick Check items
      const qcItems = container.querySelectorAll('.sheet-qc-item');
      expect(qcItems).toHaveLength(4);
      expect(
        screen.getByRole('button', { name: 'Reveal All' }),
      ).toBeInTheDocument();
    },
  );

  it('generates globally unique SVG title, desc, and marker IDs across repeated renders', () => {
    const laSheet = allSheets.find((s) => s.id === 'linear-algebra')!;
    const diagramWithMarkers = laSheet.diagrams[0]!;

    const { container } = render(
      <>
        <SheetDiagramFigure diagram={diagramWithMarkers} />
        <SheetDiagramFigure diagram={diagramWithMarkers} />
      </>,
    );

    const titles = Array.from(container.querySelectorAll('svg title')).map((el) => el.id);
    const descs = Array.from(container.querySelectorAll('svg desc')).map((el) => el.id);
    const markers = Array.from(container.querySelectorAll('svg marker')).map((el) => el.id);

    expect(titles).toHaveLength(2);
    expect(new Set(titles).size).toBe(2);
    expect(descs).toHaveLength(2);
    expect(new Set(descs).size).toBe(2);
    expect(markers).toHaveLength(4);
    expect(new Set(markers).size).toBe(4);

    // Every line with marker-end points to an existing marker ID in the same SVG
    const svgs = Array.from(container.querySelectorAll('svg'));
    for (const svg of svgs) {
      const localMarkerIds = new Set(
        Array.from(svg.querySelectorAll('marker')).map((m) => m.id),
      );
      const markerLines = Array.from(svg.querySelectorAll('line[marker-end]'));
      expect(markerLines.length).toBeGreaterThan(0);
      for (const line of markerLines) {
        const attr = line.getAttribute('marker-end') ?? '';
        const match = /^url\(#(.+)\)$/.exec(attr);
        expect(match).not.toBeNull();
        expect(localMarkerIds.has(match![1]!)).toBe(true);
      }
    }
  });

  it('respects prefers-reduced-motion when clicking ToC jump links', () => {
    const scrollIntoViewMock = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoViewMock;

    // Motion allowed -> smooth scroll
    vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));

    const firstRender = renderSheetsRoute('/sheets/linear-algebra');
    const tocNav1 = screen.getByRole('navigation', { name: 'On this page' });
    fireEvent.click(within(tocNav1).getByRole('link', { name: 'Exam traps' }));
    expect(scrollIntoViewMock).toHaveBeenCalledWith({
      behavior: 'smooth',
      block: 'start',
    });
    firstRender.unmount();

    // Reduced motion -> instant ('auto') scroll
    scrollIntoViewMock.mockClear();
    vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
      matches: query === '(prefers-reduced-motion: reduce)',
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));

    renderSheetsRoute('/sheets/linear-algebra');
    const tocNav2 = screen.getByRole('navigation', { name: 'On this page' });
    fireEvent.click(within(tocNav2).getByRole('link', { name: 'Quick check' }));
    expect(scrollIntoViewMock).toHaveBeenCalledWith({
      behavior: 'auto',
      block: 'start',
    });
  });

  it('occludes Quick Check answers by default and supports individual and Reveal All / Hide All toggles', () => {
    const { container } = renderSheetsRoute('/sheets/linear-algebra');

    const recallContents = Array.from(
      container.querySelectorAll('.polaris-recall-content'),
    );
    expect(recallContents).toHaveLength(4);
    for (const content of recallContents) {
      expect(content).toHaveAttribute('aria-hidden', 'true');
      expect(content).toHaveClass('polaris-recall-content--occluded');
    }

    // Individual reveal for Answer 1
    const reveal1Btn = screen.getByRole('button', { name: 'Reveal Answer 1' });
    expect(reveal1Btn).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(reveal1Btn);

    const hide1Btn = screen.getByRole('button', { name: 'Hide Answer 1' });
    expect(hide1Btn).toHaveAttribute('aria-expanded', 'true');
    expect(recallContents[0]).toHaveAttribute('aria-hidden', 'false');
    expect(recallContents[0]).toHaveClass('polaris-recall-content--revealed');
    expect(recallContents[1]).toHaveAttribute('aria-hidden', 'true');

    // Reveal All reveals all 4 and switches toolbar button to Hide All
    fireEvent.click(screen.getByRole('button', { name: 'Reveal All' }));
    for (const content of recallContents) {
      expect(content).toHaveAttribute('aria-hidden', 'false');
      expect(content).toHaveClass('polaris-recall-content--revealed');
    }

    const hideAllBtn = screen.getByRole('button', { name: 'Hide All' });
    fireEvent.click(hideAllBtn);
    for (const content of recallContents) {
      expect(content).toHaveAttribute('aria-hidden', 'true');
      expect(content).toHaveClass('polaris-recall-content--occluded');
    }
    expect(screen.getByRole('button', { name: 'Reveal All' })).toBeInTheDocument();
  });

  it('contains zero dangerouslySetInnerHTML, external font CDNs, or inline scripts in src/features/sheets/', () => {
    const sheetsDir = path.resolve(process.cwd(), 'src/features/sheets');
    const files = fs.readdirSync(sheetsDir);
    expect(files.length).toBeGreaterThanOrEqual(3);

    for (const file of files) {
      const content = fs.readFileSync(path.join(sheetsDir, file), 'utf8');
      expect(content).not.toContain('dangerouslySetInnerHTML');
      expect(content).not.toMatch(/fonts\.googleapis\.com/i);
      expect(content).not.toMatch(/<script\b/i);
    }
  });
});
