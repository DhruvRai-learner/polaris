import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { MathMarkdown } from '@/ui/MathMarkdown';
import type { WikilinkResolutionContext } from '@/domain/smart-notes';

const sampleContext: WikilinkResolutionContext = {
  topics: [
    {
      id: 'networks-kcl-kvl-theorems',
      subjectId: 'networks',
      name: 'KCL, KVL, Thevenin & Norton Theorems',
      lectureTotal: 6,
      order: 1,
    },
  ],
  subjects: [],
  missions: [],
  blunders: [],
};

describe('MathMarkdown', () => {
  it('renders inline and display math via KaTeX without splitting math intervals like $x \\in [[0, 1]]$', () => {
    const { container } = render(
      <MathMarkdown
        content={'Interval $x \\in [[0, 1]]$ and display:\n\n$$E = mc^2$$'}
        wikilinkContext={sampleContext}
      />,
    );

    expect(container.querySelectorAll('.katex').length).toBeGreaterThanOrEqual(2);
    expect(container.querySelector('.katex-display')).not.toBeNull();
    expect(screen.queryByRole('button', { name: /0,\s*1/ })).toBeNull();
  });

  it('mixes wikilinks, bold formatting, and inline math in prose', () => {
    const onNavigate = vi.fn();
    const { container } = render(
      <MemoryRouter>
        <MathMarkdown
          content="See [[networks-kcl-kvl-theorems|Thevenin]] for **critical** $V_{th} = I_{sc} R_{th}$."
          wikilinkContext={sampleContext}
          onNavigateWikilink={onNavigate}
        />
      </MemoryRouter>,
    );

    const linkBtn = screen.getByRole('button', { name: 'Thevenin' });
    expect(linkBtn).toHaveClass('polaris-wikilink');
    fireEvent.click(linkBtn);
    expect(onNavigate).toHaveBeenCalledWith('/missions?topicId=networks-kcl-kvl-theorems');

    const strong = container.querySelector('strong');
    expect(strong).not.toBeNull();
    expect(strong?.textContent).toBe('critical');
    expect(container.querySelector('.katex')).not.toBeNull();
  });

  it('preserves plain text with <0> and & verbatim so getByText matches exactly', () => {
    const longNote = 'Boundary note: gain <0> & phase margin > 45 deg';
    render(<MathMarkdown content={longNote} wikilinkContext={sampleContext} />);
    expect(screen.getByText(longNote)).toBeInTheDocument();
  });

  it('renders XSS payloads inertly and keeps empty/unclosed brackets as literal text', () => {
    const payload = [
      'Empty [[   ]] and unclosed [[broken',
      'XSS link [[<img src=x onerror=alert(1)>]] and [[javascript:alert(1)]]',
      'XSS tag $y^2$<script>alert(1)</script>',
    ].join('\n\n');

    const { container } = render(
      <MathMarkdown content={payload} wikilinkContext={sampleContext} />,
    );

    expect(container.querySelectorAll('script')).toHaveLength(0);
    expect(container.querySelectorAll('img')).toHaveLength(0);
    expect(container.querySelectorAll('[onerror]')).toHaveLength(0);
    expect(container.querySelectorAll('a[href^="javascript:"]')).toHaveLength(0);
    expect(container.textContent).toContain('[[   ]]');
    expect(container.textContent).toContain('[[broken');
    expect(container.textContent).toContain('<script>alert(1)</script>');
    expect(
      screen.getByRole('button', { name: '<img src=x onerror=alert(1)> (unlinked)' }),
    ).toBeInTheDocument();
  });

  it('renders inline span container when inline prop is true', () => {
    const { container } = render(
      <MathMarkdown
        inline
        content={'Line 1\nLine 2 **bold**'}
        wikilinkContext={sampleContext}
      />,
    );

    const root = container.firstElementChild;
    expect(root?.tagName).toBe('SPAN');
    expect(root).toHaveClass('polaris-math-markdown', 'polaris-math-markdown--inline');
    expect(root?.querySelector('br')).not.toBeNull();
    expect(root?.querySelector('p')).toBeNull();
    expect(root?.querySelector('strong')?.textContent).toBe('bold');
  });
});
