import { Component, type ErrorInfo, type ReactNode } from 'react';
import { RotateCcw, ShieldAlert } from 'lucide-react';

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
    return {
      hasError: true,
      message: error?.message || 'An unexpected interface error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('AarogyNet UI boundary caught error:', error, info.componentStack);
  }

  handleReset = () => {
    this.setState({ hasError: false, message: '' });
    if (typeof window !== 'undefined') {
      window.location.href = '/';
    }
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="mx-auto my-16 max-w-lg rounded border border-[#D9AEB2] bg-white p-6 shadow-sm">
          <div className="flex items-start gap-3">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[#881C24]" aria-hidden="true" />
            <div>
              <h1 className="font-serif text-lg font-bold text-[#1C242B]">
                Unable to render this view
              </h1>
              <p className="mt-1.5 text-sm leading-relaxed text-[#4A5560]">
                AarogyNet encountered an unexpected error while displaying this screen. Your underlying surveillance dataset and local analyst notes are unaffected.
              </p>
              <p className="mt-2 rounded border border-[#DDD8CE] bg-[#F7F6F2] px-3 py-2 font-mono text-[11px] text-[#4A5560]">
                {this.state.message}
              </p>
              <button
                type="button"
                onClick={this.handleReset}
                className="mt-4 inline-flex items-center gap-1.5 rounded bg-[#1E4D6B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#14354A]"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Return to Overview
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
