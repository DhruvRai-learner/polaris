import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ErrorBoundary } from '@/app/ErrorBoundary';

const FaultyComponent = () => {
  throw new Error('Simulated crash in test view');
};

describe('ErrorBoundary component', () => {
  it('renders children normally when no error occurs', () => {
    render(
      <ErrorBoundary>
        <div>Normal content</div>
      </ErrorBoundary>
    );
    expect(screen.getByText('Normal content')).toBeInTheDocument();
  });

  it('catches render errors and displays dignified fallback with alert role', () => {
    // Suppress console.error during expected React error boundary throw
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});

    render(
      <ErrorBoundary>
        <FaultyComponent />
      </ErrorBoundary>
    );

    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByText('This screen ran into an error')).toBeInTheDocument();
    expect(
      screen.getByText('Your saved progress was not changed. Reload the page to continue.')
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reload page' })).toBeInTheDocument();

    // Verify stack traces are NOT leaked to student text (SECURITY.md section 8)
    expect(screen.queryByText(/Simulated crash in test view/i)).not.toBeInTheDocument();

    spy.mockRestore();
  });
});
