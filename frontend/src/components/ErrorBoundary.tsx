import React from "react";

type Props = {
  children: React.ReactNode;
  fallbackTitle?: string;
};

type State = {
  error: Error | null;
};

export class ErrorBoundary extends React.Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error("[HydroRoute ErrorBoundary]", error, info.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <div
          style={{
            padding: "20px",
            margin: "16px",
            borderRadius: "8px",
            border: "1px solid #ef4444",
            background: "rgba(239, 68, 68, 0.08)",
            color: "#fecaca",
            fontFamily: "system-ui, sans-serif",
          }}
        >
          <div style={{ fontWeight: 600, marginBottom: "6px" }}>
            {this.props.fallbackTitle ?? "View hit a runtime error"}
          </div>
          <div style={{ fontSize: "13px", opacity: 0.9, marginBottom: "12px" }}>
            {this.state.error.message}
          </div>
          <button
            type="button"
            onClick={() => this.setState({ error: null })}
            style={{
              padding: "6px 12px",
              borderRadius: "6px",
              border: "1px solid #f87171",
              background: "transparent",
              color: "#fee2e2",
              cursor: "pointer",
            }}
          >
            Retry view
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
