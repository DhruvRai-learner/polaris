import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { KaTeXView } from '@/ui/KaTeXView';
import { contentLoader, getRevisionSheets } from '@/data/content/loader';

describe('KaTeXView', () => {
  it('renders every formula in the first question and its options on initial render', () => {
    const question = contentLoader.getPapers('gate-ece')[0]!.questions[0]!;
    const { container } = render(<>
      <KaTeXView content={question.stem} />
      {question.options.map((option) => <KaTeXView key={option.label} content={option.text ?? ''} />)}
    </>);
    const math = Array.from(container.querySelectorAll('.katex-html'), (el) =>
      el.textContent?.replace(/[\s\u200b]/g, ''));
    expect(math).toEqual(['A−B', 'Vth=12V', 'Isc=3A', 'Rth', 'Ω', 'Ω', 'Ω', 'Ω']);
  });

  it('renders both indexed eigenvalue identities in the Linear Algebra key formula', () => {
    const sheet = getRevisionSheets().find((item) => item.id === 'linear-algebra')!;
    const formula = sheet.specStrip.find((item) => item.label === 'Key formula')!;
    const { container } = render(<KaTeXView content={formula.content} />);
    expect(container.textContent?.replace(/[\s\u200b]/g, '')).toBe('∑λi=Tr(A),∏λi=det(A)');
  });

  it('renders inline math expressions with KaTeX', () => {
    const { container } = render(<KaTeXView content="Calculate current $I = 2\\text{ A}$" />);
    expect(container.querySelector('.katex')).not.toBeNull();
    expect(container.textContent).toContain('Calculate current');
  });

  it('renders display block math expressions', () => {
    const { container } = render(<KaTeXView content="$$E = mc^2$$" />);
    expect(container.querySelector('.katex-display')).not.toBeNull();
  });

  it('sanitizes script tags to protect against XSS', () => {
    const dangerous = 'Malicious stem <script>alert("hacked")</script>';
    const { container } = render(<KaTeXView content={dangerous} />);
    expect(container.querySelector('script')).toBeNull();
    expect(container.innerHTML).not.toContain('<script>');
  });

  it('never injects <br /> inside KaTeX SVG path attributes while converting prose newlines', () => {
    const content =
      'Line one\nLine two\n\n$$\\sqrt{x^2 + 1} + \\begin{bmatrix}1 & 2 \\\\ 3 & 4\\end{bmatrix} + \\left(\\frac{a}{b}\\right)$$';
    const { container } = render(<KaTeXView content={content} />);
    const paths = Array.from(container.querySelectorAll('svg path'));
    expect(paths.length).toBeGreaterThan(0);
    for (const p of paths) {
      const d = p.getAttribute('d') ?? '';
      expect(d).not.toContain('<br');
      expect(d).not.toContain('>');
    }
    expect(container.querySelector('svg br')).toBeNull();
    expect(container.querySelector('br')).not.toBeNull();
  });
});
