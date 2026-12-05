import { Component, type ErrorInfo, type ReactNode } from "react";
import { AlertTriangle, Check, ChevronDown, ChevronUp, Copy, Home, RefreshCw } from "lucide-react";

import { reportLovableError } from "@/lib/lovable-error-reporting";

export interface ErrorFallbackContext {
  error: Error;
  componentStack?: string;
  reset: () => void;
}

export interface ErrorBoundaryProps {
  children: ReactNode;
  name?: string;
  title?: string;
  description?: string;
  resetKeys?: readonly unknown[];
  onError?: (error: Error, errorInfo: ErrorInfo) => void;
  onReset?: () => void;
  fallback?: ReactNode | ((context: ErrorFallbackContext) => ReactNode);
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
  componentStack?: string;
  showDetails: boolean;
  copied: boolean;
}

function normalizeError(value: unknown): Error {
  if (value instanceof Error) return value;
  if (typeof value === "string" && value.trim().length > 0) {
    return new Error(value);
  }
  if (value && typeof value === "object") {
    const maybeMessage = (value as { message?: unknown }).message;
    if (typeof maybeMessage === "string" && maybeMessage.trim().length > 0) {
      return new Error(maybeMessage);
    }
    try {
      return new Error(JSON.stringify(value));
    } catch {
      return new Error("An unexpected rendering error occurred.");
    }
  }
  return new Error("An unexpected rendering error occurred.");
}

function resetKeysChanged(prevKeys?: readonly unknown[], nextKeys?: readonly unknown[]): boolean {
  if (!prevKeys && !nextKeys) return false;
  if (!prevKeys || !nextKeys || prevKeys.length !== nextKeys.length) return true;
  return prevKeys.some((key, index) => !Object.is(key, nextKeys[index]));
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    error: null,
    componentStack: undefined,
    showDetails: false,
    copied: false,
  };

  private copyTimer: ReturnType<typeof setTimeout> | undefined;

  static getDerivedStateFromError(error: unknown): Partial<ErrorBoundaryState> {
    return {
      hasError: true,
      error: normalizeError(error),
    };
  }

  componentDidCatch(error: unknown, errorInfo: ErrorInfo): void {
    const normalized = normalizeError(error);
    const componentStack = errorInfo.componentStack || undefined;

    this.setState({ error: normalized, componentStack });
    console.error(`[ErrorBoundary:${this.props.name ?? "root"}]`, normalized, errorInfo);

    try {
      reportLovableError(normalized, {
        boundary: this.props.name ?? "react_error_boundary",
        ...(componentStack ? { componentStack } : {}),
      });
    } catch {
      // Never allow error reporting to crash the error boundary
    }

    try {
      this.props.onError?.(normalized, errorInfo);
    } catch {
      // Ignore secondary errors in custom error callbacks
    }
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps): void {
    if (this.state.hasError && resetKeysChanged(prevProps.resetKeys, this.props.resetKeys)) {
      this.reset();
    }
  }

  componentWillUnmount(): void {
    if (this.copyTimer) {
      clearTimeout(this.copyTimer);
    }
  }

  reset = (): void => {
    try {
      this.props.onReset?.();
    } catch {
      // Ensure boundary still clears even if reset hook throws
    }
    this.setState({
      hasError: false,
      error: null,
      componentStack: undefined,
      showDetails: false,
      copied: false,
    });
  };

  private reloadPage = (): void => {
    if (typeof window !== "undefined") {
      window.location.reload();
    }
  };

  private copyDetails = async (): Promise<void> => {
    if (typeof navigator === "undefined" || !navigator.clipboard || !this.state.error) return;
    const text = [
      `Error: ${this.state.error.message}`,
      this.state.error.stack ? `\nStack:\n${this.state.error.stack}` : "",
      this.state.componentStack ? `\nComponent Stack:${this.state.componentStack}` : "",
    ]
      .filter(Boolean)
      .join("\n");

    try {
      await navigator.clipboard.writeText(text);
      this.setState({ copied: true });
      if (this.copyTimer) clearTimeout(this.copyTimer);
      this.copyTimer = setTimeout(() => {
        this.setState({ copied: false });
      }, 2000);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  };

  render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const error = this.state.error ?? new Error("An unexpected rendering error occurred.");

    if (typeof this.props.fallback === "function") {
      return this.props.fallback({
        error,
        componentStack: this.state.componentStack,
        reset: this.reset,
      });
    }

    if (this.props.fallback !== undefined) {
      return this.props.fallback;
    }

    const title = this.props.title ?? "Something went wrong";
    const description =
      this.props.description ??
      "BuddyX encountered an unexpected rendering error. You can try recovering, reload the page, or head back home.";
    const hasTechnicalDetails = Boolean(error.stack || this.state.componentStack);

    return (
      <main
        role="alert"
        aria-live="assertive"
        className="flex min-h-screen items-center justify-center bg-background px-4 py-10 text-foreground buddy-bg"
      >
        <div className="w-full max-w-lg rounded-2xl border border-border bg-card/90 p-6 shadow-glow backdrop-blur-xl sm:p-8">
          <div className="flex items-start gap-4">
            <div className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-destructive/30 bg-destructive/10 text-destructive">
              <AlertTriangle className="size-5" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="font-display text-xl font-semibold tracking-tight text-foreground">
                {title}
              </h1>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{description}</p>
            </div>
          </div>

          <div className="mt-5 rounded-lg border border-border bg-background/70 px-3.5 py-2.5">
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Error message
            </p>
            <p className="mt-1 break-words font-mono text-sm text-foreground">{error.message}</p>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={this.reset}
              className="inline-flex h-9 cursor-pointer items-center justify-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground shadow transition-colors hover:bg-primary/90 focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring"
            >
              <RefreshCw className="size-4" aria-hidden="true" />
              Try again
            </button>
            <button
              type="button"
              onClick={this.reloadPage}
              className="inline-flex h-9 cursor-pointer items-center justify-center gap-2 rounded-md border border-input bg-background px-4 text-sm font-medium text-foreground shadow-sm transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring"
            >
              Reload page
            </button>
            <a
              href="/"
              className="inline-flex h-9 items-center justify-center gap-2 rounded-md border border-input bg-background px-4 text-sm font-medium text-foreground shadow-sm transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring"
            >
              <Home className="size-4" aria-hidden="true" />
              Go home
            </a>
          </div>

          {hasTechnicalDetails && (
            <div className="mt-5 border-t border-border pt-4">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  aria-expanded={this.state.showDetails}
                  onClick={() => this.setState((prev) => ({ showDetails: !prev.showDetails }))}
                  className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
                >
                  {this.state.showDetails ? (
                    <ChevronUp className="size-3.5" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="size-3.5" aria-hidden="true" />
                  )}
                  {this.state.showDetails ? "Hide technical details" : "Show technical details"}
                </button>
                {this.state.showDetails && (
                  <button
                    type="button"
                    onClick={() => void this.copyDetails()}
                    className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
                  >
                    {this.state.copied ? (
                      <>
                        <Check className="size-3.5 text-primary" aria-hidden="true" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="size-3.5" aria-hidden="true" />
                        Copy details
                      </>
                    )}
                  </button>
                )}
              </div>

              {this.state.showDetails && (
                <pre className="mt-3 max-h-56 overflow-auto rounded-lg border border-border bg-background/90 p-3 font-mono text-xs leading-relaxed text-muted-foreground">
                  {[error.stack, this.state.componentStack].filter(Boolean).join("\n")}
                </pre>
              )}
            </div>
          )}
        </div>
      </main>
    );
  }
}
