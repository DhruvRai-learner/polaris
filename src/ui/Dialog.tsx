import React, { useEffect, useId, useRef } from 'react';
import { Button } from './Button';
import { createPortal } from 'react-dom';
import { CloseIcon } from './CloseIcon';
import {
  INSTANT_TRANSITION,
  UI_SPRING,
  m,
  useMotionProviderActive,
  usePolarisReducedMotion,
} from './motion';
import './Dialog.css';

interface DialogProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => el.tabIndex >= 0 && !el.hasAttribute('disabled') && !el.closest('[hidden], [aria-hidden="true"], [inert]'),
  );
}

export const Dialog: React.FC<DialogProps> = ({ isOpen, onClose, title, children }) => {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const previouslyFocusedRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const motionActive = useMotionProviderActive();
  const prefersReducedMotion = usePolarisReducedMotion();
  const shouldAnimate = motionActive && !prefersReducedMotion;

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseRef.current();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;

    previouslyFocusedRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    document.body.style.overflow = 'hidden';

    const dialogEl = dialogRef.current;
    if (dialogEl && !dialogEl.contains(document.activeElement)) {
      const focusables = getFocusableElements(dialogEl);
      const first = focusables.find(el => el.hasAttribute('data-dialog-autofocus')) ?? focusables[0];
      if (first) {
        first.focus();
      } else {
        dialogEl.focus();
      }
    }

    return () => {
      document.body.style.overflow = '';
      const prev = previouslyFocusedRef.current;
      previouslyFocusedRef.current = null;
      if (prev && typeof prev.focus === 'function' && prev.isConnected) {
        prev.focus();
      }
    };
  }, [isOpen]);

  const handleDialogKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Tab') return;
    const dialogEl = dialogRef.current;
    if (!dialogEl) return;

    const focusables = getFocusableElements(dialogEl);
    if (focusables.length === 0) {
      e.preventDefault();
      dialogEl.focus();
      return;
    }

    const first = focusables[0]!;
    const last = focusables[focusables.length - 1]!;
    const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    if (e.shiftKey) {
      if (!active || active === first || active === dialogEl || !dialogEl.contains(active)) {
        e.preventDefault();
        last.focus();
      }
    } else if (!active || active === last || active === dialogEl || !dialogEl.contains(active)) {
      e.preventDefault();
      first.focus();
    }
  };

  if (!isOpen) return null;

  return createPortal(
    <m.div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      tabIndex={-1}
      className="polaris-dialog-backdrop"
      onKeyDown={handleDialogKeyDown}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <m.div
        className="polaris-dialog-panel"
        initial={shouldAnimate ? { y: 10, scale: 0.98 } : false}
        animate={{ y: 0, scale: 1 }}
        transition={shouldAnimate ? UI_SPRING : INSTANT_TRANSITION}
      >
        <div className="polaris-dialog-header">
          <h2 id={titleId} className="polaris-dialog-title">
            {title}
          </h2>
          <Button
            variant="quiet"
            onClick={onClose}
            aria-label="Close dialog"
            className="polaris-dialog-close"
          >
            <CloseIcon />
          </Button>
        </div>

        <div className="polaris-dialog-body">{children}</div>
      </m.div>
    </m.div>,
    document.body,
  );
};
