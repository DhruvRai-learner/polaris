import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { WikilinkText } from '@/ui/WikilinkText';
import type { WikilinkResolutionContext } from '@/domain/smart-notes';

const LocationProbe: React.FC = () => {
  const location = useLocation();
  return <span data-testid="location-probe">{`${location.pathname}${location.search}`}</span>;
};

const sampleContext: WikilinkResolutionContext = {
  topics: [
    {
      id: 'networks-kcl-kvl-theorems',
      subjectId: 'networks',
      name: 'KCL, KVL, Thevenin & Norton Theorems',
      lectureTotal: 6,
      order: 1,
    },
  ],
  subjects: [
    {
      id: 'networks',
      examId: 'gate-ece',
      name: 'Network Theory',
      tier: 'Tier 1',
    },
  ],
  missions: [
    {
      id: 'mission-thevenin',
      topicId: 'networks-kcl-kvl-theorems',
      reviewStatus: 'reviewed',
      why: 'Core circuit equivalence',
      scope: { in: ['Thevenin'], out: [] },
      startHere: 'Check dependent sources',
      studySteps: [],
      practice: { topicId: 'networks-kcl-kvl-theorems', questionCount: 5, secondsPerQuestion: 120 },
      outcome: 'Compute Rth reliably',
      test: { questionCount: 3, secondsPerQuestion: 120, passPercent: 67 },
      parMinutes: 45,
    },
  ],
  blunders: [
    {
      id: 'custom-blunder-1',
      source: 'custom',
      sourceId: 'custom-blunder-1',
      subject: 'Networks',
      errorType: 'Formula',
      title: 'Dependent Source Rth Trap',
      note: 'Use 1V test source.',
      resolved: false,
      canDelete: true,
      createdAt: '2026-01-01T00:00:00.000Z',
    },
  ],
};

describe('WikilinkText', () => {
  it('navigates resolved topic, title, mission, subject, and blunder links inside MemoryRouter', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <LocationProbe />
        <WikilinkText
          rawTarget="networks-kcl-kvl-theorems"
          displayLabel="By Topic ID"
          context={sampleContext}
        />
        <WikilinkText
          rawTarget="KCL, KVL, Thevenin & Norton Theorems"
          displayLabel="By Title"
          context={sampleContext}
        />
        <WikilinkText
          rawTarget="mission:mission-thevenin"
          displayLabel="By Mission"
          context={sampleContext}
        />
        <WikilinkText
          rawTarget="subject:Network Theory"
          displayLabel="By Subject"
          context={sampleContext}
        />
        <WikilinkText
          rawTarget="blunder:custom-blunder-1"
          displayLabel="By Blunder"
          context={sampleContext}
        />
      </MemoryRouter>,
    );

    const byId = screen.getByRole('button', { name: 'By Topic ID' });
    expect(byId).toHaveClass('polaris-wikilink');
    fireEvent.click(byId);
    expect(screen.getByTestId('location-probe')).toHaveTextContent(
      '/missions?topicId=networks-kcl-kvl-theorems',
    );

    fireEvent.click(screen.getByRole('button', { name: 'By Title' }));
    expect(screen.getByTestId('location-probe')).toHaveTextContent(
      '/missions?topicId=networks-kcl-kvl-theorems',
    );

    fireEvent.click(screen.getByRole('button', { name: 'By Mission' }));
    expect(screen.getByTestId('location-probe')).toHaveTextContent(
      '/missions?topicId=networks-kcl-kvl-theorems',
    );

    fireEvent.click(screen.getByRole('button', { name: 'By Subject' }));
    expect(screen.getByTestId('location-probe')).toHaveTextContent(
      '/practice?tab=subject&subjectId=networks',
    );

    fireEvent.click(screen.getByRole('button', { name: 'By Blunder' }));
    expect(screen.getByTestId('location-probe')).toHaveTextContent(
      '/tracker?tab=blunders&blunderId=custom-blunder-1',
    );
  });

  it('works safely outside a Router context and invokes onNavigate when provided', () => {
    const onNavigate = vi.fn();
    render(
      <>
        <WikilinkText
          rawTarget="networks-kcl-kvl-theorems"
          displayLabel="Topic Without Router"
          context={sampleContext}
          onNavigate={onNavigate}
        />
        <WikilinkText
          rawTarget="nonexistent-topic-xyz"
          displayLabel="nonexistent-topic-xyz"
          context={sampleContext}
        />
      </>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Topic Without Router' }));
    expect(onNavigate).toHaveBeenCalledWith('/missions?topicId=networks-kcl-kvl-theorems');

    const unresolved = screen.getByRole('button', { name: 'nonexistent-topic-xyz (unlinked)' });
    expect(unresolved).toHaveClass('polaris-wikilink--unresolved');
    expect(unresolved).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(unresolved);
    expect(unresolved).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('status')).toHaveTextContent(
      "Unlinked reference: 'nonexistent-topic-xyz' does not match a syllabus topic, mission, or blunder entry.",
    );

    const trackerLink = screen.getByRole('link', { name: 'Open Tracker' });
    expect(trackerLink).toHaveAttribute('href', '/tracker');

    fireEvent.keyDown(unresolved, { key: 'Escape' });
    expect(unresolved).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('navigates to /tracker from unresolved popover inside MemoryRouter', () => {
    render(
      <MemoryRouter initialEntries={['/missions']}>
        <LocationProbe />
        <WikilinkText
          rawTarget="missing-ref"
          displayLabel="missing-ref"
          context={sampleContext}
        />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'missing-ref (unlinked)' }));
    fireEvent.click(screen.getByRole('button', { name: 'Open Tracker' }));
    expect(screen.getByTestId('location-probe')).toHaveTextContent('/tracker');
  });

  it('renders XSS payloads as inert React text with zero javascript hrefs or HTML injection', () => {
    const { container } = render(
      <>
        <WikilinkText
          rawTarget="<img src=x onerror=alert(1)>"
          displayLabel="<img src=x onerror=alert(1)>"
          context={sampleContext}
        />
        <WikilinkText
          rawTarget="javascript:alert(1)"
          displayLabel="javascript:alert(1)"
          context={sampleContext}
        />
      </>,
    );

    expect(container.querySelectorAll('img')).toHaveLength(0);
    expect(container.querySelectorAll('[onerror]')).toHaveLength(0);
    expect(container.querySelectorAll('a[href^="javascript:"]')).toHaveLength(0);
    expect(
      screen.getByRole('button', { name: '<img src=x onerror=alert(1)> (unlinked)' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'javascript:alert(1) (unlinked)' }),
    ).toBeInTheDocument();
  });
});
