import { Component, type ErrorInfo, type ReactNode } from 'react';
import { StatusScreen } from './StatusScreen';

interface ErrorBoundaryProps {
  children: ReactNode;
  scope?: string;
  onReset?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = {
    hasError: false,
    error: null,
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    const scopeLabel = this.props.scope ? ` [${this.props.scope}]` : '';
    console.error(`Uncaught UI error${scopeLabel}:`, error, info);
  }

  private handleRetry = (): void => {
    this.setState({ hasError: false, error: null });
    this.props.onReset?.();
  };

  private handleReload = (): void => {
    window.location.reload();
  };

  render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <StatusScreen
        variant="error"
        role="alert"
        embedded={this.props.scope === 'checkout'}
        headline="Sorry! Something went wrong..."
        reasons={[
          {
            title: 'A temporary display problem occurred.',
            detail:
              'Retrying or reloading the page usually fixes it right away.',
          },
          {
            title: 'This view received unexpected data.',
            detail: 'You can try again below or return to the Kova homepage.',
          },
        ]}
        actions={[
          { label: 'Retry', onClick: this.handleRetry, variant: 'primary' },
          {
            label: 'Reload page',
            onClick: this.handleReload,
            variant: 'secondary',
          },
        ]}
      />
    );
  }
}
