import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { StarMarker } from '@/ui/StarMarker';

describe('StarMarker component', () => {
  it('renders a geometric 4-point north star motif', () => {
    const { container } = render(<StarMarker size={24} />);
    const svg = container.querySelector('svg');
    expect(svg).toBeInTheDocument();
    expect(svg).toHaveAttribute('width', '24');
    expect(svg).toHaveAttribute('height', '24');

    const path = container.querySelector('path');
    expect(path).toBeInTheDocument();
    // Verify 4-point cardinal coordinates (North: 12,1; East: 23,12; South: 12,23; West: 1,12)
    expect(path?.getAttribute('d')).toContain('M12 1L14.2 9.8L23 12L14.2 14.2L12 23L9.8 14.2L1 12L9.8 9.8Z');
  });

  it('applies spin animation class when animate is true', () => {
    const { container } = render(<StarMarker animate />);
    const svg = container.querySelector('svg');
    expect(svg).toHaveClass('polaris-star-spin');
  });
});
