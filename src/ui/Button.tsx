import React from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'quiet' | 'danger';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  fullWidth?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = 'primary',
      fullWidth = false,
      children,
      className = '',
      disabled,
      style,
      ...props
    },
    ref
  ) => {
    const getVariantStyles = (): React.CSSProperties => {
      const base: React.CSSProperties = {
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 'var(--space-2)',
        minHeight: '44px',
        minWidth: '44px',
        padding: 'var(--space-2) var(--space-5)',
        borderRadius: 'var(--radius-md)',
        fontFamily: 'var(--font-sans)',
        fontSize: 'var(--font-body-size)',
        fontWeight: 500,
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.5 : 1,
        width: fullWidth ? '100%' : 'auto',
        transition: 'background-color 150ms ease-out, color 150ms ease-out, border-color 150ms ease-out',
        border: '1px solid transparent',
        textDecoration: 'none',
        ...style,
      };

      switch (variant) {
        case 'primary':
          return {
            ...base,
            backgroundColor: 'var(--green)',
            color: 'var(--on-green)',
            borderColor: 'var(--green)',
          };
        case 'secondary':
          return {
            ...base,
            backgroundColor: 'var(--surface)',
            color: 'var(--ink)',
            borderColor: 'var(--line)',
          };
        case 'quiet':
          return {
            ...base,
            backgroundColor: 'transparent',
            color: 'var(--green)',
            borderColor: 'transparent',
          };
        case 'danger':
          return {
            ...base,
            backgroundColor: 'var(--surface)',
            color: 'var(--wrong-text)',
            borderColor: 'var(--wrong)',
          };
      }
    };

    return (
      <button
        ref={ref}
        disabled={disabled}
        style={getVariantStyles()}
        className={`polaris-button polaris-button-${variant} ${className}`}
        {...props}
      >
        {children}
      </button>
    );
  }
);

Button.displayName = 'Button';
