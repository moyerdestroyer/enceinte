import { describe, expect, it } from 'vitest';
import { createWarningReporter } from '../src/composition/warnings';
import type { CompositionWarningDetail } from '../src/composition/warnings';

function fakeRoot() {
  const dispatched: { type: string; detail: CompositionWarningDetail }[] = [];
  class FakeCustomEvent<T> {
    type: string;
    detail: T;
    constructor(type: string, init: { detail: T }) {
      this.type = type;
      this.detail = init.detail;
    }
  }
  const root = {
    ownerDocument: { defaultView: { CustomEvent: FakeCustomEvent } },
    dispatchEvent(event: { type: string; detail: CompositionWarningDetail }) {
      dispatched.push(event);
      return true;
    },
  } as unknown as HTMLElement;
  return { root, dispatched };
}

describe('composition warning reporter', () => {
  it('deduplicates repeated warnings and re-emits after recovery or clear', () => {
    const { root, dispatched } = fakeRoot();
    const reporter = createWarningReporter(root);
    const stage = {} as HTMLElement;
    const panel = {} as HTMLElement;

    const first: CompositionWarningDetail = {
      element: stage, reason: 'invalid-page-type', owners: [], message: 'Invalid type.',
    };
    const second: CompositionWarningDetail = {
      element: stage, reason: 'unbounded-stage', owners: [], message: 'Zero height.',
    };
    const breakout: CompositionWarningDetail = {
      element: panel, reason: 'narrative-order', owners: [panel], message: 'Blocked.',
    };

    reporter.report([first, second, breakout]);
    expect(dispatched).toHaveLength(3);
    expect(dispatched.map((event) => [event.type, event.detail.reason])).toEqual([
      ['enc:composition-warning', 'invalid-page-type'],
      ['enc:composition-warning', 'unbounded-stage'],
      ['enc:composition-warning', 'narrative-order'],
    ]);

    // Identical warnings do not re-emit across refreshes.
    reporter.report([first, second, breakout]);
    expect(dispatched).toHaveLength(3);

    // Resolving one reason on a multi-warning element lets it re-emit if it recurs.
    reporter.report([first]);
    expect(dispatched).toHaveLength(3);
    reporter.report([first, second]);
    expect(dispatched).toHaveLength(4);
    expect(dispatched[3]!.detail.reason).toBe('unbounded-stage');

    // Clearing resets the lifecycle (for teardown/reinit).
    reporter.clear();
    reporter.report([first]);
    expect(dispatched).toHaveLength(5);
    expect(dispatched[4]!.detail.reason).toBe('invalid-page-type');
  });
});
