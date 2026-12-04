import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { DiagramModal } from '@/features/practice/DiagramModal';
import { PolarisMotionProvider } from '@/ui/motion';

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

  it('unmounts role="dialog" synchronously on Close and Escape inside PolarisMotionProvider', () => {
    const Harness = () => {
      const [img, setImg] = useState<{ src: string; alt: string } | null>({
        src: '/circuit.png',
        alt: 'Sync Circuit',
      });
      return (
        <PolarisMotionProvider>
          <button type="button" onClick={() => setImg({ src: '/circuit.png', alt: 'Sync Circuit' })}>
            Reopen
          </button>
          <DiagramModal image={img} onClose={() => setImg(null)} />
        </PolarisMotionProvider>
      );
    };

    render(<Harness />);
    expect(screen.getByRole('dialog', { name: /Enlarged diagram/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Close/i }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.body.style.overflow).toBe('');

    fireEvent.click(screen.getByRole('button', { name: /Reopen/i }));
    expect(screen.getByRole('dialog', { name: /Enlarged diagram/i })).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.body.style.overflow).toBe('');
  });

  it('does not steal focus or re-run effect when onClose identity changes while image stays open', () => {
    const img = { src: '/circuit.png', alt: 'Stable Circuit' };
    const firstOnClose = vi.fn();
    const secondOnClose = vi.fn();

    const addSpy = vi.spyOn(window, 'addEventListener');

    const { rerender } = render(
      <div>
        <button type="button">Outside control</button>
        <DiagramModal image={img} onClose={firstOnClose} />
      </div>
    );

    const closeBtn = screen.getByRole('button', { name: /Close/i });
    const outsideBtn = screen.getByRole('button', { name: /Outside control/i });
    expect(document.activeElement).toBe(closeBtn);

    const keydownRegistrationsBefore = addSpy.mock.calls.filter(([type]) => type === 'keydown').length;

    // Move focus to another control while the modal remains open
    outsideBtn.focus();
    expect(document.activeElement).toBe(outsideBtn);

    // Rerender with a new onClose function identity (simulating 1 Hz parent timer ticks)
    rerender(
      <div>
        <button type="button">Outside control</button>
        <DiagramModal image={img} onClose={secondOnClose} />
      </div>
    );

    // Focus must NOT be stolen back to Close and keydown listener must NOT be re-registered
    expect(document.activeElement).toBe(outsideBtn);
    expect(document.body.style.overflow).toBe('hidden');
    const keydownRegistrationsAfter = addSpy.mock.calls.filter(([type]) => type === 'keydown').length;
    expect(keydownRegistrationsAfter).toBe(keydownRegistrationsBefore);

    // Pressing Escape still invokes the latest onClose callback
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(firstOnClose).not.toHaveBeenCalled();
    expect(secondOnClose).toHaveBeenCalledTimes(1);

    addSpy.mockRestore();
  });
});
