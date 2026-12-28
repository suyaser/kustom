// One broken picture must not take the whole page or the window with it.
import { Component, Fragment, type ReactNode } from 'react';
export class Safe extends Component<{ children: ReactNode; small?: boolean }, { broke: boolean }> {
  override state = { broke: false };
  static getDerivedStateFromError() {
    return { broke: true };
  }
  override componentDidCatch(e: unknown) {
    console.error('fight: a part of the page broke', e);
  }
  override render() {
    return this.state.broke ? (
      <div className="safe" role="alert">
        <b>This part did not open.</b>
        <button type="button" className="btn gold" onClick={() => this.setState({ broke: false })}>
          Try again
        </button>
        {!this.props.small && (
          <a className="btn" href="#tonight" onClick={() => this.setState({ broke: false })}>
            Back to tonight
          </a>
        )}
      </div>
    ) : (
      this.props.children
    );
  }
}
/** An error on the way out of a page has no page left to land in. The site is put up once more, at the same place; if it keeps breaking, it says so. */
export class Standing extends Component<{ children: ReactNode }, { down: boolean; no: number }> {
  override state = { down: false, no: 0 };
  private falls: number[] = [];
  static getDerivedStateFromError() {
    return { down: true };
  }
  override componentDidCatch(e: unknown) {
    console.error('fight: the site broke, it is put up again', e);
    const now = Date.now();
    this.falls = [...this.falls.filter((t) => now - t < 10000), now];
    if (this.falls.length < 4) this.setState((s) => ({ down: false, no: s.no + 1 }));
  }
  override render() {
    return this.state.down ? (
      <div className="safe" role="alert">
        <b>Something broke.</b>
        <button type="button" className="btn gold" onClick={() => location.reload()}>
          Open the site again
        </button>
      </div>
    ) : (
      <Fragment key={this.state.no}>{this.props.children}</Fragment>
    );
  }
}
