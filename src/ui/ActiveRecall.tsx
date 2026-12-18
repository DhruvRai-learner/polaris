import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useMotionProviderActive, usePolarisReducedMotion } from './motion';
import './ActiveRecall.css';

type BulkRevealListener = (revealed: boolean) => void;

export interface ActiveRecallGroupContextValue {
  hasItems: boolean;
  allRevealed: boolean;
  revealAll: () => void;
  hideAll: () => void;
  toggleAll: () => void;
  setItemRevealed: (id: string, revealed: boolean) => void;
  unregisterItem: (id: string) => void;
  registerBulkListener: (id: string, listener: BulkRevealListener) => () => void;
}

const ActiveRecallGroupContext = createContext<ActiveRecallGroupContextValue | null>(null);

export function useActiveRecallGroup(): ActiveRecallGroupContextValue | null {
  return useContext(ActiveRecallGroupContext);
}

export interface RevealAllButtonProps {
  className?: string;
  onRevealAll?: () => void;
}

export const RevealAllButton: React.FC<RevealAllButtonProps> = ({ className = '', onRevealAll }) => {
  const group = useActiveRecallGroup();
  const allRevealed = group?.allRevealed ?? false;
  const hasItems = group?.hasItems ?? false;

  return (
    <button
      type="button"
      className={['polaris-recall-toggle-all', className].filter(Boolean).join(' ')}
      disabled={!group || !hasItems}
      onClick={() => {
        if (!allRevealed) onRevealAll?.();
        group?.toggleAll();
      }}
    >
      {allRevealed ? 'Hide All' : 'Reveal All'}
    </button>
  );
};

export interface ActiveRecallGroupProps {
  children: React.ReactNode;
  showToolbar?: boolean;
  className?: string;
}

export const ActiveRecallGroup: React.FC<ActiveRecallGroupProps> = ({
  children,
  showToolbar = false,
  className = '',
}) => {
  const [itemsState, setItemsState] = useState<Record<string, boolean>>({});
  const listenersRef = useRef<Map<string, BulkRevealListener>>(new Map());

  const setItemRevealed = useCallback((id: string, revealed: boolean) => {
    setItemsState((prev) => {
      if (prev[id] === revealed) {
        return prev;
      }
      return { ...prev, [id]: revealed };
    });
  }, []);

  const unregisterItem = useCallback((id: string) => {
    setItemsState((prev) => {
      if (!(id in prev)) {
        return prev;
      }
      const next = { ...prev };
      delete next[id];
      return next;
    });
  }, []);

  const registerBulkListener = useCallback((id: string, listener: BulkRevealListener) => {
    listenersRef.current.set(id, listener);
    return () => {
      listenersRef.current.delete(id);
    };
  }, []);

  const applyAll = useCallback((nextRevealed: boolean) => {
    for (const listener of listenersRef.current.values()) {
      listener(nextRevealed);
    }
    setItemsState((prev) => {
      const ids = Object.keys(prev);
      if (ids.length === 0) return prev;
      const next: Record<string, boolean> = {};
      for (const id of ids) {
        next[id] = nextRevealed;
      }
      return next;
    });
  }, []);

  const revealAll = useCallback(() => {
    applyAll(true);
  }, [applyAll]);

  const hideAll = useCallback(() => {
    applyAll(false);
  }, [applyAll]);

  const keys = Object.keys(itemsState);
  const hasItems = keys.length > 0;
  const allRevealed = hasItems && keys.every((id) => itemsState[id] === true);

  const toggleAll = useCallback(() => {
    applyAll(!allRevealed);
  }, [allRevealed, applyAll]);

  const value = useMemo<ActiveRecallGroupContextValue>(
    () => ({
      hasItems,
      allRevealed,
      revealAll,
      hideAll,
      toggleAll,
      setItemRevealed,
      unregisterItem,
      registerBulkListener,
    }),
    [
      hasItems,
      allRevealed,
      revealAll,
      hideAll,
      toggleAll,
      setItemRevealed,
      unregisterItem,
      registerBulkListener,
    ],
  );

  return (
    <ActiveRecallGroupContext.Provider value={value}>
      <div className={['polaris-recall-group', className].filter(Boolean).join(' ')}>
        {showToolbar && (
          <div className="polaris-recall-toolbar">
            <RevealAllButton />
          </div>
        )}
        {children}
      </div>
    </ActiveRecallGroupContext.Provider>
  );
};

export interface ActiveRecallProps {
  label: string;
  children: React.ReactNode;
  defaultRevealed?: boolean;
  revealed?: boolean;
  onToggle?: (revealed: boolean) => void;
  className?: string;
}

export const ActiveRecall: React.FC<ActiveRecallProps> = ({
  label,
  children,
  defaultRevealed = false,
  revealed,
  onToggle,
  className = '',
}) => {
  const itemId = useId();
  const contentId = useId();
  const group = useActiveRecallGroup();
  const motionActive = useMotionProviderActive();
  const prefersReducedMotion = usePolarisReducedMotion();
  const shouldAnimate = motionActive && !prefersReducedMotion;

  const [internalRevealed, setInternalRevealed] = useState<boolean>(defaultRevealed);
  const isControlled = revealed !== undefined;
  const isRevealed = isControlled ? revealed : internalRevealed;

  const isRevealedRef = useRef(isRevealed);
  isRevealedRef.current = isRevealed;

  const onToggleRef = useRef(onToggle);
  onToggleRef.current = onToggle;

  useEffect(() => {
    if (!group) return;
    group.setItemRevealed(itemId, isRevealed);
  }, [group, itemId, isRevealed]);

  useEffect(() => {
    if (!group) return;
    return () => {
      group.unregisterItem(itemId);
    };
  }, [group, itemId]);

  useEffect(() => {
    if (!group) return;
    return group.registerBulkListener(itemId, (nextRevealed) => {
      if (!isControlled) {
        setInternalRevealed(nextRevealed);
      }
      if (nextRevealed !== isRevealedRef.current) {
        onToggleRef.current?.(nextRevealed);
      }
    });
  }, [group, itemId, isControlled]);

  const handleToggle = () => {
    const next = !isRevealed;
    if (!isControlled) {
      setInternalRevealed(next);
    }
    onToggle?.(next);
  };

  const contentClassName = [
    'polaris-recall-content',
    isRevealed ? 'polaris-recall-content--revealed' : 'polaris-recall-content--occluded',
    shouldAnimate ? '' : 'polaris-recall-content--instant',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={['polaris-recall', className].filter(Boolean).join(' ')}>
      <button
        type="button"
        className="polaris-recall-toggle"
        aria-expanded={isRevealed}
        aria-controls={contentId}
        onClick={handleToggle}
      >
        {isRevealed ? `Hide ${label}` : `Reveal ${label}`}
      </button>

      <div id={contentId} aria-hidden={!isRevealed} inert={!isRevealed} className={contentClassName}>
        {children}
      </div>
    </div>
  );
};
