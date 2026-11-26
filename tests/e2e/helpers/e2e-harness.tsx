import { fireEvent, render, screen, within, type RenderResult } from '@testing-library/react';
import { vi } from 'vitest';
import { storageAdapter } from '@/data/storage/storage-adapter';
import { TrackerView } from '@/features/tracker/TrackerView';

export const STORAGE_KEY = 'polaris_user_data_v1';

export function resetE2EState(): void {
  if (typeof window !== 'undefined') {
    window.localStorage.clear();
    window.sessionStorage.clear();
  }
  storageAdapter.deleteAccountData();
}

export function mountTrackerView(): RenderResult {
  return render(<TrackerView />);
}

export async function coldStartReload(): Promise<{
  storageAdapter: typeof import('@/data/storage/storage-adapter').storageAdapter;
  TrackerView: typeof import('@/features/tracker/TrackerView').TrackerView;
}> {
  vi.resetModules();
  const [storageModule, trackerModule] = await Promise.all([
    import('@/data/storage/storage-adapter'),
    import('@/features/tracker/TrackerView'),
  ]);
  return {
    storageAdapter: storageModule.storageAdapter,
    TrackerView: trackerModule.TrackerView,
  };
}

export function selectSectionTab(name: RegExp | string): HTMLElement {
  const control =
    screen.queryByRole('tab', { name }) ?? screen.getByRole('button', { name });
  fireEvent.click(control);
  return control;
}

export function selectOptionValue(select: HTMLSelectElement, value: string): string {
  const options = Array.from(select.options);
  const normalized = value.trim().toLowerCase();
  const matched =
    options.find((opt) => opt.value === value) ??
    options.find((opt) => (opt.textContent ?? '').trim() === value.trim()) ??
    options.find((opt) => opt.value.trim().toLowerCase() === normalized) ??
    options.find((opt) => (opt.textContent ?? '').trim().toLowerCase() === normalized);

  const resolvedValue = matched ? matched.value : value;
  fireEvent.change(select, { target: { value: resolvedValue } });
  return resolvedValue;
}

export function setInputValue(el: HTMLElement, value: string): void {
  if (el instanceof HTMLSelectElement) {
    selectOptionValue(el, value);
    return;
  }
  fireEvent.change(el, { target: { value } });
  if (el instanceof HTMLInputElement && el.type === 'number') {
    fireEvent.blur(el);
  }
}

export function closeDialogElement(dialog: HTMLElement): void {
  const closeBtns = within(dialog).queryAllByRole('button', {
    name: /close|cancel|dismiss|back/i,
  });
  const altCloseBtns =
    closeBtns.length > 0
      ? closeBtns
      : within(dialog).queryAllByRole('button', { name: /^[x×✕]$/i });
  if (altCloseBtns[0]) {
    fireEvent.click(altCloseBtns[0]);
    return;
  }
  fireEvent.keyDown(dialog, { key: 'Escape', code: 'Escape' });
  fireEvent.keyDown(window, { key: 'Escape', code: 'Escape' });
  fireEvent.keyDown(document, { key: 'Escape', code: 'Escape' });
}

export function closeAnyOpenDialogs(): void {
  const dialogs = screen.queryAllByRole('dialog');
  for (const dialog of dialogs) {
    closeDialogElement(dialog);
  }
}

export function hasTextOrDisplayValue(matcher: RegExp | string): boolean {
  return (
    screen.queryAllByText(matcher).length > 0 ||
    screen.queryAllByDisplayValue(matcher).length > 0
  );
}

export function seedLegacyV1Storage(
  overrides?: Record<string, unknown>,
): Record<string, unknown> {
  const legacyPayload: Record<string, unknown> = {
    profile: {
      displayName: 'Legacy Aspirant',
      createdAt: '2026-10-01T00:00:00.000Z',
      theme: 'system',
      activeExamIds: ['gate-ece'],
      schemaVersion: 1,
    },
    targets: {
      'gate-ece': {
        examId: 'gate-ece',
        date: '2027-02-06',
        label: 'Exam window opens',
        source: 'official',
        updatedAt: '2026-10-01T00:00:00.000Z',
      },
    },
    topicProgress: {
      'general-aptitude-numerical-ability': {
        topicId: 'general-aptitude-numerical-ability',
        lecturesDone: 5,
        revisions: { r1: true, r2: false, r3: false },
        formulaStatus: 'Updated',
        confidence: 4,
        status: 'mastered',
        notes: 'Preserved legacy topic note',
        externalPyqAttempted: 20,
        externalPyqCorrect: 18,
        updatedAt: '2026-10-15T00:00:00.000Z',
      },
    },
    mocks: [
      {
        id: 'mock-1',
        label: 'MT-01',
        date: '2026-11-25',
        score: 74.5,
        maxScore: 100,
        minutes: 165,
        sillyMistakes: 2,
        conceptMistakes: 3,
        action: 'Redo Cayley-Hamilton & Z-transform ROC chapter tests; log formula sheet',
      },
    ],
    runs: [],
    attempts: [],
    events: [],
    missedQuestionIds: [],
    mistakeRootCauses: {},
    ...overrides,
  };

  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(legacyPayload));
  return legacyPayload;
}
