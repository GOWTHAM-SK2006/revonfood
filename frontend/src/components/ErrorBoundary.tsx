import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'Something went wrong' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="mx-auto my-12 max-w-md rounded-3xl border border-softborder bg-cardlight p-8 text-center shadow-soft">
          <h2 className="font-serif text-2xl font-bold text-chocolate">Unexpected Error</h2>
          <p className="mt-2 text-sm text-mocha">{this.state.message}</p>
          <button
            onClick={() => window.location.assign('/')}
            className="mt-5 rounded-full bg-amberbrand px-6 py-2.5 text-sm font-semibold text-white"
          >
            Return Home
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

