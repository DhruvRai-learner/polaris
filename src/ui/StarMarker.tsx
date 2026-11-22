import React from 'react';

interface StarMarkerProps {
  size?: number;
  color?: string;
  animate?: boolean;
  className?: string;
}

/**
 * Geometric four-point Polaris star marker.
 * Central north star motif of the Polaris study identity.
 */
export const StarMarker: React.FC<StarMarkerProps> = ({
  size = 20,
  color = 'var(--gold)',
  animate = false,
  className = '',
}) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`polaris-star ${animate ? 'polaris-star-spin' : ''} ${className}`}
      aria-hidden="true"
      style={{
        display: 'inline-block',
        verticalAlign: 'middle',
        flexShrink: 0,
      }}
    >
      {/* Geometric four-point Polaris north star */}
      <path
        d="M12 1L14.2 9.8L23 12L14.2 14.2L12 23L9.8 14.2L1 12L9.8 9.8Z"
        fill={color}
      />
      <circle cx="12" cy="12" r="1.5" fill="var(--surface)" />
    </svg>
  );
};
