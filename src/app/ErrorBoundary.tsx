import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Button } from '@/ui/Button';
import { StateBlock } from '@/ui/StateBlock';

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Error details stay out of user-visible text (SECURITY.md section 8)
  }

  render() {
    if (this.state.hasError) {
      return (
        <StateBlock
          kind="error"
          title="This screen ran into an error"
          body="Your saved progress was not changed. Reload the page to continue."
          action={
            <Button variant="secondary" onClick={() => window.location.reload()}>
              Reload page
            </Button>
          }
        />
      );
    }
    return this.props.children;
  }
}
