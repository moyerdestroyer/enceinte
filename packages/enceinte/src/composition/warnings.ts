export type CompositionWarningReason =
  | 'narrative-order'
  | 'unsupported-geometry'
  | 'invalid-page-type'
  | 'invalid-placement'
  | 'unbounded-stage'
  | 'invalid-tail-target'
  | 'invalid-balloon-connection'
  | 'balloon-clipped-by-panel'
  | 'invalid-effect'
  | 'invalid-cuts';

export interface CompositionWarningDetail {
  readonly element: HTMLElement;
  readonly reason: CompositionWarningReason;
  readonly owners: readonly HTMLElement[];
  readonly message: string;
}

export interface WarningReporter {
  report(warnings: readonly CompositionWarningDetail[]): void;
  clear(): void;
}

/** Deduplicates enc:composition-warning events per element/reason and resets on recovery. */
export function createWarningReporter(root: HTMLElement): WarningReporter {
  const win = root.ownerDocument.defaultView!;
  const reported = new Map<HTMLElement, Set<CompositionWarningReason>>();

  return {
    report(warnings) {
      const active = new Map<HTMLElement, CompositionWarningDetail[]>();
      for (const warning of warnings) {
        const list = active.get(warning.element) ?? [];
        list.push(warning);
        active.set(warning.element, list);
      }
      for (const [element, list] of active) {
        const seen = reported.get(element) ?? new Set<CompositionWarningReason>();
        reported.set(element, seen);
        for (const warning of list) {
          if (seen.has(warning.reason)) continue;
          seen.add(warning.reason);
          root.dispatchEvent(new win.CustomEvent<CompositionWarningDetail>('enc:composition-warning', {
            detail: {
              element: warning.element,
              reason: warning.reason,
              owners: warning.owners,
              message: warning.message,
            },
          }));
        }
        for (const reason of seen) {
          if (!list.some((warning) => warning.reason === reason)) seen.delete(reason);
        }
      }
      for (const element of reported.keys()) {
        if (!active.has(element)) reported.delete(element);
      }
    },
    clear() {
      reported.clear();
    },
  };
}
