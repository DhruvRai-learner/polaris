import React, { useMemo, useState, useSyncExternalStore } from 'react';
import { useInRouterContext, useNavigate, type NavigateFunction } from 'react-router-dom';
import { contentLoader } from '@/data/content/loader';
import { storageAdapter } from '@/data/storage/storage-adapter';
import { resolveWikilink, type WikilinkResolutionContext } from '@/domain/smart-notes';
import './WikilinkText.css';

export interface WikilinkTextProps {
  rawTarget: string;
  displayLabel: string;
  context?: WikilinkResolutionContext;
  onNavigate?: (route: string) => void;
  className?: string;
}

const cachedSyllabus = contentLoader.getSyllabus('gate-ece');
const cachedStaticContext = {
  topics: cachedSyllabus?.topics ?? [],
  subjects: cachedSyllabus?.subjects ?? [],
  missions: contentLoader.getAllMissions(),
};

let blunderSnapshotVersion = 0;
let cachedBlunders = storageAdapter.getBlunders();
let isStorageSubscribed = false;
const versionListeners = new Set<() => void>();

function ensureBlunderSubscription(): void {
  if (isStorageSubscribed) return;
  isStorageSubscribed = true;
  storageAdapter.subscribe(() => {
    cachedBlunders = storageAdapter.getBlunders();
    blunderSnapshotVersion += 1;
    for (const listener of versionListeners) {
      listener();
    }
  });
}

function subscribeBlunders(listener: () => void): () => void {
  ensureBlunderSubscription();
  versionListeners.add(listener);
  return () => {
    versionListeners.delete(listener);
  };
}

function getBlunderVersionSnapshot(): number {
  return blunderSnapshotVersion;
}

export function getDefaultWikilinkContext(): WikilinkResolutionContext {
  return {
    topics: cachedStaticContext.topics,
    subjects: cachedStaticContext.subjects,
    missions: cachedStaticContext.missions,
    blunders: isStorageSubscribed ? cachedBlunders : storageAdapter.getBlunders(),
  };
}

interface WikilinkInnerProps extends WikilinkTextProps {
  navigate: NavigateFunction | null;
}

const WikilinkInner: React.FC<WikilinkInnerProps> = ({
  rawTarget,
  displayLabel,
  context,
  onNavigate,
  className = '',
  navigate,
}) => {
  const [popoverOpen, setPopoverOpen] = useState(false);
  const blunderVersion = useSyncExternalStore(
    subscribeBlunders,
    getBlunderVersionSnapshot,
    getBlunderVersionSnapshot,
  );

  const effectiveContext = useMemo(
    () => context ?? getDefaultWikilinkContext(),
    [context, blunderVersion],
  );
  const resolution = resolveWikilink(rawTarget, effectiveContext);

  if (resolution.resolved) {
    const handleResolvedClick = () => {
      if (onNavigate) {
        onNavigate(resolution.route);
      } else if (navigate) {
        navigate(resolution.route);
      }
    };

    return (
      <button
        type="button"
        className={['polaris-wikilink', className].filter(Boolean).join(' ')}
        onClick={handleResolvedClick}
      >
        {displayLabel === rawTarget ? resolution.title : displayLabel}
      </button>
    );
  }

  const handleTrackerNavigate = () => {
    setPopoverOpen(false);
    if (onNavigate) {
      onNavigate('/tracker');
    } else if (navigate) {
      navigate('/tracker');
    }
  };

  return (
    <span
      className="polaris-wikilink-wrapper"
      onKeyDown={(e) => {
        if (e.key === 'Escape' && popoverOpen) {
          e.stopPropagation();
          setPopoverOpen(false);
        }
      }}
    >
      <button
        type="button"
        className={['polaris-wikilink', 'polaris-wikilink--unresolved', className]
          .filter(Boolean)
          .join(' ')}
        aria-expanded={popoverOpen}
        aria-label={`${displayLabel} (unlinked)`}
        onClick={() => setPopoverOpen((prev) => !prev)}
      >
        {displayLabel}
      </button>
      {popoverOpen && (
        <span role="status" className="polaris-wikilink-popover">
          <span className="polaris-wikilink-popover-text">
            {`Unlinked reference: '${rawTarget}' does not match a syllabus topic, mission, or blunder entry.`}
          </span>
          {onNavigate || navigate ? (
            <button
              type="button"
              className="polaris-wikilink-popover-action"
              onClick={handleTrackerNavigate}
            >
              Open Tracker
            </button>
          ) : (
            <a href="/tracker" className="polaris-wikilink-popover-action">
              Open Tracker
            </a>
          )}
        </span>
      )}
    </span>
  );
};

const RouterWikilinkText: React.FC<WikilinkTextProps> = (props) => {
  const navigate = useNavigate();
  return <WikilinkInner {...props} navigate={navigate} />;
};

export const WikilinkText: React.FC<WikilinkTextProps> = (props) => {
  const inRouter = useInRouterContext();
  if (inRouter) {
    return <RouterWikilinkText {...props} />;
  }
  return <WikilinkInner {...props} navigate={null} />;
};
