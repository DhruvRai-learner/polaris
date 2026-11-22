import React from 'react';
import katex from 'katex';
import DOMPurify from 'dompurify';

interface KaTeXViewProps {
  content: string;
  className?: string;
  inline?: boolean;
}

/**
 * Safely renders markdown-like text with KaTeX math equations.
 * Matches:
 *  - Display equations: $$...$$
 *  - Inline equations: $...$
 * Sanitizes all output using DOMPurify.
 */
export const KaTeXView: React.FC<KaTeXViewProps> = ({ content, className = '', inline = false }) => {
  const renderedHtml = React.useMemo(() => {
    if (!content) return '';

    // First replace display math $$...$$
    let formatted = content.replace(/\$\$([\s\S]+?)\$\$/g, (_, math) => {
      try {
        return katex.renderToString(math.trim(), {
          displayMode: true,
          throwOnError: false,
          output: 'html',
        });
      } catch {
        return `<code>${math}</code>`;
      }
    });

    // Then replace inline math $...$
    formatted = formatted.replace(/\$([^\$\n]+?)\$/g, (_, math) => {
      try {
        return katex.renderToString(math.trim(), {
          displayMode: false,
          throwOnError: false,
          output: 'html',
        });
      } catch {
        return `<code>${math}</code>`;
      }
    });

    // Simple line break and bold formatting
    formatted = formatted
      .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
      .replace(/\n\n/g, '<p></p>')
      .replace(/\n/g, '<br />');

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
