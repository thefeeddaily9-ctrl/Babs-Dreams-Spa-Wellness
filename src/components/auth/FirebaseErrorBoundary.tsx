import React from 'react';
import { AlertCircle } from 'lucide-react';
import { AuraButton } from '@/src/components/common/GlassMotion';

interface State {
  hasError: boolean;
  summary: string;
}

/**
 * Error boundary catching structured Firestore rule denials or unexpected runtime
 * failures without exposing internal stack traces or secrets to end users.
 */
export class FirebaseErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  state: State = { hasError: false, summary: '' };

  static getDerivedStateFromError(error: Error): State {
    let summary = 'An unexpected error occurred. Please refresh and try again.';
    try {
      const parsed = JSON.parse(error.message) as { operationType?: string; error?: string };
      if (parsed?.operationType) {
        summary = `Unable to complete database ${parsed.operationType} request. Please verify your permissions and try again.`;
      }
    } catch {
      // Keep safe generic summary
    }
    return { hasError: true, summary };
  }

  componentDidCatch(error: Error): void {
    console.error('AURA runtime boundary caught:', error.message);
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="min-h-screen flex items-center justify-center aura-ambient-canvas p-6">
        <div className="max-w-md w-full glass-light-strong rounded-3xl p-8 text-center space-y-4">
          <div className="mx-auto h-12 w-12 rounded-2xl bg-[#991B1B]/10 flex items-center justify-center text-[#991B1B]">
            <AlertCircle className="h-6 w-6" />
          </div>
          <h1 className="font-serif text-2xl text-[#203D2A]">Connection Issue</h1>
          <p className="text-xs text-[#777B73] leading-relaxed">{this.state.summary}</p>
          <AuraButton
            variant="primary"
            size="sm"
            onClick={() => {
              this.setState({ hasError: false, summary: '' });
              window.location.reload();
            }}
          >
            Reload Application
          </AuraButton>
        </div>
      </div>
    );
  }
}
