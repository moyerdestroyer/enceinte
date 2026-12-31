declare const __LAB_TERMS__: Record<string, string>;

export function initializeReferenceSearch(): () => void {
  const query = document.querySelector<HTMLInputElement>('#reference-query');
  const list = document.querySelector<HTMLElement>('#reference-list');
  const count = document.querySelector<HTMLElement>('#reference-count');
  if (!query || !list || !count) return () => {};

  const prefix = query.dataset.referencePrefix ?? 'labs/';
  const terms = Object.entries(__LAB_TERMS__);
  const listeners = new AbortController();

  function search() {
    const needle = query!.value.trim().toLowerCase();
    const hits = needle ? terms.filter(([term]) => term.includes(needle)) : terms;
    const shown = needle ? hits : hits.slice(0, 24);
    count!.textContent = needle
      ? `${hits.length} ${hits.length === 1 ? 'match' : 'matches'}`
      : `${hits.length} indexed terms · showing first 24`;
    list!.replaceChildren(...shown.map(([term, link]) => {
      const item = document.createElement('li');
      const anchor = document.createElement('a');
      anchor.href = prefix + link;
      anchor.textContent = term;
      item.append(anchor);
      return item;
    }));
  }

  query.disabled = false;
  query.addEventListener('input', search, { signal: listeners.signal });
  search();
  return () => listeners.abort();
}
