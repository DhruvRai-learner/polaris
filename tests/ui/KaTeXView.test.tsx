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
});
