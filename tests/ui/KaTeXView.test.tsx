import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { KaTeXView } from '@/ui/KaTeXView';

describe('KaTeXView', () => {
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
