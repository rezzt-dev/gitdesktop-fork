import { Component, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { trackCaughtError } from "@/lib/analytics";
import { useUiStore } from "@/lib/stores/ui";

interface State {
  error: Error | null;
}

export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  // The navigation lands later, inside a view transition: clearing the error
  // before it does would re-render the screen that just crashed.
  goToRepositories = () => {
    const unsubscribe = useUiStore.subscribe((state) => {
      // `closeRepo` writes its interaction counter first, still on this view.
      if (state.view !== "welcome") return;
      unsubscribe();
      this.setState({ error: null });
    });
    useUiStore.getState().closeRepo();
  };

  componentDidCatch(error: Error): void {
    // Runs before React re-dispatches the same error to window.onerror, so this
    // (fatal) report registers the error and the global handler skips it.
    trackCaughtError(error, true);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="flex h-screen flex-col items-center justify-center gap-3 p-8">
          <p className="text-sm font-medium">Something went wrong</p>
          <p className="max-w-lg text-center text-xs text-muted-foreground">
            This screen couldn't be drawn. Try again, reload the app, or go back
            to your repositories.
          </p>
          <p className="verbatim max-w-lg text-center font-mono text-[11px] text-muted-foreground">
            {this.state.error.message}
          </p>
          <div className="flex gap-2">
            <Button size="sm" onClick={() => this.setState({ error: null })}>
              Try again
            </Button>
            {/* Escape hatch when the error is deterministic and "Try again" just
                re-renders into the same crash — a full reload resets everything. */}
            <Button
              size="sm"
              variant="outline"
              onClick={() => window.location.reload()}
            >
              Reload
            </Button>
            <Button size="sm" variant="outline" onClick={this.goToRepositories}>
              Back to repositories
            </Button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
