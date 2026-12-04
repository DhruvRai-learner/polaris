import React from 'react';
import './FieldError.css';

export interface FieldErrorProps {
  id: string;
  error?: string | null;
  className?: string;
}

export function getFieldValidationProps(
  error: string | null | undefined,
  errorId: string,
  extraDescribedBy?: string,
): { 'aria-invalid'?: true; 'aria-describedby'?: string } {
  const parts: string[] = [];
  if (extraDescribedBy) {
    for (const token of extraDescribedBy.split(/\s+/)) {
      const trimmed = token.trim();
      if (trimmed && !parts.includes(trimmed)) {
        parts.push(trimmed);
      }
    }
  }
  if (error && errorId && !parts.includes(errorId)) {
    parts.push(errorId);
  }

  return {
    'aria-invalid': error ? true : undefined,
    'aria-describedby': parts.length > 0 ? parts.join(' ') : undefined,
  };
}

export const FieldError: React.FC<FieldErrorProps> = ({ id, error, className = '' }) => {
  if (!error) {
    return null;
  }

  const classes = className ? `polaris-field-error ${className}` : 'polaris-field-error';

  return (
    <p id={id} className={classes}>
      {error}
    </p>
  );
};
