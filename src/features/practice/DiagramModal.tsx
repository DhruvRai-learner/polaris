import React, { useEffect, useRef } from 'react';
import { Button } from '@/ui/Button';
import {
  INSTANT_TRANSITION,
  POPOVER_TRANSITION,
  UI_SPRING,
  m,
  useMotionProviderActive,
  usePolarisReducedMotion,
} from '@/ui/motion';
import './DiagramModal.css';

export interface DiagramModalProps {
  image: { src: string; alt: string } | null;
  onClose: () => void;
}

export const DiagramModal: React.FC<DiagramModalProps> = ({ image, onClose }) => {
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const motionActive = useMotionProviderActive();
  const prefersReducedMotion = usePolarisReducedMotion();
  const shouldAnimate = motionActive && !prefersReducedMotion;

  useEffect(() => {
    if (!image) return;
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
      } else if (event.key === 'Tab') {
        event.preventDefault();
        closeRef.current?.focus();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
      previousFocusRef.current?.focus();
    };
  }, [image]);

  if (!image) return null;

  return (
    <m.div
      role="presentation"
      className="diagram-modal-backdrop"
      initial={shouldAnimate ? { opacity: 0 } : false}
      animate={{ opacity: 1 }}
      transition={shouldAnimate ? POPOVER_TRANSITION : INSTANT_TRANSITION}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <m.div
        role="dialog"
        aria-modal="true"
        aria-label="Enlarged diagram"
        className="diagram-modal-panel"
        initial={shouldAnimate ? { opacity: 0, y: 10, scale: 0.98 } : false}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={shouldAnimate ? UI_SPRING : INSTANT_TRANSITION}
      >
        <div className="diagram-modal-header">
          <strong className="diagram-modal-title">Diagram</strong>
          <Button ref={closeRef} variant="quiet" onClick={onClose}>
            Close
          </Button>
        </div>
        <div className="diagram-modal-body">
          <img
            src={image.src}
            alt={image.alt}
            width={640}
            height={360}
            className="diagram-modal-img"
          />
        </div>
      </m.div>
    </m.div>
  );
};
