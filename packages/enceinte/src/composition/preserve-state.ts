/** Reparenting is paint work: retain native focus, selection and scroll position. */
export function preserveState<T>(root: HTMLElement, mutate: () => T): T {
  const doc = root.ownerDocument;
  const win = doc.defaultView!;
  const active = doc.activeElement;
  const focus = (active instanceof win.HTMLElement || active instanceof win.SVGElement) && root.contains(active) ? active : null;
  const selection = win.getSelection();
  const selected = selection?.anchorNode && selection.focusNode && root.contains(selection.anchorNode) && root.contains(selection.focusNode)
    ? { anchor: selection.anchorNode, anchorOffset: selection.anchorOffset, focus: selection.focusNode, focusOffset: selection.focusOffset }
    : null;
  const scroll: { element: HTMLElement; left: number; top: number }[] = [];
  const descendants = root.querySelectorAll<HTMLElement>('*');
  for (let i = -1; i < descendants.length; i++) {
    const element = i === -1 ? root : descendants[i]!;
    const left = element.scrollLeft;
    const top = element.scrollTop;
    if (left || top) scroll.push({ element, left, top });
  }
  const windowScroll = { x: win.scrollX, y: win.scrollY };
  const result = mutate();
  if (focus?.isConnected && doc.activeElement !== focus) focus.focus({ preventScroll: true });
  if (selected && selected.anchor.isConnected && selected.focus.isConnected) {
    const maxOffset = (node: Node) => (node.nodeType === 3 ? (node.textContent?.length ?? 0) : node.childNodes.length);
    const anchorOffset = Math.min(selected.anchorOffset, maxOffset(selected.anchor));
    const focusOffset = Math.min(selected.focusOffset, maxOffset(selected.focus));
    try {
      selection!.setBaseAndExtent(selected.anchor, anchorOffset, selected.focus, focusOffset);
    } catch {
      // Ignore unrecoverable DOM selection shifts during structural teardown.
    }
  }
  for (const { element, left, top } of scroll) element.scrollTo(left, top);
  if (win.scrollX !== windowScroll.x || win.scrollY !== windowScroll.y) win.scrollTo(windowScroll.x, windowScroll.y);
  return result;
}
