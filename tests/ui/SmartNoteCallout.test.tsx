import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { SmartNoteCallout, type SmartNoteCalloutKind } from '@/ui/SmartNoteCallout';
import { NoteTierBadge } from '@/ui/Badge';

const UI_EMOJI_PATTERN = /[\u{1F300}-\u{1FAFF}]/u;

describe('SmartNoteCallout', () => {
  const kinds: { kind: SmartNoteCalloutKind; title: string }[] = [
    { kind: 'feynman', title: 'Feynman Gap-Check' },
    { kind: 'trap', title: 'Mistake / Trap Warning' },
    { kind: 'soi', title: 'Structure of Information (SOI)' },
    { kind: 'summary', title: 'Core Summary' },
  ];

  it('renders all four callout kinds as accessible aside landmarks with zero emojis', () => {
    for (const { kind, title } of kinds) {
      const { container, unmount } = render(
        <SmartNoteCallout
          kind={kind}
          title={title}
          badge={<NoteTierBadge tier="permanent" />}
          className="extra-callout"
        >
          <p>Body for {kind}</p>
        </SmartNoteCallout>,
      );

      const aside = screen.getByRole('complementary', { name: title });
      expect(aside).toBeInTheDocument();
      expect(aside).toHaveClass('polaris-callout', `polaris-callout--${kind}`, 'extra-callout');
      expect(screen.getByText('Permanent / Atomic')).toBeInTheDocument();
      expect(screen.getByText(`Body for ${kind}`)).toBeInTheDocument();
      expect(UI_EMOJI_PATTERN.test(container.textContent || '')).toBe(false);
      unmount();
    }
  });

  it('supports ReactNode titles such as a form label without colliding on getByLabelText', () => {
    render(
      <SmartNoteCallout
        kind="feynman"
        title={<label htmlFor="callout-input">Feynman Gap-Check (Plain Intuition)</label>}
      >
        <textarea id="callout-input" />
      </SmartNoteCallout>,
    );

    expect(screen.getByText(/Feynman Gap-Check/i)).toBeInTheDocument();
    const input = screen.getByLabelText(/Feynman Gap-Check/i);
    expect(input).toHaveAttribute('id', 'callout-input');
  });
});
