import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { Dialog } from '@/ui/Dialog';
import { PolarisMotionProvider } from '@/ui/motion';

describe('Dialog component', () => {
  afterEach(() => {
    document.body.style.overflow = '';
  });

  it('does not render when isOpen is false', () => {
    render(
      <Dialog isOpen={false} onClose={() => {}} title="Test Dialog">
        Content
      </Dialog>
    );
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('renders title and children when isOpen is true', () => {
    render(
      <Dialog isOpen={true} onClose={() => {}} title="Log New Mock">
        <p>Mock Form</p>
      </Dialog>
    );

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('Log New Mock')).toBeInTheDocument();
    expect(screen.getByText('Mock Form')).toBeInTheDocument();
  });

  it('calls onClose when Escape key is pressed', () => {
    const handleClose = vi.fn();
    render(
      <Dialog isOpen={true} onClose={handleClose} title="Escape Test">
        Content
      </Dialog>
    );

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(handleClose).toHaveBeenCalledTimes(1);
  });

  it('traps Tab and Shift+Tab focus, locks body overflow, and restores focus synchronously on Escape', () => {
    const DialogHarness: React.FC = () => {
      const [open, setOpen] = React.useState(false);
      return (
        <PolarisMotionProvider>
          <button type="button" onClick={() => setOpen(true)}>
            Open Modal
          </button>
          <Dialog isOpen={open} onClose={() => setOpen(false)} title="Trap Dialog">
            <input aria-label="First field" />
            <button type="button">Save</button>
          </Dialog>
        </PolarisMotionProvider>
      );
    };

    render(<DialogHarness />);

    const trigger = screen.getByRole('button', { name: 'Open Modal' });
    trigger.focus();
    fireEvent.click(trigger);

    const dialog = screen.getByRole('dialog', { name: 'Trap Dialog' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(document.body.style.overflow).toBe('hidden');
    expect(dialog.contains(document.activeElement)).toBe(true);

    const closeBtn = screen.getByRole('button', { name: 'Close dialog' });
    const saveBtn = screen.getByRole('button', { name: 'Save' });

    // Tab on last focusable element wraps to first
    saveBtn.focus();
    fireEvent.keyDown(dialog, { key: 'Tab', shiftKey: false });
    expect(document.activeElement).toBe(closeBtn);

    // Shift+Tab on first focusable element wraps to last
    closeBtn.focus();
    fireEvent.keyDown(dialog, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(saveBtn);

    // Escape unmounts synchronously, restores overflow and focus
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.body.style.overflow).toBe('');
    expect(document.activeElement).toBe(trigger);
  });

  it('assigns unique aria-labelledby IDs across multiple dialogs', () => {
    render(
      <>
        <Dialog isOpen={true} onClose={() => {}} title="Dialog One">
          One
        </Dialog>
        <Dialog isOpen={true} onClose={() => {}} title="Dialog Two">
          Two
        </Dialog>
      </>
    );

    const dialogs = screen.getAllByRole('dialog');
    expect(dialogs).toHaveLength(2);
    const id1 = dialogs[0]!.getAttribute('aria-labelledby');
    const id2 = dialogs[1]!.getAttribute('aria-labelledby');
    expect(id1).toBeTruthy();
    expect(id2).toBeTruthy();
    expect(id1).not.toBe(id2);
  });
});
