/** Authored relationships, captured before paint normalization changes ancestry. */
export interface CompositionEntry {
  element: HTMLElement;
  stage: HTMLElement | null;
  panel: HTMLElement | null;
  owners: readonly HTMLElement[];
}

export function indexComposition(root: HTMLElement, book: HTMLElement) {
  const elements = [...book.querySelectorAll<HTMLElement>('.enc-panel, .enc-art, .enc-balloon, .enc-balloon-group, .enc-balloon-group > p, .enc-caption, .enc-sfx, .enc-anchor, [data-enc-owner]')]
    .filter((element) => element.closest('.enc-book') === book && element.closest('.enc-reader') === root);
  const panels = elements.filter((element) => element.matches('.enc-panel'));
  const stages = new Map<Element, Map<string, HTMLElement>>();
  for (const panel of panels) {
    const stage = panel.closest('.enc-page, .enc-spread');
    if (!stage || !panel.id) continue;
    const ids = stages.get(stage) ?? new Map<string, HTMLElement>();
    if (!ids.has(panel.id)) ids.set(panel.id, panel);
    stages.set(stage, ids);
  }
  const panelById = (stage: Element, id: string) => stages.get(stage)?.get(id) ?? null;
  const entries: CompositionEntry[] = elements.map((element) => {
    const stage = element.closest<HTMLElement>('.enc-page, .enc-spread');
    const panel = element.parentElement?.closest<HTMLElement>('.enc-panel') ?? null;
    const group = element.parentElement?.matches('.enc-balloon-group') ? element.parentElement : null;
    const explicit = (element.dataset.encOwner ?? group?.dataset.encOwner)?.trim().split(/\s+/).filter(Boolean);
    const owners = explicit && stage
      ? [...new Set(explicit)].flatMap((id) => panelById(stage, id) ?? [])
      : panel ? [panel] : [];
    return { element, stage, panel, owners };
  });
  return { entries, panelById };
}

export type Composition = ReturnType<typeof indexComposition>;
