import React from 'react';
import { NOTE_TIER_LABELS } from '@/domain/smart-notes';
import type { NoteTier } from '@/domain/types';
import './Badge.css';

export type BadgeVariant =
  | 'draft'
  | 'verified'
  | 'source-key'
  | 'needs-review'
  | 'none'
  | 'status'
  | 'gold'
  | 'default'
  | 'permanent'
  | 'literature'
  | 'mistake-trap'
  | 'rapid-revision';

interface BadgeProps {
  variant?: BadgeVariant;
  children: React.ReactNode;
  className?: string;
}

export const Badge: React.FC<BadgeProps> = ({ variant = 'default', children, className = '' }) => {
  const classes = ['polaris-badge', `polaris-badge-${variant}`, className]
    .filter(Boolean)
    .join(' ');

  return <span className={classes}>{children}</span>;
};

export interface NoteTierBadgeProps {
  tier: NoteTier;
  className?: string;
}

export const NoteTierBadge: React.FC<NoteTierBadgeProps> = ({ tier, className = '' }) => {
  return (
    <Badge variant={tier} className={className}>
      {NOTE_TIER_LABELS[tier]}
    </Badge>
  );
};
