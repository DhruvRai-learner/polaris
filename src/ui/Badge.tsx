import React from 'react';
import { NOTE_TIER_LABELS } from '@/domain/smart-notes';
import type { NoteTier, TopicProgress } from '@/domain/types';
import './Badge.css';

export type BadgeVariant =
  | 'draft'
  | 'verified'
  | 'source-key'
  | 'needs-review'
  | 'none'
  | 'status'
  | 'priority'
  | 'weak'
  | 'mastered'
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

export function TopicStatusBadges({ tier, progress }: { tier?: string; progress?: TopicProgress }) {
  const weak = progress && progress.status !== 'mastered' && progress.externalPyqAttempted > 0
    && progress.externalPyqCorrect * 2 < progress.externalPyqAttempted;
  return (
    <>
      {tier === 'Tier 1' && <Badge variant="priority">High Priority</Badge>}
      {progress?.status === 'mastered' && <Badge variant="mastered">Mastered</Badge>}
      {weak && <Badge variant="weak">Weak Topic</Badge>}
    </>
  );
}

export const NoteTierBadge: React.FC<NoteTierBadgeProps> = ({ tier, className = '' }) => {
  return (
    <Badge variant={tier} className={className}>
      {NOTE_TIER_LABELS[tier]}
    </Badge>
  );
};
