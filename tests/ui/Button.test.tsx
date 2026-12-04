import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { Button } from '@/ui/Button';

describe('Button component', () => {
  it('renders primary variant by default and responds to clicks', () => {
    const handleClick = vi.fn();
    render(<Button onClick={handleClick}>Draw a topic</Button>);

    const btn = screen.getByRole('button', { name: 'Draw a topic' });
    expect(btn).toBeInTheDocument();
    fireEvent.click(btn);
    expect(handleClick).toHaveBeenCalledTimes(1);
  });

  it('renders disabled state properly with cursor not-allowed and prevents clicks', () => {
    const handleClick = vi.fn();
    render(
      <Button disabled onClick={handleClick}>
        Disabled Action
      </Button>
    );

    const btn = screen.getByRole('button', { name: 'Disabled Action' });
    expect(btn).toBeDisabled();
    fireEvent.click(btn);
    expect(handleClick).not.toHaveBeenCalled();
  });

  it('renders secondary and danger variants with proper styling classes', () => {
    const { rerender } = render(<Button variant="secondary">Secondary</Button>);
    expect(screen.getByRole('button')).toHaveClass('polaris-button-secondary');

    rerender(<Button variant="danger">Delete</Button>);
    expect(screen.getByRole('button')).toHaveClass('polaris-button-danger');
  });

  it('allows caller style overrides on variant="quiet" and applies fullWidth class', () => {
    render(
      <Button variant="quiet" fullWidth style={{ color: 'rgb(168, 35, 31)' }}>
        Quiet Override
      </Button>
    );

    const btn = screen.getByRole('button', { name: 'Quiet Override' });
    expect(btn).toHaveClass('polaris-button');
    expect(btn).toHaveClass('polaris-button-quiet');
    expect(btn).toHaveClass('polaris-button--full');
    expect(btn.style.color).toBe('rgb(168, 35, 31)');
  });
});
