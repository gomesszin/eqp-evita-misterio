import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'Ocorreu um erro inesperado.',
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error:', error, errorInfo);
  }

  private handleReload = () => {
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-svh flex-col items-center justify-center bg-[#090D0B] px-6 text-center text-[#F4F6F4]">
          <AlertCircle className="h-12 w-12 text-[#FACC15]" aria-hidden="true" />
          <h1 className="mt-4 font-display text-4xl font-bold">
            Ops, algo saiu do esperado
          </h1>
          <p className="mt-2 max-w-md text-sm leading-relaxed text-[#9AA8A0]">
            Recarregue a página para reconectar à sua sala do EQUIPE EVITA
            MISTÉRIO.
          </p>
          <button
            type="button"
            onClick={this.handleReload}
            className="mt-6 flex min-h-[44px] items-center gap-2 rounded-md bg-[#22C55E] px-5 py-2.5 text-sm font-bold text-[#090D0B] transition-colors hover:bg-[#16A34A] cursor-pointer"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>Recarregar página</span>
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
