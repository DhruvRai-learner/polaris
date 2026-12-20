import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SettingsView } from '@/features/settings/SettingsView';
import { storageAdapter } from '@/data/storage/storage-adapter';
import { getStoredDeviceLayout, getStoredDeviceTheme } from '@/data/firestore/local-cache';

describe('SettingsView Style Atlas Switcher (M2)', () => {
  beforeEach(() => {
    storageAdapter.deleteAccountData();
  });

  it('renders all 8 Style Atlas themes, preserves Polaris Light/Dark accessible labels, and switches theme & layout', () => {
    render(<SettingsView />);

    expect(screen.getByRole('button', { name: /System Default/i })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: /Light \(Warm Cream Paper\)/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Dark \(Forest Warm Dark\)/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Swiss Tear-Sheet/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Bipolar Monochrome/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Carbon Obsidian/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Vintage Engineering Atlas/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Editorial Ivory & Burgundy/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Fountain-Pen Notebook/i })).toBeInTheDocument();

    const editorialBtn = screen.getByRole('button', { name: /Editorial Ivory & Burgundy/i });
    fireEvent.click(editorialBtn);
    expect(editorialBtn).toHaveAttribute('aria-pressed', 'true');
    expect(storageAdapter.getProfile().theme).toBe('editorial-ivory');
    expect(getStoredDeviceTheme()).toBe('editorial-ivory');

    const cardBtn = screen.getByRole('button', { name: /Classic Cards/i });
    fireEvent.click(cardBtn);
    expect(cardBtn).toHaveAttribute('aria-pressed', 'true');
    expect(storageAdapter.getProfile().layoutMode).toBe('card');
    expect(getStoredDeviceLayout()).toBe('card');
  });

  it('filters visible themes by All, Light, Dark, and Study categories', () => {
    render(<SettingsView />);

    const group = screen.getByRole('group', { name: /Theme category/i });
    fireEvent.click(within(group).getByRole('button', { name: /^Study$/i }));
    expect(screen.getByRole('button', { name: /Vintage Engineering Atlas/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Editorial Ivory & Burgundy/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Fountain-Pen Notebook/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Carbon Obsidian/i })).toBeNull();

    fireEvent.click(within(group).getByRole('button', { name: /^Dark$/i }));
    expect(screen.getByRole('button', { name: /Carbon Obsidian/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Swiss Tear-Sheet/i })).toBeNull();

    fireEvent.click(within(group).getByRole('button', { name: /^Light$/i }));
    expect(screen.getByRole('button', { name: /Swiss Tear-Sheet/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Carbon Obsidian/i })).toBeNull();

    fireEvent.click(within(group).getByRole('button', { name: /^All$/i }));
    expect(screen.getByRole('button', { name: /Carbon Obsidian/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Fountain-Pen Notebook/i })).toBeInTheDocument();
  });

  it('copies swatch hex via navigator.clipboard and falls back to execCommand on rejection', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      writable: true,
      configurable: true,
      value: { writeText },
    });

    render(<SettingsView />);

    const accentSwatch = screen.getByRole('button', { name: /#7a1f2b/i });
    fireEvent.click(accentSwatch);
    await act(async () => {
      await Promise.resolve();
    });

    expect(writeText).toHaveBeenCalledWith('#7a1f2b');
    expect(screen.getByText(/Copied #7a1f2b/i)).toBeInTheDocument();

    // Now test rejection fallback
    writeText.mockRejectedValueOnce(new Error('Clipboard blocked'));
    const execCommand = vi.fn().mockReturnValue(true);
    Object.defineProperty(document, 'execCommand', {
      writable: true,
      configurable: true,
      value: execCommand,
    });

    const swissSwatch = screen.getByRole('button', { name: /#b91c1c/i });
    fireEvent.click(swissSwatch);
    await act(async () => {
      await Promise.resolve();
    });

    expect(execCommand).toHaveBeenCalledWith('copy');
    expect(screen.getByText(/Copied #b91c1c/i)).toBeInTheDocument();
  });

  it('links theme metadata via aria-describedby while preserving aria-label and rejects whitespace-only display name with FieldError', () => {
    render(<SettingsView />);

    const editorialBtn = screen.getByRole('button', { name: /Editorial Ivory & Burgundy/i });
    const descId = editorialBtn.getAttribute('aria-describedby');
    expect(descId).toBeTruthy();
    const descEl = document.getElementById(descId!);
    expect(descEl).toBeInTheDocument();
    expect(descEl).toHaveTextContent(/Cormorant Garamond.*Manrope/i);

    const displayNameInput = screen.getByLabelText(/Display Name/i) as HTMLInputElement;
    fireEvent.change(displayNameInput, { target: { value: '   ' } });
    fireEvent.click(screen.getByRole('button', { name: /^Save$/i }));

    expect(displayNameInput).toHaveAttribute('aria-invalid', 'true');
    const nameErrId = displayNameInput.getAttribute('aria-describedby');
    expect(nameErrId).toBeTruthy();
    expect(document.getElementById(nameErrId!)).toHaveTextContent(/Display name cannot be empty/i);
    expect(storageAdapter.getProfile().displayName).not.toBe('');

    fireEvent.change(displayNameInput, { target: { value: 'Grace Hopper' } });
    fireEvent.click(screen.getByRole('button', { name: /^Save$/i }));
    expect(displayNameInput).not.toHaveAttribute('aria-invalid', 'true');
    expect(storageAdapter.getProfile().displayName).toBe('Grace Hopper');
  });
});
