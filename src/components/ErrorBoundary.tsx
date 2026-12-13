import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'An unexpected error occurred.' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('WEALVANO UI Error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-white text-neutral-950 flex items-center justify-center px-6 py-16">
          <div className="max-w-md w-full border border-neutral-200 p-8 text-center">
            <p className="text-xs tracking-[0.22em] uppercase text-neutral-500 mb-3">WEALVANO</p>
            <h1 className="font-editorial text-3xl mb-4">Something interrupted your session</h1>
            <p className="text-sm text-neutral-600 mb-6 leading-relaxed">
              We could not complete that request. Please reload the page to continue browsing.
            </p>
            <button
              type="button"
              onClick={() => window.location.assign('/')}
              className="px-6 py-3 bg-neutral-950 text-white text-xs tracking-[0.18em] uppercase hover:bg-neutral-800 transition-colors"
            >
              Return Home
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
