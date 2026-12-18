import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { contentLoader } from '@/data/content/loader';
import { storageAdapter } from '@/data/storage/storage-adapter';
import { Dialog } from '@/ui/Dialog';
import './CommandSearch.css';

function destinations() {
  const syllabus = contentLoader.getSyllabus('gate-ece');
  const topics = syllabus?.topics ?? [];
  const subjects = new Map(syllabus?.subjects.map((s) => [s.id, s.name]));
  const topicNames = new Map(topics.map((t) => [t.id, t.name]));
  return [
    ...topics.map((t) => ({
      kind: 'Topic',
      title: t.name,
      detail: subjects.get(t.subjectId) ?? 'GATE EC',
      url: '/practice?tab=topic&topicId=' + encodeURIComponent(t.id),
    })),
    ...contentLoader.getRevisionSheets().map((s) => ({
      kind: 'Formula sheet',
      title: s.title,
      detail: 'Engineering Mathematics',
      url: '/sheets/' + encodeURIComponent(s.id),
    })),
    ...contentLoader.getAllMissions().map((m) => ({
      kind: 'Mission',
      title: topicNames.get(m.topicId) ?? 'Study mission',
      detail: '',
      url: '/missions?topicId=' + encodeURIComponent(m.topicId),
    })),
    ...storageAdapter.getBlunders().map((b) => ({
      kind: 'Blunder Book',
      title: b.title,
      detail: b.subject + ' · ' + b.errorType,
      url: '/tracker?tab=blunders&blunderId=' + encodeURIComponent(b.id),
    })),
  ];
}

function SearchResults({ close }: { close: () => void }) {
  const navigate = useNavigate();
  const listId = useId();
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(0);
  const items = useMemo(destinations, []);
  const terms = query.trim().toLowerCase().split(/\s+/);
  const results = items.filter(({ kind, title, detail }) => {
    const group = kind === 'Blunder Book' ? 'mistakes blunders' : kind + 's';
    const text = [group, kind, title, detail].join(' ').toLowerCase();
    return terms.every((term) => text.includes(term));
  });
  const active = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    active.current?.scrollIntoView?.({ block: 'nearest' });
  }, [selected, query]);

  function select(url: string) {
    close();
    navigate(url);
  }
  return (
    <>
      <input
        className="command-input"
        type="search"
        autoComplete="off"
        role="combobox"
        data-dialog-autofocus
        aria-label="Search topics, sheets, missions and mistakes"
        aria-expanded="true"
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={
          results.length ? listId + '-' + selected : undefined
        }
        placeholder="Topic, sheet, mission or mistake"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setSelected(0);
        }}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing || !results.length) return;
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            const delta = event.key === 'ArrowDown' ? 1 : -1;
            setSelected((i) => (i + delta + results.length) % results.length);
          } else if (event.key === 'Enter' && results[selected]) {
            event.preventDefault();
            select(results[selected].url);
          }
        }}
      />
      <div
        className="command-results"
        role="listbox"
        aria-label="Destinations"
        id={listId}
      >
        {results.map((item, i) => (
          <button
            key={item.url}
            ref={i === selected ? active : undefined}
            type="button"
            id={listId + '-' + i}
            role="option"
            aria-selected={i === selected}
            tabIndex={-1}
            className="command-option"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => select(item.url)}
          >
            <span>{item.title}</span>
            <small>
              {item.kind}
              {item.detail && ' · ' + item.detail}
            </small>
          </button>
        ))}
      </div>
      {!results.length && (
        <p role="status">No matches. Try a topic name or subject.</p>
      )}
    </>
  );
}

export function CommandSearch() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (
        !(event.metaKey || event.ctrlKey) ||
        event.altKey ||
        event.shiftKey ||
        event.key.toLowerCase() !== 'k' ||
        event.repeat ||
        event.isComposing
      )
        return;
      if (!open && document.querySelector('[aria-modal="true"]')) return;
      event.preventDefault();
      setOpen(!open);
    }
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, [open]);
  const apple = /Mac|iPad|iPhone/i.test(navigator.platform);
  return (
    <header className="command-header">
      <button
        className="command-trigger"
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-keyshortcuts="Control+k Meta+k"
      >
        <svg
          width="17"
          height="17"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <circle
            cx="10.5"
            cy="10.5"
            r="6.5"
            stroke="currentColor"
            strokeWidth="1.6"
          />
          <path
            d="m16 16 5 5"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
        <span>Search topics, sheets, mistakes…</span>
        <kbd>{apple ? '⌘ K' : 'Ctrl K'}</kbd>
      </button>
      <Dialog
        isOpen={open}
        onClose={() => setOpen(false)}
        title="Search Polaris"
      >
        {open && <SearchResults close={() => setOpen(false)} />}
      </Dialog>
    </header>
  );
}
