import { Component, type ReactNode } from 'react';
import { Button } from './ui/button';

/** Keeps the menu alive if a page breaks, and offers a way out of a link that breaks it. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="p-6">
        <h1 className="text-xl font-semibold">This page has crashed</h1>
        <p className="mt-2 mb-4 max-w-[60ch] text-muted">
          It is a bug in algoviz. Starting over clears the graph or the schedule from the address.
        </p>
        <Button onClick={() => window.location.assign(window.location.pathname)}>Start over</Button>
      </div>
    );
  }
}
