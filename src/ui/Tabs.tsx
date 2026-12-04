import React, { useId, useRef } from 'react';
import { INSTANT_TRANSITION, UI_SPRING, m, usePolarisReducedMotion } from './motion';
import './Tabs.css';

export interface TabItem {
  id: string;
  label: string;
  badge?: string | number;
  group?: string;
}

interface TabsProps {
  tabs: readonly TabItem[];
  activeTab: string;
  onChange: (tabId: string) => void;
  ariaLabel?: string;
  panelId?: string;
}

export const Tabs: React.FC<TabsProps> = ({
  tabs,
  activeTab,
  onChange,
  ariaLabel = 'Navigation tabs',
  panelId,
}) => {
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const groupId = useId();
  const prefersReducedMotion = usePolarisReducedMotion();

  const handleKeyDown = (e: React.KeyboardEvent, index: number) => {
    if (tabs.length === 0) return;

    let nextIndex: number | null = null;
    if (e.key === 'ArrowRight') {
      nextIndex = (index + 1) % tabs.length;
    } else if (e.key === 'ArrowLeft') {
      nextIndex = (index - 1 + tabs.length) % tabs.length;
    } else if (e.key === 'Home') {
      nextIndex = 0;
    } else if (e.key === 'End') {
      nextIndex = tabs.length - 1;
    }

    if (nextIndex !== null) {
      const targetTab = tabs[nextIndex];
      if (targetTab) {
        e.preventDefault();
        if (nextIndex !== index) {
          onChange(targetTab.id);
        }
        tabRefs.current[nextIndex]?.focus();
      }
    }
  };

  const renderTab = (tab: TabItem, idx: number, descriptionId?: string) => {
    const isSelected = tab.id === activeTab;
    return (
      <button
        key={tab.id}
        type="button"
        ref={(el) => {
          tabRefs.current[idx] = el;
        }}
        role="tab"
        aria-selected={isSelected}
        aria-controls={panelId}
        aria-describedby={descriptionId}
        tabIndex={isSelected ? 0 : -1}
        onClick={() => onChange(tab.id)}
        onKeyDown={(e) => handleKeyDown(e, idx)}
        className={`polaris-tab ${isSelected ? 'polaris-tab--active' : ''}`}
      >
        <span>{tab.label}</span>
        {tab.badge !== undefined && (
          <span className="polaris-tab-badge">{tab.badge}</span>
        )}
        {isSelected && (
          <m.span
            layoutId={`tab-indicator-${groupId}`}
            className="polaris-tab-indicator"
            aria-hidden="true"
            transition={prefersReducedMotion ? INSTANT_TRANSITION : UI_SPRING}
          />
        )}
      </button>
    );
  };

  const grouped = tabs.length > 0 && tabs.every((tab) => Boolean(tab.group));
  const groups: { label: string; start: number; items: TabItem[] }[] = [];
  if (grouped) {
    tabs.forEach((tab, index) => {
      const previous = groups[groups.length - 1];
      if (previous && previous.label === tab.group) {
        previous.items.push(tab);
      } else {
        groups.push({ label: tab.group!, start: index, items: [tab] });
      }
    });
  }

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={grouped ? 'polaris-tabs-grouped' : 'polaris-tabs'}
    >
      {grouped
        ? groups.map(({ label, start, items }) => (
            <div className="tracker-tab-group" key={start} role="presentation">
              <span className="tracker-group-title" id={`${groupId}-${start}`}>
                {label}
              </span>
              <div className="tracker-group-choices" role="presentation">
                {items.map((tab, offset) =>
                  renderTab(tab, start + offset, `${groupId}-${start}`),
                )}
              </div>
            </div>
          ))
        : tabs.map((tab, idx) => renderTab(tab, idx))}
    </div>
  );
};
