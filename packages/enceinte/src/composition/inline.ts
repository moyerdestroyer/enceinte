/** Restore only declarations still owned by a reader write. Preserve the
 * author's original spelling when no other subsystem has edited the style. */
export function writeInline(element: HTMLElement, write: (style: CSSStyleDeclaration) => void) {
  const { style } = element;
  const raw = element.getAttribute('style');
  const snapshot = () => new Map([...style].map(name =>
    [name, [style.getPropertyValue(name), style.getPropertyPriority(name)] as const]));
  const before = snapshot();
  write(style);
  const after = snapshot();
  const changes = [...new Set([...before.keys(), ...after.keys()])].filter(name => {
    const original = before.get(name);
    const written = after.get(name);
    return original?.[0] !== written?.[0] || original?.[1] !== written?.[1];
  });
  return () => {
    for (const name of changes) {
      const written = after.get(name);
      if (style.getPropertyValue(name) !== (written?.[0] ?? '') ||
          style.getPropertyPriority(name) !== (written?.[1] ?? '')) continue;
      const original = before.get(name);
      if (original) style.setProperty(name, ...original);
      else style.removeProperty(name);
    }
    if (style.length === before.size && [...before].every(([name, [value, priority]]) =>
      style.getPropertyValue(name) === value && style.getPropertyPriority(name) === priority)) {
      // Flush pending CSSOM serialization before removing an absent attribute.
      element.setAttribute('style', raw ?? '');
      if (raw === null) element.removeAttribute('style');
    }
  };
}
