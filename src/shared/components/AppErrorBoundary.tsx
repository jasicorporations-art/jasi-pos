import React from "react";

type State = { hasError: boolean };

export class AppErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: unknown) {
    console.error("Unhandled UI error", error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="m-6 rounded-xl border border-slate-800 bg-slate-900 p-6 text-slate-100">
          <h2 className="text-lg font-semibold">Algo salió mal</h2>
          <p className="mt-2 text-sm text-slate-400">Recarga la pantalla. Si continúa, contacta al administrador.</p>
        </div>
      );
    }
    return this.props.children;
  }
}
