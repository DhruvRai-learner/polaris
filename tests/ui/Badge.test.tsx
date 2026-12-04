import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Badge, NoteTierBadge } from '@/ui/Badge';
import { NOTE_TIERS, NOTE_TIER_LABELS } from '@/domain/smart-notes';

describe('Badge and NoteTierBadge', () => {
  it('renders all four NoteTier variants with expected classes and labels', () => {
    for (const tier of NOTE_TIERS) {
      const { container, unmount } = render(<NoteTierBadge tier={tier} className="custom-tier" />);
      const badge = screen.getByText(NOTE_TIER_LABELS[tier]);
      expect(badge).toBeInTheDocument();
      expect(badge).toHaveClass('polaris-badge', `polaris-badge-${tier}`, 'custom-tier');
      expect(container.querySelector('.polaris-badge')).toBe(badge);
      unmount();
    }
  });

  it('supports NoteTier variants directly on Badge', () => {
    render(
      <>
        <Badge variant="permanent">Atomic</Badge>
        <Badge variant="literature">Lit</Badge>
        <Badge variant="mistake-trap">Trap</Badge>
        <Badge variant="rapid-revision">Rapid</Badge>
      </>,
    );

    expect(screen.getByText('Atomic')).toHaveClass('polaris-badge-permanent');
    expect(screen.getByText('Lit')).toHaveClass('polaris-badge-literature');
    expect(screen.getByText('Trap')).toHaveClass('polaris-badge-mistake-trap');
    expect(screen.getByText('Rapid')).toHaveClass('polaris-badge-rapid-revision');
  });
});
