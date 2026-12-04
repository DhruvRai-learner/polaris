import { act, fireEvent, render, screen, within, type RenderResult } from '@testing-library/react';
import { vi } from 'vitest';
import { App } from '@/app/App';
import { storageAdapter } from '@/data/storage/storage-adapter';
import { TrackerView } from '@/features/tracker/TrackerView';

export const STORAGE_KEY = 'polaris_user_data_v1';

export function resetE2EState(): void {
  if (typeof window !== 'undefined') {
    window.localStorage.clear();
    window.sessionStorage.clear();
  }
  if (typeof document !== 'undefined') {
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.removeAttribute('data-theme-category');
    document.documentElement.removeAttribute('data-layout');
    document.body.style.overflow = '';
  }
  storageAdapter.deleteAccountData();
}

export function mountTrackerView(): RenderResult {
  return render(<TrackerView />);
}

export function mountApp(initialRoute = '/'): RenderResult {
  if (typeof window !== 'undefined') {
    window.history.pushState({}, '', initialRoute);
  }
  return render(<App />);
}

export function navigateViaShell(linkName: string | RegExp): HTMLElement {
  const nav = screen.getByRole('navigation', { name: /main navigation/i });
  const link = within(nav).getByRole('link', { name: linkName });
  fireEvent.click(link);
  return link;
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

export async function coldStartReloadApp(initialRoute = '/'): Promise<{
  storageAdapter: typeof import('@/data/storage/storage-adapter').storageAdapter;
  App: typeof import('@/app/App').App;
  renderResult: RenderResult;
}> {
  vi.resetModules();
  if (typeof window !== 'undefined') {
    window.history.pushState({}, '', initialRoute);
  }
  const [storageModule, appModule] = await Promise.all([
    import('@/data/storage/storage-adapter'),
    import('@/app/App'),
  ]);
  const ReloadedApp = appModule.App;
  const renderResult = render(<ReloadedApp />);
  return {
    storageAdapter: storageModule.storageAdapter,
    App: ReloadedApp,
    renderResult,
  };
}

export interface MatchMediaStateOptions {
  dark?: boolean;
  reducedMotion?: boolean;
}

export function setMatchMediaState(opts: MatchMediaStateOptions): {
  triggerChange: (nextOpts: MatchMediaStateOptions) => void;
} {
  let state: MatchMediaStateOptions = { ...opts };
  const listenersByQuery = new Map<string, Set<(event: MediaQueryListEvent) => void>>();

  const computeMatches = (query: string): boolean => {
    if (query.includes('prefers-color-scheme: dark')) {
      return Boolean(state.dark);
    }
    if (query.includes('prefers-reduced-motion: reduce')) {
      return Boolean(state.reducedMotion);
    }
    return false;
  };

  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: (query: string): MediaQueryList => {
      if (!listenersByQuery.has(query)) {
        listenersByQuery.set(query, new Set());
      }
      const queryListeners = listenersByQuery.get(query)!;

      const mql: MediaQueryList = {
        get matches() {
          return computeMatches(query);
        },
        media: query,
        onchange: null,
        addListener: (listener: (ev: MediaQueryListEvent) => void) => {
          queryListeners.add(listener);
        },
        removeListener: (listener: (ev: MediaQueryListEvent) => void) => {
          queryListeners.delete(listener);
        },
        addEventListener: (_type: string, listener: EventListenerOrEventListenerObject) => {
          if (typeof listener === 'function') {
            queryListeners.add(listener as (ev: MediaQueryListEvent) => void);
          }
        },
        removeEventListener: (_type: string, listener: EventListenerOrEventListenerObject) => {
          if (typeof listener === 'function') {
            queryListeners.delete(listener as (ev: MediaQueryListEvent) => void);
          }
        },
        dispatchEvent: vi.fn(() => false),
      };
      return mql;
    },
  });

  return {
    triggerChange: (nextOpts: MatchMediaStateOptions) => {
      state = { ...state, ...nextOpts };
      act(() => {
        for (const [query, listeners] of listenersByQuery.entries()) {
          const event = {
            matches: computeMatches(query),
            media: query,
          } as MediaQueryListEvent;
          for (const listener of listeners) {
            listener(event);
          }
        }
      });
    },
  };
}

export function mockClipboard(opts?: { rejectWriteText?: boolean }): {
  writeText: ReturnType<typeof vi.fn>;
  execCommand: ReturnType<typeof vi.fn>;
} {
  const writeText = opts?.rejectWriteText
    ? vi.fn().mockRejectedValue(new Error('Clipboard write denied'))
    : vi.fn().mockResolvedValue(undefined);

  Object.defineProperty(navigator, 'clipboard', {
    writable: true,
    configurable: true,
    value: { writeText },
  });

  const execCommand = vi.fn().mockReturnValue(true);
  Object.defineProperty(document, 'execCommand', {
    writable: true,
    configurable: true,
    value: execCommand,
  });

  return { writeText, execCommand };
}

export function mockCreateObjectURL(): {
  createObjectURL: ReturnType<typeof vi.fn>;
  revokeObjectURL: ReturnType<typeof vi.fn>;
  capturedBlobs: Blob[];
} {
  const capturedBlobs: Blob[] = [];
  const createObjectURL = vi.fn((obj: Blob | MediaSource) => {
    if (obj instanceof Blob) {
      capturedBlobs.push(obj);
    }
    return 'blob:polaris-e2e-mock';
  });
  const revokeObjectURL = vi.fn();

  Object.defineProperty(URL, 'createObjectURL', {
    writable: true,
    configurable: true,
    value: createObjectURL,
  });
  Object.defineProperty(URL, 'revokeObjectURL', {
    writable: true,
    configurable: true,
    value: revokeObjectURL,
  });

  // Prevent jsdom anchor click navigation noise on download links
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

  return { createObjectURL, revokeObjectURL, capturedBlobs };
}

export function createJsonBackupFile(
  contentOrBytes: string | number,
  filename = 'polaris-backup.json',
): File {
  const content =
    typeof contentOrBytes === 'number' ? 'x'.repeat(contentOrBytes) : contentOrBytes;
  return new File([content], filename, { type: 'application/json' });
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
