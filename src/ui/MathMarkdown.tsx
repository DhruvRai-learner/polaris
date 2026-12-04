import React from 'react';
import {
  parseWikilinks,
  splitMathAndProse,
  type WikilinkResolutionContext,
} from '@/domain/smart-notes';
import { KaTeXView } from './KaTeXView';
import { WikilinkText } from './WikilinkText';
import './MathMarkdown.css';

export interface MathMarkdownProps {
  content: string;
  className?: string;
  inline?: boolean;
  wikilinkContext?: WikilinkResolutionContext;
  onNavigateWikilink?: (route: string) => void;
}

function renderInlineFormatting(text: string, keyPrefix: string): React.ReactNode[] {
  const lines = text.split('\n');
  const nodes: React.ReactNode[] = [];

  lines.forEach((line, lineIdx) => {
    if (lineIdx > 0) {
      nodes.push(<br key={`${keyPrefix}-br-${lineIdx}`} />);
    }
    if (!line) {
      return;
    }

    const boldRegex = /\*\*(.+?)\*\*/g;
    let lastIdx = 0;
    let partIdx = 0;
    let match: RegExpExecArray | null = boldRegex.exec(line);

    while (match !== null) {
      if (match.index > lastIdx) {
        nodes.push(line.slice(lastIdx, match.index));
      }
      nodes.push(<strong key={`${keyPrefix}-b-${lineIdx}-${partIdx++}`}>{match[1]}</strong>);
      lastIdx = match.index + match[0].length;
      match = boldRegex.exec(line);
    }

    if (lastIdx < line.length) {
      nodes.push(line.slice(lastIdx));
    }
  });

  return nodes;
}

type FlowItem =
  | { type: 'block'; node: React.ReactNode }
  | { type: 'para'; nodes: React.ReactNode[] };

export const MathMarkdown: React.FC<MathMarkdownProps> = ({
  content,
  className = '',
  inline = false,
  wikilinkContext,
  onNavigateWikilink,
}) => {
  const Tag = inline ? 'span' : 'div';
  const classes = [
    'polaris-math-markdown',
    inline ? 'polaris-math-markdown--inline' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  if (!content) {
    return <Tag className={classes} />;
  }

  const segments = splitMathAndProse(content);
  const flowItems: FlowItem[] = [];
  let currentInline: React.ReactNode[] = [];

  const flushPara = () => {
    if (currentInline.length > 0) {
      flowItems.push({ type: 'para', nodes: currentInline });
      currentInline = [];
    }
  };

  segments.forEach((seg, segIdx) => {
    if (seg.kind === 'display-math') {
      flushPara();
      flowItems.push({
        type: 'block',
        node: <KaTeXView key={`seg-${segIdx}`} content={seg.raw} inline={inline} />,
      });
      return;
    }

    if (seg.kind === 'inline-math') {
      currentInline.push(<KaTeXView key={`seg-${segIdx}`} content={seg.raw} inline />);
      return;
    }

    const chunks = parseWikilinks(seg.raw);
    chunks.forEach((chunk, chunkIdx) => {
      if (chunk.kind === 'wikilink') {
        currentInline.push(
          <WikilinkText
            key={`seg-${segIdx}-wl-${chunkIdx}`}
            rawTarget={chunk.rawTarget}
            displayLabel={chunk.displayLabel}
            context={wikilinkContext}
            onNavigate={onNavigateWikilink}
          />,
        );
        return;
      }

      const normalized = chunk.raw.replace(/\r\n/g, '\n');
      if (inline) {
        currentInline.push(
          ...renderInlineFormatting(normalized, `seg-${segIdx}-t-${chunkIdx}`),
        );
        return;
      }

      const parts = normalized.split(/\n{2,}/);
      parts.forEach((part, partIdx) => {
        if (part.length > 0) {
          currentInline.push(
            ...renderInlineFormatting(part, `seg-${segIdx}-t-${chunkIdx}-p-${partIdx}`),
          );
        }
        if (partIdx < parts.length - 1) {
          flushPara();
        }
      });
    });
  });

  flushPara();

  if (inline) {
    return (
      <span className={classes}>
        {flowItems.map((item, idx) =>
          item.type === 'block' ? (
            <React.Fragment key={`item-${idx}`}>{item.node}</React.Fragment>
          ) : (
            <React.Fragment key={`item-${idx}`}>{item.nodes}</React.Fragment>
          ),
        )}
      </span>
    );
  }

  if (flowItems.length === 1 && flowItems[0]?.type === 'para') {
    return <div className={classes}>{flowItems[0].nodes}</div>;
  }

  return (
    <div className={classes}>
      {flowItems.map((item, idx) =>
        item.type === 'block' ? (
          <React.Fragment key={`item-${idx}`}>{item.node}</React.Fragment>
        ) : (
          <p key={`item-${idx}`} className="polaris-math-paragraph">
            {item.nodes}
          </p>
        ),
      )}
    </div>
  );
};
