/** Parse "#stage-id" or "#stage-id@42" (optional 0–100 vertical percentage offset). */
export function parseReaderHash(rawHash: string): { pageId: string; offsetY: number } | null {
  const cleaned = rawHash.replace(/^#/, '').trim();
  if (!cleaned) return null;
  const match = /^([^@\s]+)(?:@(\d+(?:\.\d+)?))?$/.exec(cleaned);
  if (!match) return null;
  let pageId = match[1]!;
  try {
    pageId = decodeURIComponent(pageId);
  } catch {
    // Keep raw token if percent-encoding is malformed.
  }
  if (!pageId) return null;
  const pct = match[2] !== undefined ? Number.parseFloat(match[2]) : 0;
  if (!Number.isFinite(pct) || pct < 0 || pct > 100) return null;
  return { pageId, offsetY: pct / 100 };
}

/** Format a stable hash; omits @offset when at top of stage. */
export function formatReaderHash(pageId: string, offsetY = 0): string {
  const pct = Math.round(Math.min(1, Math.max(0, offsetY)) * 100);
  return pct > 0 ? `#${encodeURIComponent(pageId)}@${pct}` : `#${encodeURIComponent(pageId)}`;
}

/** Preserve host state. Restoration never writes another entry. */
export function pushReaderHash(win: Window, hash: string) {
  if (win.location.hash === hash) return;
  try {
    win.history.pushState(win.history.state, '', hash);
  } catch {
    // History can be unavailable inside a sandboxed reader.
  }
}
