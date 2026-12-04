import React from 'react';
import katex from 'katex';
import DOMPurify from 'dompurify';
import { splitMathAndProse } from '@/domain/smart-notes';

interface KaTeXViewProps {
  content: string;
  className?: string;
  inline?: boolean;
}

function formatProseHtml(prose: string): string {
  return prose
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/\n\n/g, '<p></p>')
    .replace(/\n/g, '<br />');
}

/**
 * Safely renders markdown-like text with KaTeX math equations.
 * Splits math segments before prose transforms so SVG `<path d="...">` coordinates
 * emitted by KaTeX never get corrupted by `<br />` replacements.
 * Sanitizes all output using DOMPurify.
 */
export const KaTeXView: React.FC<KaTeXViewProps> = ({ content, className = '', inline = false }) => {
  const renderedHtml = React.useMemo(() => {
    if (!content) return '';

    const segments = splitMathAndProse(content);
    const formatted = segments
      .map((seg) => {
        if (seg.kind === 'display-math') {
          const math = seg.raw.slice(2, -2).trim();
          try {
            return katex.renderToString(math, {
              displayMode: true,
              throwOnError: false,
              output: 'html',
            });
          } catch {
            return `<code>${math}</code>`;
          }
        }
        if (seg.kind === 'inline-math') {
          const math = seg.raw.slice(1, -1).trim();
          try {
            return katex.renderToString(math, {
              displayMode: false,
              throwOnError: false,
              output: 'html',
            });
          } catch {
            return `<code>${math}</code>`;
          }
        }
        return formatProseHtml(seg.raw);
      })
      .join('');

    return DOMPurify.sanitize(formatted, {
      ALLOWED_TAGS: [
        'span',
        'div',
        'p',
        'br',
        'strong',
        'em',
        'code',
        'math',
        'semantics',
        'mrow',
        'mi',
        'mo',
        'mn',
        'msup',
        'msub',
        'msubsup',
        'mfrac',
        'msqrt',
        'annotation',
        'svg',
        'path',
        'line',
      ],
      ALLOWED_ATTR: ['class', 'style', 'aria-hidden', 'viewBox', 'width', 'height', 'd'],
    });
  }, [content]);

  const Tag = inline ? 'span' : 'div';

  return (
    <Tag
      className={`katex-rendered-view ${className}`}
      dangerouslySetInnerHTML={{ __html: renderedHtml }}
    />
  );
};
