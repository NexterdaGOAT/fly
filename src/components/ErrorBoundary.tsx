import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  errorMessage: string | null;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = { errorMessage: null };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { errorMessage: error?.message || 'Unexpected rendering error.' };
  }

  public componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Skyline Flight runtime error:', error, info.componentStack);
  }

  private handleReload = () => {
    window.location.reload();
  };

  private handleResetAndReload = () => {
    try {
      localStorage.removeItem('skyline_flight_prefs');
      localStorage.removeItem('skyline_world_campaign_v1');
      localStorage.removeItem('skyline_career_v1');
    } catch {
      // ignore storage errors
    }
    window.location.reload();
  };

  public render() {
    if (this.state.errorMessage) {
      return (
        <div className="fixed inset-0 flex items-center justify-center bg-[#09111c] text-slate-100 p-6">
          <div className="max-w-md w-full rounded-xl border border-red-400/40 bg-[#0d1726] p-6 text-center shadow-2xl">
            <h1 className="text-xl font-bold text-white">Display Interrupted</h1>
            <p className="text-sm text-slate-300 mt-2">{this.state.errorMessage}</p>
            <div className="flex flex-wrap items-center justify-center gap-3 mt-5">
              <button
                type="button"
                onClick={this.handleReload}
                className="px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-sm cursor-pointer"
              >
                Reload
              </button>
              <button
                type="button"
                onClick={this.handleResetAndReload}
                className="px-4 py-2 rounded-lg border border-white/20 text-slate-200 hover:text-white text-sm cursor-pointer"
              >
                Reset Saved Data
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
