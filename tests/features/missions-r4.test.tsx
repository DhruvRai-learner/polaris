import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { MissionsView } from '@/features/missions/MissionsView';
import { SkillsView } from '@/features/skills/SkillsView';
import { storageAdapter } from '@/data/storage/storage-adapter';
import { readFileSync } from 'node:fs';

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

    expect(screen.getByRole('heading', { name: /KCL, KVL/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Accept mission/i })).toBeInTheDocument();
  });

  it('supports URL query parameter ?topic= by slug or topic name', () => {
    render(
      <MemoryRouter initialEntries={['/missions?topic=networks-kcl-kvl-theorems']}>
        <MissionsView />
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { name: /KCL, KVL/i })).toBeInTheDocument();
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

  it('uses syllabus names in the scaffold, intuition and activity stream, and omits generic rationales', () => {
    const id = 'digital-sequential-logic-fsm';
    const title = 'Sequential Logic: Flip-Flops & Finite State Machines';
    const mission = render(
      <MemoryRouter initialEntries={['/missions?topicId=' + id]}><MissionsView /></MemoryRouter>
    );
    expect(screen.getByRole('button', { name: title })).toBeInTheDocument();
    expect(screen.getByText('Explain ' + title, { exact: false })).toBeInTheDocument();
    expect(mission.container).not.toHaveTextContent(/digital-sequential-logic-fsm|Draft, not reviewed|is a key requirement/);
    mission.unmount();
    storageAdapter.appendEvent({ id: 'mission-start', kind: 'run_started', at: new Date().toISOString(), payload: { topicId: id } });
    render(<SkillsView />);
    expect(screen.getByText('Topic: ' + title)).toBeInTheDocument();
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

  it('retargets inline disclosures on a quick toggle and starts the chosen mission step in Focus', () => {
    function Destination() {
      const location = useLocation();
      return <output>{location.pathname + location.hash}</output>;
    }
    render(
      <MemoryRouter initialEntries={['/missions?topicId=digital-sequential-logic-fsm']}>
        <Routes>
          <Route path="/missions" element={<MissionsView />} />
          <Route path="/focus" element={<Destination />} />
        </Routes>
      </MemoryRouter>
    );
    const step = screen.getByRole('button', { name: /Step 2: Archetype Problem Solving/i });
    const region = document.getElementById(step.getAttribute('aria-controls')!)!;
    step.focus();
    expect(step).toHaveFocus();
    expect(region).toHaveAttribute('inert');
    fireEvent.click(step);
    expect(step).toHaveAttribute('aria-expanded', 'true');
    const action = screen.getByRole('button', { name: 'Start Focus' });
    action.focus();
    fireEvent.keyDown(action, { key: 'Escape' });
    expect(step).toHaveFocus();
    expect(region).toHaveAttribute('aria-hidden', 'true');
    fireEvent.click(step);
    expect(region).not.toHaveAttribute('inert');
    fireEvent.click(screen.getByRole('button', { name: 'Start Focus' }));
    act(() => vi.advanceTimersByTime(501));
    expect(screen.getByText('/focus#mission-step-2')).toBeInTheDocument();
    expect(storageAdapter.getActiveRun()?.topicId).toBe('digital-sequential-logic-fsm');
  });

  it('disables both detail and chevron transitions in the reduced-motion stylesheet', () => {
    const style = document.createElement('style');
    style.textContent = readFileSync('src/ui/StudyDisclosure.css', 'utf8');
    document.head.append(style);
    try {
      const media = Array.from(style.sheet!.cssRules).find(
        (rule) => rule.cssText.startsWith('@media (prefers-reduced-motion: reduce)')
      ) as CSSMediaRule;
      expect(media.media.mediaText).toBe('(prefers-reduced-motion: reduce)');
      const rule = media.cssRules[0] as CSSStyleRule;
      expect(rule.selectorText).toContain('.study-disclosure-panel');
      expect(rule.selectorText).toContain('.study-disclosure-trigger svg');
      expect(rule.style.getPropertyValue('transition')).toBe('none');
    } finally {
      style.remove();
    }
  });
});
