import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { StateBlock } from '@/ui/StateBlock';

describe('StateBlock UI component', () => {
  it('renders loading skeleton with polite status role', () => {
    render(<StateBlock kind="loading" title="Loading study content..." />);
    const status = screen.getByRole('status');
    expect(status).toBeInTheDocument();
    expect(screen.getByText('Loading study content...')).toHaveClass('sr-only');
  });

  it('renders empty state with status role and optional action', () => {
    render(
      <StateBlock
        kind="empty"
        title="No items found"
        body="Try adjusting your filter options."
        action={<button>Reset</button>}
      />
    );
    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(screen.getByText('No items found')).toBeInTheDocument();
    expect(screen.getByText('Try adjusting your filter options.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reset' })).toBeInTheDocument();
  });

  it('renders error state with alert role and error modifier', () => {
    const { container } = render(
      <StateBlock
        kind="error"
        title="Failed to load paper"
        body="Network connection was lost."
      />
    );
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByText('Failed to load paper')).toBeInTheDocument();
    expect(container.querySelector('.state-block--error')).toBeInTheDocument();
  });
});
