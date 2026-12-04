import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import {
  ActiveRecall,
  ActiveRecallGroup,
  RevealAllButton,
  useActiveRecallGroup,
} from '@/ui/ActiveRecall';
import { KaTeXView } from '@/ui/KaTeXView';
import { PolarisMotionProvider } from '@/ui/motion';

describe('ActiveRecall and ActiveRecallGroup', () => {
  it('starts occluded by default with aria-expanded=false, keeps DOM mounted, and toggles on click', () => {
    const onToggle = vi.fn();
    const { container } = render(
      <ActiveRecall label="Step 1" onToggle={onToggle}>
        <KaTeXView content="$V_{th} = I_{sc} R_{th}$" inline />
      </ActiveRecall>,
    );

    const toggle = screen.getByRole('button', { name: 'Reveal Step 1' });
    expect(toggle).toHaveAttribute('type', 'button');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle).toHaveClass('polaris-recall-toggle');

    const contentId = toggle.getAttribute('aria-controls');
    expect(contentId).toBeTruthy();
    const contentEl = document.getElementById(contentId!);
    expect(contentEl).not.toBeNull();
    expect(contentEl).toHaveAttribute('aria-hidden', 'true');
    expect(contentEl).toHaveAttribute('inert');
    expect(contentEl).toHaveClass('polaris-recall-content', 'polaris-recall-content--occluded');

    // KaTeX node remains mounted in DOM while visually occluded
    expect(container.querySelector('.katex')).not.toBeNull();

    // Native button focusability & click toggle preserves same DOM button node
    toggle.focus();
    expect(document.activeElement).toBe(toggle);
    fireEvent.click(toggle);

    expect(onToggle).toHaveBeenCalledWith(true);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(toggle.textContent).toBe('Hide Step 1');
    expect(contentEl).toHaveAttribute('aria-hidden', 'false');
    expect(contentEl).not.toHaveAttribute('inert');
    expect(contentEl).toHaveClass('polaris-recall-content', 'polaris-recall-content--revealed');

    fireEvent.click(toggle);
    expect(onToggle).toHaveBeenCalledWith(false);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle.textContent).toBe('Reveal Step 1');
    expect(contentEl).toHaveAttribute('aria-hidden', 'true');
  });

  it('coordinates Reveal All / Hide All across ActiveRecallGroup items', () => {
    render(
      <ActiveRecallGroup showToolbar>
        <ActiveRecall label="Prompt A">Answer A</ActiveRecall>
        <ActiveRecall label="Prompt B">Answer B</ActiveRecall>
      </ActiveRecallGroup>,
    );

    const toggleAll = screen.getByRole('button', { name: 'Reveal All' });
    expect(toggleAll).toHaveClass('polaris-recall-toggle-all');

    const btnA = screen.getByRole('button', { name: 'Reveal Prompt A' });
    const btnB = screen.getByRole('button', { name: 'Reveal Prompt B' });
    expect(btnA).toHaveAttribute('aria-expanded', 'false');
    expect(btnB).toHaveAttribute('aria-expanded', 'false');

    // Revealing one leaves Reveal All until all items are revealed
    fireEvent.click(btnA);
    expect(btnA).toHaveAttribute('aria-expanded', 'true');
    expect(btnB).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByRole('button', { name: 'Reveal All' })).toBeInTheDocument();

    // Revealing the second flips toolbar button to Hide All
    fireEvent.click(btnB);
    expect(btnB).toHaveAttribute('aria-expanded', 'true');
    const hideAll = screen.getByRole('button', { name: 'Hide All' });

    // Hide All collapses all items
    fireEvent.click(hideAll);
    expect(btnA).toHaveAttribute('aria-expanded', 'false');
    expect(btnB).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByRole('button', { name: 'Reveal All' })).toBeInTheDocument();

    // Reveal All expands all items
    fireEvent.click(screen.getByRole('button', { name: 'Reveal All' }));
    expect(btnA).toHaveAttribute('aria-expanded', 'true');
    expect(btnB).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: 'Hide All' })).toBeInTheDocument();
  });

  it('supports controlled revealed state and external RevealAllButton placement', () => {
    const ControlledHarness: React.FC = () => {
      const [open, setOpen] = React.useState(false);
      return (
        <ActiveRecallGroup>
          <RevealAllButton />
          <ActiveRecall label="Controlled" revealed={open} onToggle={setOpen}>
            Controlled content
          </ActiveRecall>
        </ActiveRecallGroup>
      );
    };

    render(<ControlledHarness />);
    const toggleAll = screen.getByRole('button', { name: 'Reveal All' });
    const itemBtn = screen.getByRole('button', { name: 'Reveal Controlled' });

    fireEvent.click(toggleAll);
    expect(itemBtn).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: 'Hide All' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Hide All' }));
    expect(itemBtn).toHaveAttribute('aria-expanded', 'false');
  });

  it('respects PolarisMotionProvider, reduced motion, and works safely without a provider', () => {
    const GroupProbe: React.FC = () => {
      const group = useActiveRecallGroup();
      return <span data-testid="probe">{group ? 'in-group' : 'no-group'}</span>;
    };

    // Outside PolarisMotionProvider and ActiveRecallGroup
    const { unmount } = render(
      <>
        <GroupProbe />
        <RevealAllButton />
        <ActiveRecall label="Motionless">Content</ActiveRecall>
      </>,
    );
    expect(screen.getByTestId('probe')).toHaveTextContent('no-group');
    expect(screen.getByRole('button', { name: 'Reveal All' })).toBeDisabled();
    const motionlessContent = document.getElementById(
      screen.getByRole('button', { name: 'Reveal Motionless' }).getAttribute('aria-controls')!,
    );
    expect(motionlessContent).toHaveClass('polaris-recall-content--instant');
    unmount();

    // Inside PolarisMotionProvider with prefers-reduced-motion: reduce
    const matchMediaSpy = vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
      matches: query === '(prefers-reduced-motion: reduce)',
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));

    render(
      <PolarisMotionProvider>
        <ActiveRecall label="Reduced">Reduced content</ActiveRecall>
      </PolarisMotionProvider>,
    );
    const reducedContent = document.getElementById(
      screen.getByRole('button', { name: 'Reveal Reduced' }).getAttribute('aria-controls')!,
    );
    expect(reducedContent).toHaveClass('polaris-recall-content--instant');
    matchMediaSpy.mockRestore();
  });
});
