import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { DiagramModal } from '@/features/practice/DiagramModal';

describe('DiagramModal component', () => {
  it('does not render when image is null', () => {
    const handleClose = vi.fn();
    render(<DiagramModal image={null} onClose={handleClose} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('renders image with accessible alt text and handles Close button', () => {
    const handleClose = vi.fn();
    render(
      <DiagramModal
        image={{ src: '/sample-circuit.png', alt: 'Operational Amplifier Schematic' }}
        onClose={handleClose}
      />
    );

    const dialog = screen.getByRole('dialog', { name: /Enlarged diagram/i });
    expect(dialog).toBeInTheDocument();

    const img = screen.getByAltText('Operational Amplifier Schematic');
    expect(img).toBeInTheDocument();
    expect(img).toHaveAttribute('src', '/sample-circuit.png');

    const closeBtn = screen.getByRole('button', { name: /Close/i });
    fireEvent.click(closeBtn);
    expect(handleClose).toHaveBeenCalledTimes(1);
  });

  it('closes on Escape key press', () => {
    const handleClose = vi.fn();
    render(
      <DiagramModal
        image={{ src: '/circuit.png', alt: 'Test Circuit' }}
        onClose={handleClose}
      />
    );

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(handleClose).toHaveBeenCalledTimes(1);
  });
});
