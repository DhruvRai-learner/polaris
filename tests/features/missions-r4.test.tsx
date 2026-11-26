import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { MissionsView } from '@/features/missions/MissionsView';
import { storageAdapter } from '@/data/storage/storage-adapter';

describe('Missions Screen Features (R4)', () => {
  beforeEach(() => {
    storageAdapter.deleteAccountData();
    vi.useFakeTimers();
  });

  it('supports URL query parameter ?topicId= and auto-presents mission card', () => {
    render(
      <MemoryRouter initialEntries={['/missions?topicId=networks-kcl-kvl-theorems']}>
        <MissionsView />
      </MemoryRouter>
    );

    expect(screen.getByText(/KCL, KVL/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Accept mission/i })).toBeInTheDocument();
  });

  it('supports URL query parameter ?topic= by slug or topic name', () => {
    render(
      <MemoryRouter initialEntries={['/missions?topic=networks-kcl-kvl-theorems']}>
        <MissionsView />
      </MemoryRouter>
    );

    expect(screen.getByText(/KCL, KVL/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Accept mission/i })).toBeInTheDocument();
  });

  it('applies 320ms draw settle animation when topic draw completes', () => {
    const { container } = render(
      <MemoryRouter>
        <MissionsView />
      </MemoryRouter>
    );

    const drawBtn = screen.getByRole('button', { name: /Draw a Topic/i });
    fireEvent.click(drawBtn);

    // During drawing (800ms)
    act(() => {
      vi.advanceTimersByTime(400);
    });

    // Fast-forward to 800ms when topic is selected
    act(() => {
      vi.advanceTimersByTime(400);
    });

    // Mission card should now have the settling class
    const card = container.querySelector('.mission-card--settling');
    expect(card).not.toBeNull();

    // After 320ms, settling finishes
    act(() => {
      vi.advanceTimersByTime(320);
    });

    expect(container.querySelector('.mission-card--settling')).toBeNull();
  });

  it('guards against double-submit on rapid repeated clicks', () => {
    render(
      <MemoryRouter initialEntries={['/missions?topicId=networks-kcl-kvl-theorems']}>
        <MissionsView />
      </MemoryRouter>
    );

    const acceptBtn = screen.getByRole('button', { name: /Accept mission/i });

    // Rapid double-click
    fireEvent.click(acceptBtn);
    fireEvent.click(acceptBtn);
    fireEvent.click(acceptBtn);

    // Verify only 1 run was created
    const runs = storageAdapter.getRuns();
    expect(runs).toHaveLength(1);

    // Verify only 1 run_started event was logged
    const events = storageAdapter.getEvents().filter((e) => e.kind === 'run_started');
    expect(events).toHaveLength(1);
  });
});
