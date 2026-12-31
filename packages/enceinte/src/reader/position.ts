export const clamp01 = (value: number) => Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0));

export function createViewport(root: HTMLElement, stops: { element: HTMLElement }[], activeStop: () => number) {
  const win = root.ownerDocument.defaultView!;
  const isRootScrollable = () => {
    const style = win.getComputedStyle(root);
    return (style.overflowY === 'auto' || style.overflowY === 'scroll')
      && root.scrollHeight > root.clientHeight + 1;
  };

  const chromeHeight = () => Number.parseFloat(win.getComputedStyle(root).scrollMarginTop) || 0;

  const resetHorizontal = (direction: 'ltr' | 'rtl') => {
    const max = Math.max(0, root.scrollWidth - root.clientWidth);
    const right = win.getComputedStyle(root).direction === 'rtl' ? 0 : max;
    root.scrollLeft = direction === 'rtl' ? right : right - max;
  };

  const scrollToStop = (index: number, offsetY = 0) => {
    const rect = stops[index]!.element.getBoundingClientRect();
    const dy = clamp01(offsetY) * rect.height;
    if (isRootScrollable()) {
      const rootRect = root.getBoundingClientRect();
      root.scrollTo({ top: root.scrollTop + rect.top - rootRect.top - root.clientTop + dy, behavior: 'instant' });
    } else {
      win.scrollTo({ top: Math.max(0, win.scrollY + rect.top + dy - chromeHeight()), behavior: 'instant' });
    }
  };

  const viewportTop = () => isRootScrollable() ? root.getBoundingClientRect().top + root.clientTop : chromeHeight();

  const measureContinuousStop = (): number => {
    const scroller = isRootScrollable() ? root : root.ownerDocument.scrollingElement;
    const end = stops.length - 1;
    if (scroller && scroller.scrollTop > 0 && scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 1) {
      const last = stops[end]!.element.getBoundingClientRect();
      if (last.height > 0 && last.height < scroller.clientHeight * 0.65) {
        return end;
      }
    }
    const anchorY = isRootScrollable()
      ? root.getBoundingClientRect().top + root.clientTop + root.clientHeight * 0.35
      : chromeHeight() + (win.innerHeight - chromeHeight()) * 0.35;
    let bestIndex = activeStop();
    let bestDistance = Infinity;
    // Paired pages share a vertical interval. Prefer the selected page on ties.
    const selected = stops[bestIndex]!.element.getBoundingClientRect();
    // A short interlude reached by next() may end above the reading line.
    // Keep it selected while aligned to the viewport top (allow pixel rounding).
    if (selected.height > 0 && (Math.abs(selected.top - viewportTop()) <= 1
      || (selected.top <= anchorY && selected.bottom >= anchorY))) return bestIndex;
    for (let i = 0; i < stops.length; i++) {
      const rect = stops[i]!.element.getBoundingClientRect();
      if (rect.height <= 0) continue;
      if (rect.top <= anchorY && rect.bottom >= anchorY) {
        return i;
      }
      const distance = anchorY < rect.top ? rect.top - anchorY : anchorY - rect.bottom;
      if (distance < bestDistance) {
        bestDistance = distance;
        bestIndex = i;
      }
    }
    return bestIndex;
  };

  const measureTopOffset = () => {
    const rect = stops[activeStop()]!.element.getBoundingClientRect();
    return clamp01((viewportTop() - rect.top) / rect.height);
  };
  return { isRootScrollable, resetHorizontal, chromeHeight, scrollToStop, measureContinuousStop, measureTopOffset };
}
