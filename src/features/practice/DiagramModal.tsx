import React, { useEffect, useRef } from 'react';
import { Button } from '@/ui/Button';

export interface DiagramModalProps {
  image: { src: string; alt: string } | null;
  onClose: () => void;
}

export const DiagramModal: React.FC<DiagramModalProps> = ({ image, onClose }) => {
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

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
        onClose();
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
  }, [image, onClose]);

  if (!image) return null;

  return (
    <div
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(18, 26, 22, 0.7)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
        padding: 'var(--space-4)',
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Enlarged diagram"
        style={{
          backgroundColor: 'var(--surface)',
          border: '1px solid var(--line)',
          borderRadius: 'var(--radius-modal)',
          maxWidth: '720px',
          width: '100%',
          padding: 'var(--space-5)',
          boxShadow: 'var(--shadow-lift)',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 'var(--space-4)',
            borderBottom: '1px solid var(--line)',
            paddingBottom: 'var(--space-2)',
          }}
        >
          <strong style={{ fontFamily: 'var(--font-serif)', fontSize: 'var(--font-h3-size)' }}>
            Diagram
          </strong>
          <Button ref={closeRef} variant="quiet" onClick={onClose}>
            Close
          </Button>
        </div>
        <div style={{ display: 'flex', justifyContent: 'center' }}>
          <img
            src={image.src}
            alt={image.alt}
            width={640}
            height={360}
            style={{
              maxWidth: '100%',
              height: 'auto',
              aspectRatio: '16 / 9',
              objectFit: 'contain',
              borderRadius: 'var(--radius-sm)',
            }}
          />
        </div>
      </div>
    </div>
  );
};
