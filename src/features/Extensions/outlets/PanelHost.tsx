import { Component, Fragment, Suspense, useCallback, useEffect, useMemo } from "react";
import type { ErrorInfo, ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "react-toastify";
import { AssetSessionError, resumeAssetSession, retainAssetSession } from "./assetSession";
import { createExtensionApi } from "./createExtensionApi";
import { getLazyExtensionPanel } from "./lazyPanel";
import type { PanelProps } from "./sdk";
import type { Contribution } from "./useExtensionUi";

const noop = () => {};

const SEVERITIES = { info: 1, success: 1, warning: 1, error: 1 };

function SessionErrorNotice({ error, onRetry }: { error: AssetSessionError; onRetry: () => void }) {
  const otherAccount = error.code === "other-account";
  const retry = () => {
    // Taking the cookie back is an explicit choice: it signs the other tab's account out of extension content.
    if (otherAccount) resumeAssetSession().then(onRetry, onRetry);
    else onRetry();
  };
  return (
    <div role="alert" className="space-y-2 text-sm text-muted-foreground">
      <p>{error.message}</p>
      <div className="flex gap-2">
        <button type="button" className="underline" onClick={retry}>
          {otherAccount ? "Use this account here" : "Try again"}
        </button>
        <button type="button" className="underline" onClick={() => window.location.reload()}>
          Reload page
        </button>
      </div>
    </div>
  );
}

class PanelErrorBoundary extends Component<
  /** `resetKey`: a change clears a failure, so a new context gets a retry. */
  { fallback: ReactNode; children: ReactNode; resetKey: string },
  { error: Error | null; attempt: number }
> {
  state = { error: null as Error | null, attempt: 0 };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidUpdate(prev: { resetKey: string }) {
    if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: null });
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Extension panel failed", error, info.componentStack);
  }

  private retry = () => this.setState((s) => ({ error: null, attempt: s.attempt + 1 }));

  render() {
    const { error, attempt } = this.state;
    if (error instanceof AssetSessionError) return <SessionErrorNotice error={error} onRetry={this.retry} />;
    if (error) return this.props.fallback;
    // A new key discards the cached failed lazy component, so a retry loads from scratch.
    return <Fragment key={attempt}>{this.props.children}</Fragment>;
  }
}

type ContributionPanelProps = {
  contribution: Contribution;
  /** The outlet context as JSON: pages pass it as an inline literal, so this keeps its identity stable. */
  contextKey: string;
  onDataChanged?: () => void;
  /** Spread onto the panel after the base props. */
  extraProps?: Record<string, unknown>;
};

function ContributionPanel({ contribution: c, contextKey, onDataChanged, extraProps }: ContributionPanelProps) {
  // The cache, not this memo, keeps the identity: this component sits inside the Suspense
  // boundary, so its memo is discarded on every retry while the panel is still loading.
  const Panel = useMemo(
    () => getLazyExtensionPanel(c),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [c.extension, c.entry, c.module]
  );
  const api = useMemo(() => createExtensionApi(), []);
  // Lazy chunks load after the first render, so the session must stay renewed while a panel is mounted.
  useEffect(() => retainAssetSession(), []);

  const notify = useCallback<PanelProps<unknown>["notify"]>((message, severity = "info") => {
    // severity comes from the remote: fall back to info for unknown values
    const show = Object.hasOwn(SEVERITIES, severity) ? toast[severity] : toast.info;
    show(message);
  }, []);
  const props = useMemo<PanelProps<unknown>>(
    () => ({
      context: JSON.parse(contextKey) as unknown,
      api,
      notify,
      onDataChanged: onDataChanged ?? noop,
    }),
    [contextKey, api, notify, onDataChanged]
  );

  return <Panel {...props} {...extraProps} />;
}

type PanelHostProps = ContributionPanelProps & {
  /** Shown instead of the panel when it fails to load or render. */
  errorFallback: ReactNode;
};

/** Loads and renders one contribution: error boundary and spinner around the remote panel. */
export default function PanelHost({ errorFallback, ...panel }: PanelHostProps) {
  const { extension, entry, module } = panel.contribution;
  // Keyed by the contribution, not the context: a new context is a prop update, not a remount.
  return (
    <PanelErrorBoundary key={`${extension}|${entry}|${module}`} resetKey={panel.contextKey} fallback={errorFallback}>
      <Suspense fallback={<Loader2 className="animate-spin" size={16} />}>
        <ContributionPanel {...panel} />
      </Suspense>
    </PanelErrorBoundary>
  );
}
