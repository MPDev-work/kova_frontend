import { Component, type ErrorInfo, type ReactNode } from 'react';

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

  private handleGoHome = (): void => {
    window.location.assign('/');
  };

  render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const isSubtree = Boolean(this.props.scope && this.props.scope !== 'app');
    const containerClass = isSubtree
      ? 'w-full px-4 py-16 flex items-center justify-center'
      : 'min-h-screen w-full bg-[#f7f7f7] px-4 py-16 flex items-center justify-center';

    return (
      <div className={containerClass} role="alert">
        <div className="bg-white border border-[#ececec] rounded-[24px] p-8 sm:p-10 max-w-[480px] w-full text-center flex flex-col items-center gap-3">
          <span className="text-[12px] font-bold uppercase tracking-widest text-[#ff6e20]">
            Something went wrong
          </span>
          <h1 className="text-[22px] sm:text-[26px] font-bold text-black leading-tight">
            We hit an unexpected error
          </h1>
          <p className="text-[13.5px] text-[#767676] leading-relaxed">
            {this.state.error?.message
              ? 'This view encountered a display problem. You can retry, reload the page, or return to the homepage.'
              : 'An unexpected error occurred while rendering this view.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={this.handleRetry}
              className="bg-[#ff6e20] hover:bg-[#e85d12] text-white text-[13.5px] font-semibold px-5 py-2.5 rounded-full transition-colors"
            >
              Retry
            </button>
            <button
              type="button"
              onClick={this.handleReload}
              className="bg-white border border-[#ececec] hover:border-black text-black text-[13.5px] font-semibold px-5 py-2.5 rounded-full transition-colors"
            >
              Reload page
            </button>
            <button
              type="button"
              onClick={this.handleGoHome}
              className="bg-white border border-[#ececec] hover:border-black text-black text-[13.5px] font-semibold px-5 py-2.5 rounded-full transition-colors"
            >
              Go home
            </button>
          </div>
        </div>
      </div>
    );
  }
}
