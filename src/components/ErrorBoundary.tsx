import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  render() {
    if (this.state.hasError) {
      let friendly = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message) as {
          error?: string;
          operationType?: string;
          path?: string;
        };
        if (parsed && parsed.error) {
          friendly = `${parsed.error} (${parsed.operationType || 'op'} on ${parsed.path || 'database'})`;
        }
      } catch {
        // Keep plain message
      }

      return (
        <div className="min-h-dvh flex items-center justify-center p-6 bg-white dark:bg-[#1E2024] text-neutral-900 dark:text-neutral-100">
          <div className="max-w-lg w-full rounded-2xl border border-neutral-200 dark:border-[#383B42] bg-neutral-50 dark:bg-[#26282D] p-6 space-y-4">
            <h2 className="font-cinzel text-xl font-bold text-[#9A6F00] dark:text-[#D4AF37]">
              Alnas Sponsored Chat
            </h2>
            <p className="text-sm text-neutral-700 dark:text-neutral-300 break-words">
              {friendly}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-lg text-sm font-semibold bg-[#D4AF37] hover:bg-[#C59B27] text-neutral-950 transition-colors"
            >
              Reload Application
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
