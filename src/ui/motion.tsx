import React, { createContext, useContext } from 'react';
import {
  LazyMotion,
  MotionConfig,
  domAnimation,
  m,
  useReducedMotion,
  type Transition,
} from 'motion/react';

export const UI_SPRING: Transition = {
  type: 'spring',
  stiffness: 420,
  damping: 32,
  mass: 0.8,
};

export const DRAWER_SPRING: Transition = {
  type: 'spring',
  stiffness: 360,
  damping: 34,
  mass: 0.9,
};

export const POPOVER_TRANSITION: Transition = {
  duration: 0.16,
  ease: [0.16, 1, 0.3, 1],
};

export const INSTANT_TRANSITION: Transition = {
  duration: 0,
};

const MotionProviderActiveContext = createContext(false);

export function useMotionProviderActive(): boolean {
  return useContext(MotionProviderActiveContext);
}

export function usePolarisReducedMotion(): boolean {
  const prefersReduced = useReducedMotion();
  if (prefersReduced) {
    return true;
  }
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
  return false;
}

export const PolarisMotionProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  return (
    <MotionProviderActiveContext.Provider value={true}>
      <MotionConfig reducedMotion="user">
        <LazyMotion features={domAnimation}>{children}</LazyMotion>
      </MotionConfig>
    </MotionProviderActiveContext.Provider>
  );
};

export { m };
