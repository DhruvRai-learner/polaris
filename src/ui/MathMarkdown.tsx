import React from 'react';
import { KaTeXView } from './KaTeXView';

export interface MathMarkdownProps {
  content: string;
  className?: string;
}

/**
 * Single sanitized rendering pipeline for question stems, solutions, and math content.
 */
export const MathMarkdown: React.FC<MathMarkdownProps> = ({ content, className }) => {
  return <KaTeXView content={content} className={className} />;
};
