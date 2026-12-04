import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { FieldError, getFieldValidationProps } from '@/ui/FieldError';

describe('FieldError component and validation helper', () => {
  it('renders nothing when error is empty, null, or undefined', () => {
    const { container, rerender } = render(<FieldError id="name-err" error={undefined} />);
    expect(container.firstChild).toBeNull();

    rerender(<FieldError id="name-err" error={null} />);
    expect(container.firstChild).toBeNull();

    rerender(<FieldError id="name-err" error="" />);
    expect(container.firstChild).toBeNull();
  });

  it('renders a paragraph with id and class without role="alert"', () => {
    render(<FieldError id="target-date-err" error="Target date is required." />);

    const err = screen.getByText('Target date is required.');
    expect(err.tagName.toLowerCase()).toBe('p');
    expect(err).toHaveAttribute('id', 'target-date-err');
    expect(err).toHaveClass('polaris-field-error');
    expect(err).not.toHaveAttribute('role');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('builds aria-invalid and combines aria-describedby cleanly', () => {
    expect(getFieldValidationProps(null, 'field-err')).toEqual({
      'aria-invalid': undefined,
      'aria-describedby': undefined,
    });

    expect(getFieldValidationProps(undefined, 'field-err', 'hint-id')).toEqual({
      'aria-invalid': undefined,
      'aria-describedby': 'hint-id',
    });

    expect(getFieldValidationProps('Invalid input', 'field-err', 'hint-id')).toEqual({
      'aria-invalid': true,
      'aria-describedby': 'hint-id field-err',
    });

    expect(getFieldValidationProps('Invalid input', 'field-err', 'field-err hint-id')).toEqual({
      'aria-invalid': true,
      'aria-describedby': 'field-err hint-id',
    });
  });
});
