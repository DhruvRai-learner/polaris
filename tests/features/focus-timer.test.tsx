import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { FocusView } from '@/features/focus/FocusView';
import { storageAdapter } from '@/data/storage/storage-adapter';

describe('FocusView Timer & Ring (R2)', () => {
  beforeEach(() => {
    storageAdapter.deleteAccountData();
    vi.useFakeTimers();
  });

  it('renders inline SVG circular countdown ring with stroke-dasharray and dynamic stroke-dashoffset', () => {
    // Start a 60-minute mission run
    storageAdapter.startRun({
      id: 'run-ring-test',
      kind: 'free',
      taskLabel: 'Ring test',
      startedAt: new Date().toISOString(),
      deadlineAt: new Date(Date.now() + 60 * 60_000).toISOString(),
      limitMinutes: 60,
      awayMs: 0,
    });

    render(<FocusView />);

    // SVG ring exists
    const ringSvg = screen.getByTestId('focus-countdown-ring');
    expect(ringSvg).toBeInTheDocument();
    expect(ringSvg).toHaveAttribute('viewBox', '0 0 240 240');

    // Progress circle exists
    const circle = screen.getByTestId('focus-countdown-circle');
    expect(circle).toBeInTheDocument();

    const expectedCircumference = 2 * Math.PI * 96;
    expect(Number(circle.getAttribute('stroke-dasharray'))).toBeCloseTo(expectedCircumference, 1);

    // Initial offset should be near 0 since 100% time remains
    const initialOffset = Number(circle.getAttribute('stroke-dashoffset'));
    expect(initialOffset).toBeCloseTo(0, 0);

    // Advance 30 minutes (50% elapsed)
    act(() => {
      vi.advanceTimersByTime(30 * 60 * 1000);
    });

    // Offset should now be ~50% of circumference
    const halfwayOffset = Number(circle.getAttribute('stroke-dashoffset'));
    expect(halfwayOffset).toBeCloseTo(expectedCircumference * 0.5, 0);
  });

  it('immediately resyncs clock and state upon window focus and visibility change', () => {
    storageAdapter.startRun({
      id: 'run-resync-test',
      kind: 'free',
      taskLabel: 'Resync test',
      startedAt: new Date().toISOString(),
      deadlineAt: new Date(Date.now() + 60 * 60_000).toISOString(),
      limitMinutes: 60,
      awayMs: 0,
    });

    render(<FocusView />);

    // Simulate window focus event
    act(() => {
      window.dispatchEvent(new Event('focus'));
    });

    expect(screen.getByText(/Active Session/i)).toBeInTheDocument();

    // Simulate tab regaining visibility
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    expect(screen.getByText(/Active Session/i)).toBeInTheDocument();
  });

  it('fits hour-format digits inside the ring and returns to the large minute display below one hour', () => {
    const start = Date.now();
    storageAdapter.startRun({
      id: 'run-hour-format', kind: 'free', taskLabel: 'Revision',
      startedAt: new Date(start).toISOString(),
      deadlineAt: new Date(start + 95 * 60_000).toISOString(), limitMinutes: 95, awayMs: 0,
    });
    vi.setSystemTime(start + 3_000);
    render(<FocusView />);
    expect(screen.getByText('1:34:57')).toHaveClass('focus-timer-digits--hours');
    vi.setSystemTime(start + 35 * 60_000 + 1_000);
    fireEvent.focus(window);
    expect(screen.getByText('59:59')).not.toHaveClass('focus-timer-digits--hours');
  });

  it('auto-abandons stale runs older than 24 hours dynamically on tick', () => {
    const started = new Date(Date.now() - 26 * 60 * 60_000).toISOString();
    const deadline = new Date(Date.now() - 25 * 60 * 60_000).toISOString(); // 25 hours ago

    storageAdapter.startRun({
      id: 'run-stale-focus',
      kind: 'free',
      taskLabel: 'Stale run',
      startedAt: started,
      deadlineAt: deadline,
      limitMinutes: 60,
      awayMs: 0,
    });

    render(<FocusView />);

    // On tick or check, stale run should be abandoned
    act(() => {
      vi.advanceTimersByTime(2000);
    });

    // Launcher should now be shown because active run expired >24h
    expect(screen.getByText(/Start a Free Study Task/i)).toBeInTheDocument();
    expect(storageAdapter.getActiveRun()).toBeNull();
  });

  it('renders error StateBlock with Retry button on load error and recovers', () => {
    const getActiveRunSpy = vi.spyOn(storageAdapter, 'getActiveRun');
    getActiveRunSpy.mockImplementationOnce(() => {
      throw new Error('Database read timeout');
    });

    render(<FocusView />);

    // Shows StateBlock error
    expect(screen.getByText(/Failed to Load Focus Session/i)).toBeInTheDocument();
    expect(screen.getByText(/Database read timeout/i)).toBeInTheDocument();

    const retryBtn = screen.getByRole('button', { name: /Retry/i });
    expect(retryBtn).toBeInTheDocument();

    // On retry, getActiveRun returns normally
    fireEvent.click(retryBtn);

    // Error goes away, showing free task launcher
    expect(screen.queryByText(/Failed to Load Focus Session/i)).not.toBeInTheDocument();
    expect(screen.getByText(/Start a Free Study Task/i)).toBeInTheDocument();

    getActiveRunSpy.mockRestore();
  });

  it('renders error StateBlock with Retry button on persistent storage failure and recovers upon retry', () => {
    const getActiveRunSpy = vi.spyOn(storageAdapter, 'getActiveRun');
    let fail = true;
    getActiveRunSpy.mockImplementation(() => {
      if (fail) {
        throw new Error('Persistent Storage Failure');
      }
      return null;
    });

    render(<FocusView />);

    // Proves StateBlock renders on persistent mount failure without crashing React
    expect(screen.getByText(/Failed to Load Focus Session/i)).toBeInTheDocument();
    expect(screen.getByText(/Persistent Storage Failure/i)).toBeInTheDocument();

    const retryBtn = screen.getByRole('button', { name: /Retry/i });
    expect(retryBtn).toBeInTheDocument();

    // Clicking retry while still failing keeps StateBlock rendered cleanly
    fireEvent.click(retryBtn);
    expect(screen.getByText(/Failed to Load Focus Session/i)).toBeInTheDocument();
    expect(screen.getByText(/Persistent Storage Failure/i)).toBeInTheDocument();

    // Storage recovers
    fail = false;
    fireEvent.click(retryBtn);

    // Error goes away, showing free task launcher
    expect(screen.queryByText(/Failed to Load Focus Session/i)).not.toBeInTheDocument();
    expect(screen.getByText(/Start a Free Study Task/i)).toBeInTheDocument();

    getActiveRunSpy.mockRestore();
  });
});
