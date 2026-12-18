import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { CommandSearch } from '@/app/CommandSearch';
import { contentLoader } from '@/data/content/loader';
import { storageAdapter } from '@/data/storage/storage-adapter';
import { TopicStatusBadges } from '@/ui/Badge';

function Route() {
  const location = useLocation();
  return (
    <output aria-label="Selected destination">
      {location.pathname + location.search}
    </output>
  );
}

function mount() {
  render(
    <MemoryRouter>
      <CommandSearch />
      <Route />
    </MemoryRouter>,
  );
}

describe('command search', () => {
  it('opens with either shortcut, navigates results and restores focus on Escape', () => {
    mount();
    const trigger = screen.getByRole('button', { name: /Search topics/ });
    trigger.focus();
    fireEvent.keyDown(window, { key: 'k', metaKey: true });
    const field = screen.getByRole('combobox');
    expect(field).toHaveFocus();
    fireEvent.change(field, { target: { value: 'formula sheets' } });
    const options = screen.getAllByRole('option');
    expect(options.length).toBeGreaterThan(1);
    fireEvent.keyDown(field, { key: 'ArrowDown' });
    expect(options[1]).toHaveAttribute('aria-selected', 'true');
    fireEvent.keyDown(field, { key: 'ArrowUp' });
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(screen.getByLabelText('Selected destination')).toHaveTextContent(
      '/sheets/' + contentLoader.getRevisionSheets()[0]!.id,
    );
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    fireEvent.change(screen.getByRole('combobox'), {
      target: { value: 'no such search result' },
    });
    expect(screen.getByText(/No matches/)).toBeVisible();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(trigger).toHaveFocus();
  });

  it('links each topic, mission and saved mistake to its own destination', () => {
    storageAdapter.deleteAccountData();
    const item = storageAdapter.addBlunder({
      title: 'Reverse current',
      note: 'Check the arrow',
      subject: 'Networks',
      errorType: 'Conceptual',
    });
    mount();
    const topic = contentLoader.getSyllabus('gate-ece')!.topics[0]!;
    for (const [term, expected] of [
      ['topic ' + topic.name, '/practice?tab=topic&topicId=' + topic.id],
      ['mission ' + topic.name, '/missions?topicId=' + topic.id],
      [
        'mistakes reverse current',
        '/tracker?tab=blunders&blunderId=' + item.id,
      ],
    ] as const) {
      fireEvent.click(screen.getByRole('button', { name: /Search topics/ }));
      fireEvent.change(screen.getByRole('combobox'), {
        target: { value: term },
      });
      fireEvent.click(
        within(screen.getByRole('listbox')).getAllByRole('option')[0]!,
      );
      expect(screen.getByLabelText('Selected destination')).toHaveTextContent(
        expected,
      );
    }
  });
});

it('uses recorded question accuracy for weakness and gives mastery precedence', () => {
  const topic = contentLoader.getSyllabus('gate-ece')!.topics[0]!;
  const { rerender } = render(<TopicStatusBadges tier="Tier 1" />);
  expect(screen.getByText('High Priority')).toBeVisible();
  expect(screen.queryByText('Weak Topic')).toBeNull();
  const progress = storageAdapter.updateProgress(topic.id, {
    status: 'in-progress',
    externalPyqAttempted: 0,
    externalPyqCorrect: 0,
  });
  rerender(<TopicStatusBadges progress={progress} />);
  expect(screen.queryByText('Weak Topic')).toBeNull();
  const atHalf = { ...progress, externalPyqAttempted: 4, externalPyqCorrect: 2 };
  rerender(<TopicStatusBadges progress={atHalf} />);
  expect(screen.queryByText('Weak Topic')).toBeNull();
  const practiced = { ...progress, externalPyqAttempted: 5, externalPyqCorrect: 2 };
  rerender(<TopicStatusBadges progress={practiced} />);
  expect(screen.getByText('Weak Topic')).toBeVisible();
  rerender(
    <TopicStatusBadges progress={{ ...practiced, status: 'mastered' }} />,
  );
  expect(screen.getByText('Mastered')).toBeVisible();
  expect(screen.queryByText('Weak Topic')).toBeNull();
});
