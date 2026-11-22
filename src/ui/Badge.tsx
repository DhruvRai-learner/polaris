import React from 'react';

export type BadgeVariant =
  | 'draft'
  | 'verified'
  | 'source-key'
  | 'needs-review'
  | 'none'
  | 'status'
  | 'gold'
  | 'default';

interface BadgeProps {
  variant?: BadgeVariant;
  children: React.ReactNode;
  className?: string;
}

export const Badge: React.FC<BadgeProps> = ({ variant = 'default', children, className = '' }) => {
  const getStyles = (): React.CSSProperties => {
    const base: React.CSSProperties = {
      display: 'inline-flex',
      alignItems: 'center',
      gap: 'var(--space-1)',
      padding: '2px 8px',
      borderRadius: 'var(--radius-sm)',
      fontSize: 'var(--font-label-size)',
      lineHeight: 'var(--font-label-line)',
      fontWeight: 500,
      border: '1px solid transparent',
      whiteSpace: 'nowrap',
    };

    switch (variant) {
      case 'draft':
        return {
          ...base,
          backgroundColor: 'var(--surface)',
          color: 'var(--review-text)',
          borderColor: 'var(--review)',
        };
      case 'verified':
        return {
          ...base,
          backgroundColor: 'var(--sage)',
          color: 'var(--correct-text)',
          borderColor: 'var(--correct)',
        };
      case 'source-key':
        return {
          ...base,
          backgroundColor: 'var(--surface)',
          color: 'var(--muted)',
          borderColor: 'var(--line)',
        };
      case 'needs-review':
        return {
          ...base,
          backgroundColor: 'var(--surface)',
          color: 'var(--review-text)',
          borderColor: 'var(--review)',
        };
      case 'none':
        return {
          ...base,
          backgroundColor: 'var(--surface)',
          color: 'var(--wrong-text)',
          borderColor: 'var(--wrong)',
        };
      case 'gold':
        return {
          ...base,
          backgroundColor: 'var(--surface)',
          color: 'var(--gold-text)',
          borderColor: 'var(--gold)',
        };
      case 'status':
      default:
        return {
          ...base,
          backgroundColor: 'var(--sage)',
          color: 'var(--ink)',
          borderColor: 'var(--line)',
        };
    }
  };

  return (
    <span style={getStyles()} className={`polaris-badge polaris-badge-${variant} ${className}`}>
      {children}
    </span>
  );
};
