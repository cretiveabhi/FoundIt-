import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let readable = error.message || 'An unexpected application error occurred.';
    try {
      const parsed = JSON.parse(error.message) as {
        error?: string;
        operationType?: string;
        path?: string;
      };
      if (parsed && parsed.error) {
        readable = `Database ${parsed.operationType ?? 'operation'} failed on ${
          parsed.path ?? 'collection'
        }: ${parsed.error}`;
      }
    } catch {
      // keep raw message
    }
    return { hasError: true, message: readable };
  }

  componentDidCatch(error: Error) {
    console.error('Application ErrorBoundary caught:', error);
  }

  handleReset = () => {
    this.setState({ hasError: false, message: '' });
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F5DF19] flex items-center justify-center p-6">
          <div className="max-w-lg w-full brutal-card rounded-2xl p-8">
            <div className="flex items-center gap-3 text-[#0B0B0B] mb-3">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h2 className="text-lg font-extrabold text-[#0B0B0B]">Something went wrong</h2>
            </div>
            <p className="text-sm text-neutral-700 leading-relaxed mb-6 break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={this.handleReset}
              className="btn-brutal-primary inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold rounded-full whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" />
              Reload FoundIt!
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
