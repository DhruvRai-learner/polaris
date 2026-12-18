import { fireEvent, screen, within } from '@testing-library/react';
import { closeDialogElement, selectSectionTab, setInputValue } from './e2e-harness';

export function openTrajectoryOrOverview(): void {
  const control =
    screen.queryByRole('tab', { name: /trajectory|weightage|kpi/i }) ??
    screen.queryByRole('button', { name: /trajectory|weightage|kpi/i });
  if (control) {
    fireEvent.click(control);
  }
}

export function clickSectionOrFail(name: RegExp): void {
  const exists =
    screen.queryByRole('tab', { name }) ?? screen.queryByRole('button', { name });
  if (!exists) {
    throw new Error(`Section tab or button matching ${String(name)} not found`);
  }
  selectSectionTab(name);
}

export function openSprintSection(): void {
  clickSectionOrFail(/40-day sprint/i);
}

export function openTestSeriesSection(): void {
  clickSectionOrFail(/test series/i);
}

export function openBlunderBookSection(): void {
  clickSectionOrFail(/blunder book/i);
}

export function openSyllabusGridTab(): void {
  clickSectionOrFail(/syllabus grid/i);
}

export function openMockTestLogTab(): void {
  clickSectionOrFail(/mock test log/i);
}

export function openPlanTab(): void {
  clickSectionOrFail(/30-day plan/i);
}

function tryFindSelectInScope(
  scope: HTMLElement | Document,
  labelPattern: RegExp,
  optionPattern: RegExp,
): HTMLSelectElement | null {
  const queries = scope instanceof Document ? screen : within(scope);
  const labeledMatches = queries
    .queryAllByLabelText(labelPattern)
    .filter((el): el is HTMLSelectElement => el instanceof HTMLSelectElement);
  const labeledWithOption = labeledMatches.filter((box) =>
    Array.from(box.options).some(
      (opt) =>
        optionPattern.test((opt.textContent ?? '').trim()) ||
        optionPattern.test(opt.value.trim()),
    ),
  );
  const nonRowLabeled = labeledWithOption.find((el) => !el.closest('tr'));
  if (nonRowLabeled) {
    return nonRowLabeled;
  }
  const firstLabeled = labeledWithOption[0];
  if (firstLabeled) {
    return firstLabeled;
  }
  if (labeledMatches.length === 1 && labeledMatches[0]) {
    return labeledMatches[0];
  }

  if (scope instanceof Document) {
    const nativeSelects = Array.from(document.querySelectorAll('select'));
    const nativeOptionMatches = nativeSelects.filter((box) =>
      Array.from(box.options).some(
        (opt) =>
          optionPattern.test((opt.textContent ?? '').trim()) ||
          optionPattern.test(opt.value.trim()),
      ),
    );
    const nonRowNative = nativeOptionMatches.find((el) => !el.closest('tr'));
    if (nonRowNative) {
      return nonRowNative;
    }
    if (nativeOptionMatches[0]) {
      return nativeOptionMatches[0];
    }
  }

  const comboboxes = queries
    .queryAllByRole('combobox')
    .filter((el): el is HTMLSelectElement => el instanceof HTMLSelectElement);
  const optionMatches = comboboxes.filter((box) =>
    Array.from(box.options).some(
      (opt) =>
        optionPattern.test((opt.textContent ?? '').trim()) ||
        optionPattern.test(opt.value.trim()),
    ),
  );
  const nonRowCombo = optionMatches.find((el) => !el.closest('tr'));
  if (nonRowCombo) {
    return nonRowCombo;
  }
  return optionMatches[0] ?? null;
}

export function findSelectInScope(
  scope: HTMLElement | Document,
  labelPattern: RegExp,
  optionPattern: RegExp,
): HTMLSelectElement {
  const match = tryFindSelectInScope(scope, labelPattern, optionPattern);
  if (match) {
    return match;
  }
  throw new Error(`Could not find select matching label ${labelPattern} or option ${optionPattern}`);
}

function tryFindInputInScope(
  scope: HTMLElement,
  labelPattern: RegExp,
  placeholderPattern?: RegExp,
): HTMLInputElement | HTMLTextAreaElement | null {
  const q = within(scope);
  const byLabel = q
    .queryAllByLabelText(labelPattern)
    .find(
      (el): el is HTMLInputElement | HTMLTextAreaElement =>
        el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement,
    );
  if (byLabel) {
    return byLabel;
  }
  if (placeholderPattern) {
    const byPlaceholder = q
      .queryAllByPlaceholderText(placeholderPattern)
      .find(
        (el): el is HTMLInputElement | HTMLTextAreaElement =>
          el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement,
      );
    if (byPlaceholder) {
      return byPlaceholder;
    }
  }
  return null;
}

export function findInputInScope(
  scope: HTMLElement,
  labelPattern: RegExp,
  placeholderPattern?: RegExp,
): HTMLInputElement | HTMLTextAreaElement {
  const match = tryFindInputInScope(scope, labelPattern, placeholderPattern);
  if (match) {
    return match;
  }
  throw new Error(`Could not find input matching ${labelPattern}`);
}

export function findSearchInput(pattern: RegExp): HTMLElement {
  const byLabel = screen
    .queryAllByLabelText(/search/i)
    .find((el) => !el.closest('tr'));
  if (byLabel) return byLabel;
  const byPlaceholder = screen
    .queryAllByPlaceholderText(pattern)
    .find((el) => !el.closest('tr'));
  if (byPlaceholder) return byPlaceholder;
  const searchbox = screen.queryByRole('searchbox');
  if (searchbox) return searchbox;
  return screen.getByLabelText(/search/i);
}

export function findRowOrCard(textMatcher: RegExp | string): HTMLElement {
  const matches = screen.getAllByText(textMatcher);
  for (const target of matches) {
    const semantic =
      target.closest('tr') ??
      target.closest('[role="row"]') ??
      target.closest('article') ??
      target.closest('li');
    if (semantic instanceof HTMLElement && semantic.querySelector('button, input, select, textarea') !== null) {
      return semantic;
    }
  }
  for (const target of matches) {
    const semantic =
      target.closest('tr') ??
      target.closest('[role="row"]') ??
      target.closest('article') ??
      target.closest('li');
    if (semantic instanceof HTMLElement) {
      return semantic;
    }
    let current: HTMLElement | null = target.parentElement;
    while (current && current !== document.body) {
      const hasInteractive = current.querySelector('button, input, select, textarea') !== null;
      if (hasInteractive) {
        return current;
      }
      current = current.parentElement;
    }
  }
  throw new Error(`Could not locate row/card container for ${String(textMatcher)}`);
}

export function openBlunderEntry(text: string | RegExp): HTMLElement {
  const card = findRowOrCard(text);
  const toggle = within(within(card).getByRole('heading', { level: 3 })).getByRole('button');
  if (toggle.getAttribute('aria-expanded') === 'false') fireEvent.click(toggle);
  return card;
}

export type SprintEditFields = {
  done?: number;
  att?: number;
  cor?: number;
  note?: string;
  status?: string;
  formula?: string;
  pp?: boolean;
  r1?: boolean;
};

function applySprintFieldInScope(
  scope: HTMLElement,
  field: keyof SprintEditFields,
  edits: SprintEditFields,
): boolean {
  if (field === 'done' && edits.done !== undefined) {
    const input = tryFindInputInScope(scope, /lectures?\s*done|\bdone\b/i, /\bdone\b/i);
    if (!input) return false;
    setInputValue(input, String(edits.done));
    return true;
  }
  if (field === 'att' && edits.att !== undefined) {
    const input = tryFindInputInScope(scope, /attempted|pyqs?\s*att/i, /attempted|\batt\b/i);
    if (!input) return false;
    setInputValue(input, String(edits.att));
    return true;
  }
  if (field === 'cor' && edits.cor !== undefined) {
    const input = tryFindInputInScope(scope, /correct|pyqs?\s*cor/i, /correct|\bcor\b/i);
    if (!input) return false;
    setInputValue(input, String(edits.cor));
    return true;
  }
  if (field === 'note' && edits.note !== undefined) {
    const input = tryFindInputInScope(scope, /note|blunder/i, /note|blunder/i);
    if (!input) return false;
    setInputValue(input, edits.note);
    return true;
  }
  if (field === 'status' && edits.status !== undefined) {
    const select = tryFindSelectInScope(scope, /status/i, /^Mastered$/i);
    if (!select) return false;
    setInputValue(select, edits.status);
    return true;
  }
  if (field === 'formula' && edits.formula !== undefined) {
    const select = tryFindSelectInScope(scope, /formula/i, /^Updated$/i);
    if (!select) return false;
    setInputValue(select, edits.formula);
    return true;
  }
  if (field === 'pp' && edits.pp !== undefined) {
    const box = within(scope).queryByRole('checkbox', { name: /pp|practice\s*paper/i });
    if (box instanceof HTMLInputElement) {
      if (box.checked !== edits.pp) {
        fireEvent.click(box);
      }
      return true;
    }
    const btn = within(scope).queryByRole('button', { name: /pp|practice\s*paper/i });
    if (btn) {
      const pressed = btn.getAttribute('aria-pressed') === 'true';
      if (pressed !== edits.pp) {
        fireEvent.click(btn);
      }
      return true;
    }
    return false;
  }
  if (field === 'r1' && edits.r1 !== undefined) {
    const box = within(scope).queryByRole('checkbox', { name: /\br1\b|revision\s*1/i });
    if (box instanceof HTMLInputElement) {
      if (box.checked !== edits.r1) {
        fireEvent.click(box);
      }
      return true;
    }
    const btn = within(scope).queryByRole('button', { name: /\br1\b|revision\s*1/i });
    if (btn) {
      const pressed = btn.getAttribute('aria-pressed') === 'true';
      if (pressed !== edits.r1) {
        fireEvent.click(btn);
      }
      return true;
    }
    return false;
  }
  return false;
}

export function editSprintTopic(
  topicMatcher: RegExp | string,
  edits: SprintEditFields,
): void {
  const requestedFields = (Object.keys(edits) as Array<keyof SprintEditFields>).filter(
    (key) => edits[key] !== undefined,
  );
  const handled = new Set<keyof SprintEditFields>();

  const initialRow = findRowOrCard(topicMatcher);
  const hasEditModal = within(initialRow).queryByRole('button', { name: /edit/i }) !== null;

  if (!hasEditModal) {
    for (const field of requestedFields) {
      if (field === 'status') continue;
      const currentRow = findRowOrCard(topicMatcher);
      if (!applySprintFieldInScope(currentRow, field, edits)) {
        throw new Error(`Could not find inline control for Sprint field "${field}"`);
      }
      handled.add(field);
    }
    if (edits.status !== undefined) {
      const currentRow = findRowOrCard(topicMatcher);
      if (!applySprintFieldInScope(currentRow, 'status', edits)) {
        throw new Error('Could not find inline control for Sprint field "status"');
      }
      handled.add('status');
    }
    return;
  }

  const preModalInlineFields: Array<keyof SprintEditFields> = ['pp', 'r1', 'formula'];
  for (const field of preModalInlineFields) {
    if (!requestedFields.includes(field)) continue;
    const currentRow = findRowOrCard(topicMatcher);
    if (applySprintFieldInScope(currentRow, field, edits)) {
      handled.add(field);
    }
  }

  const remainingBeforeModal = requestedFields.filter((f) => !handled.has(f));
  if (remainingBeforeModal.length === 1 && remainingBeforeModal[0] === 'status') {
    const currentRow = findRowOrCard(topicMatcher);
    if (applySprintFieldInScope(currentRow, 'status', edits)) {
      handled.add('status');
      return;
    }
  }

  if (remainingBeforeModal.length > 0) {
    const currentRow = findRowOrCard(topicMatcher);
    const editButton = within(currentRow).getByRole('button', { name: /edit/i });
    fireEvent.click(editButton);
    const dialog = screen.getByRole('dialog');

    let editedInModal = false;
    for (const field of remainingBeforeModal) {
      if (applySprintFieldInScope(dialog, field, edits)) {
        handled.add(field);
        editedInModal = true;
      }
    }

    if (editedInModal) {
      const saveBtn = within(dialog).getByRole('button', { name: /save|update|apply/i });
      fireEvent.click(saveBtn);
    } else {
      closeDialogElement(dialog);
    }
  }

  const remainingAfterModal = requestedFields.filter((f) => !handled.has(f));
  for (const field of remainingAfterModal) {
    if (field === 'status') continue;
    const currentRow = findRowOrCard(topicMatcher);
    if (!applySprintFieldInScope(currentRow, field, edits)) {
      throw new Error(`Could not find Sprint control (modal or inline) for field "${field}"`);
    }
    handled.add(field);
  }
  if (remainingAfterModal.includes('status')) {
    const currentRow = findRowOrCard(topicMatcher);
    if (!applySprintFieldInScope(currentRow, 'status', edits)) {
      throw new Error('Could not find Sprint control (modal or inline) for field "status"');
    }
    handled.add('status');
  }
}

export function logTestSeries(
  testIdMatcher: RegExp | string,
  values: {
    status?: string;
    date?: string;
    marks?: string;
    timeTaken?: string;
    silly?: string;
    conceptual?: string;
    action?: string;
  },
): void {
  const row = findRowOrCard(testIdMatcher);
  const trigger = within(row).queryByRole('button', { name: /log|edit|score/i });
  const scope = trigger
    ? (() => {
        fireEvent.click(trigger);
        return screen.getByRole('dialog');
      })()
    : row;

  if (values.status !== undefined) {
    const statusSelect = findSelectInScope(scope, /status/i, /^Completed$/i);
    setInputValue(statusSelect, values.status);
  }
  if (values.date !== undefined) {
    const dateInput = findInputInScope(scope, /date/i, /yyyy|date/i);
    setInputValue(dateInput, values.date);
  }
  if (values.marks !== undefined) {
    const marksInput = findInputInScope(scope, /marks/i, /marks/i);
    setInputValue(marksInput, values.marks);
  }
  if (values.timeTaken !== undefined) {
    const timeInput = findInputInScope(scope, /time/i, /time|mins/i);
    setInputValue(timeInput, values.timeTaken);
  }
  if (values.silly !== undefined) {
    const sillyInput = findInputInScope(scope, /silly/i, /silly/i);
    setInputValue(sillyInput, values.silly);
  }
  if (values.conceptual !== undefined) {
    const conceptualInput = findInputInScope(scope, /conceptual/i, /conceptual/i);
    setInputValue(conceptualInput, values.conceptual);
  }
  if (values.action !== undefined) {
    const actionInput = findInputInScope(scope, /action|blunder|remediation|note/i, /action|remediation|note/i);
    setInputValue(actionInput, values.action);
  }

  if (trigger) {
    const saveBtn = within(scope).getByRole('button', { name: /save|update|submit|\blog\b/i });
    fireEvent.click(saveBtn);
  }
}
