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
    console.error('ErrorBoundary caught error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FFDBE2] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-[#F4C4CF] rounded-2xl p-8 text-center shadow-xs">
            <h1 className="font-display text-2xl font-semibold text-[#303030] mb-2">
              Something went wrong
            </h1>
            <p className="text-sm text-[#4A4A4A] mb-6 leading-relaxed">
              We encountered an issue loading this view. Your saved Cake+ data remains safe.
            </p>
            <button
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.reload();
              }}
              className="px-5 py-2.5 bg-[#E34F4D] text-white text-sm font-semibold rounded-lg hover:bg-[#cc413f] transition-colors cursor-pointer"
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
