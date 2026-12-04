import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/react';
import {
  coldStartReloadApp,
  mountApp,
  navigateViaShell,
  resetE2EState,
} from './helpers/e2e-harness';

describe('E2E: 7-Track Electronics Unified Preparation & Cold Reload Persistence', () => {
  beforeEach(() => {
    resetE2EState();
  });

  it('persists track selection, shared checklist updates, sheet deep-links, outside practice logs, and theme choice across routes and cold reload', async () => {
    const firstRender = mountApp('/');

    // 1. Activate ISRO ICRB on Today (CountdownView)
    fireEvent.click(screen.getByRole('button', { name: /ISRO ICRB/i }));
    expect(screen.getByRole('button', { name: /ISRO ICRB/i })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    // 2. Navigate to Tracker -> Multi-Exam Checklist -> mark Linear algebra Studied & navigate to linked Revision Sheet
    navigateViaShell(/^Tracker$/i);
    fireEvent.click(screen.getByRole('tab', { name: /Multi-Exam Checklist/i }));
    const algebraGroup = screen.getByRole('group', { name: /Study state for Linear algebra/i });
    fireEvent.click(within(algebraGroup).getByRole('button', { name: 'Studied' }));

    fireEvent.click(screen.getByRole('link', { name: /Sheet: Linear Algebra/i }));
    const sheetsNav = screen.getByRole('navigation', { name: /Revision sheets/i });
    expect(sheetsNav.querySelector('[aria-current="page"]')).toHaveTextContent('Linear Algebra');
    expect(window.location.pathname).toBe('/sheets/linear-algebra');

    // 3. Navigate to Practice -> Outside Log -> log an ISRO session
    navigateViaShell(/^Practice$/i);
    fireEvent.click(screen.getByRole('tab', { name: /Outside Log/i }));
    fireEvent.change(screen.getByLabelText(/Source or Session Label/i), {
      target: { value: 'ISRO SC Official Paper 2020' },
    });
    fireEvent.change(screen.getByLabelText(/Exam Track/i), { target: { value: 'isro-sc' } });
    fireEvent.change(screen.getByLabelText(/Questions Attempted/i), { target: { value: '40' } });
    fireEvent.change(screen.getByLabelText(/Correct Count/i), { target: { value: '34' } });
    fireEvent.click(screen.getByRole('button', { name: /Log Practice Session/i }));
    expect(screen.getByText('ISRO SC Official Paper 2020')).toBeInTheDocument();

    // 4. Switch Style Atlas theme on Settings to carbon-obsidian
    navigateViaShell(/^Settings$/i);
    fireEvent.click(screen.getByRole('button', { name: /Carbon Obsidian/i }));
    expect(document.documentElement.getAttribute('data-theme')).toBe('carbon-obsidian');

    // 5. Cold reload entire app and verify state survived intact
    firstRender.unmount();
    const reloaded = await coldStartReloadApp('/');
    expect(document.documentElement.getAttribute('data-theme')).toBe('carbon-obsidian');
    expect(reloaded.storageAdapter.getSelectedTrackIds()).toEqual(['gate-ec', 'isro-sc']);
    expect(
      reloaded.storageAdapter.getTrackWorkspaceState().studyStates.get('algebra'),
    ).toBe('Studied');
    expect(
      reloaded.storageAdapter
        .getTrackWorkspaceState()
        .practice.some((r) => r.label === 'ISRO SC Official Paper 2020' && r.exam === 'isro-sc'),
    ).toBe(true);
  });
});
