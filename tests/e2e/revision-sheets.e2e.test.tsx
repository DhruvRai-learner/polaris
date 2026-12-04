import { fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  coldStartReloadApp,
  mountApp,
  navigateViaShell,
  resetE2EState,
} from './helpers/e2e-harness';

interface SheetExpectation {
  id: string;
  title: string;
  headlinePattern: RegExp;
  diagramTitles: [string, string];
  tableHeadings: [string, string, string];
  trapTitlePattern: RegExp;
  quickCheckPattern: RegExp;
}

const SHEET_EXPECTATIONS: readonly SheetExpectation[] = [
  {
    id: 'linear-algebra',
    title: 'Linear Algebra',
    headlinePattern: /Recognise the pattern and the determinant, rank and eigenvalues come free\./i,
    diagramTitles: [
      'Eigenvectors of a 2 by 2 matrix in the plane',
      'Eigenvalue locations by matrix class in the complex plane',
    ],
    tableHeadings: [
      'Special matrices',
      'Eigenvalue transformation rules',
      'Consistency of linear systems, n unknowns',
    ],
    trapTitlePattern: /The scalar takes the order as its exponent/i,
    quickCheckPattern: /A is 3 .* 3 with det A = 2\. Find det\(3A/i,
  },
  {
    id: 'numerical-methods',
    title: 'Numerical Methods',
    headlinePattern: /Numerical methods reduce to three families of formulas and one order-of-error argument\./i,
    diagramTitles: [
      'One Newton-Raphson step on f(x) = x² − 5',
      'Forward Euler against the exact solution',
    ],
    tableHeadings: [
      'Root-finding methods',
      'Numerical integration rules',
      'First-order ODE steppers',
    ],
    trapTitlePattern: /Simpson 1\/3 needs an even number of strips/i,
    quickCheckPattern: /Do one Newton step for the square root of 7/i,
  },
  {
    id: 'complex-variables',
    title: 'Complex Variables',
    headlinePattern: /Analyticity is the Cauchy–Riemann test, and every contour integral is a sum of residues\./i,
    diagramTitles: [
      'Orthogonal level curves of the real and imaginary parts of z squared',
      'Contour of radius 2 enclosing two simple poles',
    ],
    tableHeadings: [
      'Isolated singularities at z = a',
      'Common functions at z = 0, with contour |z| = 1',
      'Five ways to find a residue at z = a',
    ],
    trapTitlePattern: /Discard poles outside the contour/i,
    quickCheckPattern: /Find the analytic function with real part/i,
  },
  {
    id: 'differential-equations',
    title: 'Differential Equations',
    headlinePattern: /Recognise the equation form first and the solution method is already fixed\./i,
    diagramTitles: [
      'Damped oscillation with its initial tangent',
      'Orthogonal trajectories of lines through the origin',
    ],
    tableHeadings: [
      'First-order forms and their methods',
      'Solution by root type: constant coefficients and Cauchy–Euler',
      'Particular integral shortcuts',
    ],
    trapTitlePattern: /Bernoulli needs the \(1 − n\) factor/i,
    quickCheckPattern: /State the order and degree of/i,
  },
  {
    id: 'distributions-statistics',
    title: 'Distributions and Statistics',
    headlinePattern: /Name the story and the distribution hands you its mean, variance and tail\./i,
    diagramTitles: [
      'Gaussian tail beyond one standard deviation',
      'Exponential survival function and the memoryless property',
    ],
    tableHeadings: [
      'Discrete distributions',
      'Continuous distributions',
      'Bounds and limits',
    ],
    trapTitlePattern: /The second argument of N\(μ, σ²\) is the variance/i,
    quickCheckPattern: /X is Binomial\(10, 0\.3\)\. Find E\[X\] and Var\(X\)\./i,
  },
  {
    id: 'probability-random-variables',
    title: 'Probability & Random Variables',
    headlinePattern: /Multiply down the tree, add across it, divide to reverse it\./i,
    diagramTitles: [
      'Probability tree for a binary channel',
      'Mixed-variable CDF with a jump at zero',
    ],
    tableHeadings: [
      'Mutually exclusive versus independent',
      'Discrete versus continuous random variables',
      'Independent, uncorrelated, orthogonal',
    ],
    trapTitlePattern: /Disjoint is maximal dependence/i,
    quickCheckPattern: /A defect occurs in 2% of chips/i,
  },
];

const UI_EMOJI_PATTERN = /[\u{1F300}-\u{1FAFF}]/u;

describe('Revision Sheets / Formula Tear-Sheets E2E (M4.5)', { timeout: 60000 }, () => {
  beforeEach(() => {
    resetE2EState();
  });

  afterEach(() => {
    resetE2EState();
  });

  it('navigates via Shell Study nav ("Sheets") to /sheets and renders the full Linear Algebra sheet anatomy', () => {
    mountApp('/');

    navigateViaShell(/^Sheets$/i);
    expect(window.location.pathname).toBe('/sheets');

    const la = SHEET_EXPECTATIONS[0]!;
    expect(screen.getByRole('heading', { level: 1, name: la.headlinePattern })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: /Core mental model/i })).toBeInTheDocument();

    // 4-col hairline spec strip
    const specStrip = screen.getByLabelText('Sheet summary');
    expect(within(specStrip).getByText('Key formula')).toBeInTheDocument();
    expect(within(specStrip).getByText('Units and dimensions')).toBeInTheDocument();
    expect(within(specStrip).getByText('Typical GATE weight')).toBeInTheDocument();
    expect(within(specStrip).getByText('#1 common mistake')).toBeInTheDocument();

    // ToC jump bar
    const tocNav = screen.getByRole('navigation', { name: 'On this page' });
    expect(within(tocNav).getAllByRole('link').length).toBeGreaterThanOrEqual(6);

    // Offline KaTeX math
    expect(document.querySelectorAll('.katex').length).toBeGreaterThan(0);

    // 2 SVG figures in scrollable regions
    for (const diagramTitle of la.diagramTitles) {
      const region = screen.getByRole('region', { name: diagramTitle });
      expect(region).toHaveAttribute('tabindex', '0');
      expect(within(region).getByRole('img')).toBeInTheDocument();
    }

    // 3 scrollable comparison tables
    for (const tableHeading of la.tableHeadings) {
      const tableRegion = screen.getByRole('region', { name: tableHeading });
      expect(tableRegion).toHaveAttribute('tabindex', '0');
      expect(within(tableRegion).getByRole('table')).toBeInTheDocument();
    }

    // 8 GATE traps band
    const trapsSection = document.querySelector('.sheet-band');
    expect(trapsSection).not.toBeNull();
    expect(trapsSection!.querySelectorAll('.sheet-trap')).toHaveLength(8);
    expect(within(trapsSection as HTMLElement).getByText(la.trapTitlePattern)).toBeInTheDocument();

    // 4 Quick Check items
    expect(document.querySelectorAll('.sheet-qc-item')).toHaveLength(4);
    expect(screen.getByText(la.quickCheckPattern)).toBeInTheDocument();
  });

  it('switches across all 6 sheets via the Sheet Selector and renders unique headlines, diagrams, tables, traps, and Quick Check items', () => {
    mountApp('/sheets');

    const selectorNav = screen.getByRole('navigation', { name: 'Revision sheets' });
    expect(within(selectorNav).getAllByRole('link')).toHaveLength(6);

    for (const sheet of SHEET_EXPECTATIONS) {
      const link = within(selectorNav).getByRole('link', { name: sheet.title });
      fireEvent.click(link);

      expect(window.location.pathname).toBe(`/sheets/${sheet.id}`);
      expect(link).toHaveAttribute('aria-current', 'page');
      expect(
        screen.getByRole('heading', { level: 1, name: sheet.headlinePattern }),
      ).toBeInTheDocument();

      for (const diagramTitle of sheet.diagramTitles) {
        expect(screen.getByRole('region', { name: diagramTitle })).toBeInTheDocument();
      }
      for (const tableHeading of sheet.tableHeadings) {
        expect(screen.getByRole('region', { name: tableHeading })).toBeInTheDocument();
      }

      const trapsBand = document.querySelector('.sheet-band');
      expect(trapsBand).not.toBeNull();
      expect(trapsBand!.querySelectorAll('.sheet-trap')).toHaveLength(8);
      expect(within(trapsBand as HTMLElement).getByText(sheet.trapTitlePattern)).toBeInTheDocument();

      expect(document.querySelectorAll('.sheet-qc-item')).toHaveLength(4);
      expect(screen.getByText(sheet.quickCheckPattern)).toBeInTheDocument();
    }
  });

  it('renders graceful empty state for /sheets/unknown-sheet with a working return button to /sheets', () => {
    mountApp('/sheets/unknown-sheet');

    expect(screen.getByRole('status')).toHaveTextContent(/Revision sheet not found/i);
    const returnBtn = screen.getByRole('button', { name: /Open Linear Algebra sheet/i });
    fireEvent.click(returnBtn);

    expect(window.location.pathname).toBe('/sheets');
    expect(
      screen.getByRole('heading', { level: 1, name: SHEET_EXPECTATIONS[0]!.headlinePattern }),
    ).toBeInTheDocument();
  });

  it('occludes all 4 Quick Check answers by default, reveals Answer 1 individually, and toggles all 4 with Reveal All / Hide All', () => {
    mountApp('/sheets/linear-algebra');

    const revealBtns = [1, 2, 3, 4].map((num) =>
      screen.getByRole('button', { name: `Reveal Answer ${num}` }),
    );
    for (const btn of revealBtns) {
      expect(btn).toHaveAttribute('aria-expanded', 'false');
    }

    const recallContents = Array.from(document.querySelectorAll('.polaris-recall-content'));
    expect(recallContents).toHaveLength(4);
    for (const content of recallContents) {
      expect(content).toHaveAttribute('aria-hidden', 'true');
    }

    // Individual toggle for Answer 1 only
    fireEvent.click(revealBtns[0]!);
    expect(screen.getByRole('button', { name: 'Hide Answer 1' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(recallContents[0]).toHaveAttribute('aria-hidden', 'false');
    expect(recallContents[1]).toHaveAttribute('aria-hidden', 'true');
    expect(recallContents[2]).toHaveAttribute('aria-hidden', 'true');
    expect(recallContents[3]).toHaveAttribute('aria-hidden', 'true');

    // Reveal All toggles all 4 simultaneously
    fireEvent.click(screen.getByRole('button', { name: 'Reveal All' }));
    for (const content of recallContents) {
      expect(content).toHaveAttribute('aria-hidden', 'false');
    }

    // Hide All hides all 4 simultaneously
    const hideAllBtn = screen.getByRole('button', { name: 'Hide All' });
    fireEvent.click(hideAllBtn);
    for (const content of recallContents) {
      expect(content).toHaveAttribute('aria-hidden', 'true');
    }
    expect(screen.getByRole('button', { name: 'Reveal All' })).toBeInTheDocument();
  });

  it('deep-links from an Engineering Mathematics Mission to /sheets/:sheetId and leaves non-math Missions clean', () => {
    const first = mountApp('/missions?topicId=networks-kcl-kvl-theorems');
    expect(screen.queryByRole('button', { name: /Open .* Sheet/i })).toBeNull();
    first.unmount();

    mountApp('/missions?topicId=eng-math-linear-algebra');
    const sheetBtn = screen.getByRole('button', { name: 'Open Linear Algebra Sheet' });
    fireEvent.click(sheetBtn);

    expect(window.location.pathname).toBe('/sheets/linear-algebra');
    expect(
      screen.getByRole('heading', { level: 1, name: SHEET_EXPECTATIONS[0]!.headlinePattern }),
    ).toBeInTheDocument();
  });

  it('deep-links from PracticeView in Practice Mode and Topic Practice empty state while locking Exam Mode until submit', () => {
    const first = mountApp('/practice');

    // Q1 (Networks) has no sheet button
    expect(screen.queryByRole('button', { name: /Open .* Sheet/i })).toBeNull();

    // Q2 (eng-math-linear-algebra) in Practice Mode reveals Linear Algebra sheet deep-link
    fireEvent.click(screen.getByRole('button', { name: 'Go to Question 2' }));
    expect(
      screen.getByRole('button', { name: 'Open Linear Algebra Sheet' }),
    ).toBeInTheDocument();

    // Switch to Exam Mode -> strictly hides solution, Active Recall, and sheet deep-link before submit
    fireEvent.click(screen.getByRole('button', { name: /^Exam Mode$/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Go to Question 2' }));
    expect(screen.queryByRole('button', { name: /Open .* Sheet/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Show Solution and Working/i })).toBeNull();

    // Submit Exam Mode -> unlocks sheet deep-link and navigates to /sheets/linear-algebra
    fireEvent.click(screen.getByRole('button', { name: /Submit and Score/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Go to Question 2' }));
    const unlockedBtn = screen.getByRole('button', { name: 'Open Linear Algebra Sheet' });
    fireEvent.click(unlockedBtn);
    expect(window.location.pathname).toBe('/sheets/linear-algebra');
    expect(
      screen.getByRole('heading', { level: 1, name: SHEET_EXPECTATIONS[0]!.headlinePattern }),
    ).toBeInTheDocument();
    first.unmount();

    // Topic Practice empty state for eng-math-calculus offers Numerical Methods sheet deep-link
    mountApp('/practice?tab=topic&topicId=eng-math-calculus');
    expect(screen.getByText(/No Questions Loaded for this Topic/i)).toBeInTheDocument();
    const numBtn = screen.getByRole('button', { name: 'Open Numerical Methods Sheet' });
    fireEvent.click(numBtn);
    expect(window.location.pathname).toBe('/sheets/numerical-methods');
    expect(
      screen.getByRole('heading', { level: 1, name: SHEET_EXPECTATIONS[1]!.headlinePattern }),
    ).toBeInTheDocument();
  });

  it('maintains Light (swiss-tear-sheet) and Dark (carbon-obsidian) theme parity on /sheets with zero external fonts, scripts, or UI emojis', async () => {
    const assertSheetThemeParity = (expectedTheme: string, expectedCategory: string) => {
      expect(document.documentElement.getAttribute('data-theme')).toBe(expectedTheme);
      expect(document.documentElement.getAttribute('data-theme-category')).toBe(expectedCategory);

      // Rendered SVGs & traps band
      const svgs = Array.from(document.querySelectorAll('figure.sheet-fig svg'));
      expect(svgs).toHaveLength(2);
      const trapsBand = document.querySelector('.sheet-band');
      expect(trapsBand).not.toBeNull();
      expect(trapsBand!.querySelectorAll('.sheet-trap')).toHaveLength(8);

      // Zero external Google Fonts links, zero script tags, zero UI emojis
      const googleFontLinks = Array.from(document.querySelectorAll('link[href]')).filter((el) =>
        /fonts\.googleapis\.com/i.test(el.getAttribute('href') || ''),
      );
      expect(googleFontLinks).toHaveLength(0);
      expect(document.querySelectorAll('script')).toHaveLength(0);
      expect(UI_EMOJI_PATTERN.test(document.body.textContent || '')).toBe(false);
    };

    // 1. Light: Swiss Tear-Sheet
    const { unmount } = mountApp('/settings');
    fireEvent.click(screen.getByRole('button', { name: /Swiss Tear-Sheet/i }));
    navigateViaShell(/^Sheets$/i);
    assertSheetThemeParity('swiss-tear-sheet', 'light');

    // 2. Dark: Carbon Obsidian (via Shell quick switcher, persisted across reload)
    const nav = screen.getByRole('navigation', { name: /Main Navigation/i });
    const quickTrigger = within(nav).getByRole('button', {
      name: /Quick switch theme and layout/i,
    });
    fireEvent.click(quickTrigger);
    fireEvent.click(screen.getByRole('button', { name: /Carbon Obsidian/i }));
    assertSheetThemeParity('carbon-obsidian', 'dark');

    unmount();
    const { storageAdapter: reloadedStorage, renderResult } = await coldStartReloadApp(
      '/sheets/probability-random-variables',
    );
    expect(reloadedStorage.getProfile().theme).toBe('carbon-obsidian');
    assertSheetThemeParity('carbon-obsidian', 'dark');
    renderResult.unmount();
  });
});
