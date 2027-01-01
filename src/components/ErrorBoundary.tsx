import { Component, ErrorInfo, ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let readable = 'Something went wrong while loading Cadence.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string };
      if (parsed?.error) {
        readable = 'Access check failed. Please sign in again or retry.';
      }
    } catch {
      if (error.message && error.message.length < 180) {
        readable = error.message;
      }
    }
    return { hasError: true, message: readable };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Unhandled UI error:', error, info.componentStack);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen w-full bg-[#0E0E10] text-[#E6E8EC] flex items-center justify-center p-6">
        <div className="w-full max-w-[380px] rounded-[10px] bg-[#131316] border border-white/[0.08] p-6 space-y-4">
          <h1 className="text-[16px] font-semibold text-zinc-100">
            Unable to load workspace
          </h1>
          <p className="text-[13px] text-zinc-400 leading-relaxed">
            {this.state.message}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="h-9 px-4 rounded-[6px] bg-[#E6E8EC] hover:bg-white text-[#0E0E10] text-[13px] font-medium transition-colors cursor-pointer whitespace-nowrap"
          >
            Reload page
          </button>
        </div>
      </div>
    );
  }
}
