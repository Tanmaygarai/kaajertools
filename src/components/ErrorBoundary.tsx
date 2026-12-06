import React from 'react';
import { AlertTriangle, Home, RefreshCw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  details: string | null;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = {
      hasError: false,
      message: '',
      details: null,
    };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    const raw = error instanceof Error ? error.message : String(error);
    try {
      const parsed = JSON.parse(raw) as {
        error?: string;
        operationType?: string;
        path?: string | null;
      };
      if (parsed && typeof parsed === 'object' && parsed.operationType) {
        return {
          hasError: true,
          message: parsed.error || 'Firestore permission or network error occurred.',
          details: `Operation: ${parsed.operationType} | Path: ${parsed.path || 'unknown'}`,
        };
      }
    } catch {
      // plain error message
    }
    return {
      hasError: true,
      message: raw || 'Something went wrong while rendering the page.',
      details: null,
    };
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen bg-[var(--bg)] text-[var(--tx)] flex items-center justify-center p-4">
        <div className="max-w-lg w-full bg-[var(--card)] border border-[var(--bd)] rounded-[20px] p-6 sm:p-7 space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-[12px] bg-rose-500/15 text-rose-600 dark:text-rose-400 grid place-items-center shrink-0">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-lg font-bold m-0">সাময়িক সমস্যা হয়েছে / Unexpected Error</h1>
              <p className="text-xs text-[var(--mut)] m-0">
                অনুগ্রহ করে রিলোড করুন অথবা হোম পেজে ফিরে যান।
              </p>
            </div>
          </div>

          <div className="rounded-[12px] bg-[var(--bg)] border border-[var(--bd)] p-3.5 text-xs space-y-1.5">
            <div className="font-semibold break-words">{this.state.message}</div>
            {this.state.details && (
              <div className="font-mono text-[11px] text-[var(--mut)] break-all">
                {this.state.details}
              </div>
            )}
            {this.state.message.toLowerCase().includes('permission') && (
              <div className="pt-1 text-[11px] text-amber-700 dark:text-amber-300">
                Firebase Console → Firestore Database → Rules-এ <code className="font-mono">firestore.rules</code> পেস্ট করে Publish করা আছে কি না যাচাই করুন।
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-1.5 rounded-[10px] px-4 py-2 text-sm font-bold bg-[#0f2a5c] hover:bg-[#193d7f] text-white cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              Reload Page
            </button>
            <button
              type="button"
              onClick={() => {
                window.location.hash = '#home';
                this.setState({ hasError: false, message: '', details: null });
              }}
              className="inline-flex items-center gap-1.5 rounded-[10px] px-4 py-2 text-sm font-bold border border-[var(--bd)] bg-[var(--bg)] hover:border-[#f57c00] cursor-pointer"
            >
              <Home className="w-4 h-4" />
              Go Home
            </button>
          </div>
        </div>
      </div>
    );
  }
}
