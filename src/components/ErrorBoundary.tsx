import React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';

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
    return {
      hasError: true,
      message: error?.message || '页面渲染出现异常，请刷新重试。',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('Application ErrorBoundary caught:', error, info);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen bg-[#F9F7F2] text-[#181715] flex flex-col items-center justify-center px-6 text-center">
        <AlertCircle className="w-7 h-7 text-[#9F3647]" strokeWidth={1.6} />
        <h1 className="mt-4 font-serif text-2xl font-medium">纸间 · InkPages 暂时中断</h1>
        <p className="mt-2 text-sm text-[#6E6960] max-w-md leading-relaxed">
          {this.state.message}
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-6 inline-flex items-center gap-1.5 px-4 py-2 rounded-xs bg-[#181715] text-[#F9F7F2] text-xs font-medium hover:bg-[#1E4D3B] transition-colors cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          重新载入页面
        </button>
      </div>
    );
  }
}
