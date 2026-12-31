import { parseVideoPlayPolicy } from './presets.js';
import type { VideoPlayPolicy } from './presets.js';

export interface MediaController {
  /** Re-evaluate playback after the visible stage set changes (page/spread navigation). */
  notifyStageChange(): void;
  /** Re-scan `video[data-enc-play]` elements and re-evaluate playback. Call after construction and after motion or DOM changes. */
  refresh(): void;
  /** Pause reader-started playback and release observers and listeners. Idempotent. */
  destroy(): void;
}

export interface MediaControllerHost {
  /** Whether playback must be suppressed under the current motion preference. */
  isReduced(): boolean;
  /** Whether the given stage is hidden by the reader's paginated stage slots. */
  isStageHidden(stage: HTMLElement | null): boolean;
}

interface VideoEntry {
  video: HTMLVideoElement;
  policy: VideoPlayPolicy;
  startedByReader: boolean;
  mutedByReader: boolean;
}

/**
 * Visible-only muted playback for `video[data-enc-play]` artwork inside one reader.
 * A video plays only while it intersects the viewport, its stage slot is visible, the
 * tab is visible and motion is not reduced; playback is always muted and browser
 * denial leaves the poster frame visible. `manual` policy videos are never touched.
 */
export function createMediaController(
  root: HTMLElement,
  book: HTMLElement,
  host: MediaControllerHost,
): MediaController {
  const win = root.ownerDocument.defaultView!;
  const doc = root.ownerDocument;
  let destroyed = false;
  let entries: VideoEntry[] = [];
  let observer: IntersectionObserver | null = null;
  const visible = new Set<VideoEntry>();

  const sync = () => {
    const reduced = host.isReduced();
    for (const entry of entries) {
      const hiddenStage = host.isStageHidden(entry.video.closest<HTMLElement>('.enc-page, .enc-spread'));
      const shouldPlay = !destroyed
        && !reduced
        && !doc.hidden
        && !hiddenStage
        && visible.has(entry)
        && !(entry.policy === 'enter' && entry.startedByReader && entry.video.ended);
      if (shouldPlay) {
        if (!entry.video.muted) {
          entry.video.muted = true;
          entry.mutedByReader = true;
        }
        // Keep native looping and in-progress playback intact across layout syncs.
        // An opt-in `enter` video may resume after a visibility pause, but does
        // not restart after reaching its natural end during this binding.
        if (!entry.video.paused) continue;
        entry.startedByReader = true;
        try {
          const promise = entry.video.play();
          if (promise && typeof promise.catch === 'function') promise.catch(() => {});
        } catch {
          // Ignore synchronous autoplay rejections so the poster stays visible.
        }
      } else if (entry.startedByReader || entry.policy === 'visible' || entry.policy === 'enter') {
        if (!entry.video.paused) entry.video.pause();
      }
    }
  };

  const onVisibilityChange = () => {
    if (!destroyed) sync();
  };

  const release = (entry: VideoEntry) => {
    if (entry.startedByReader && !entry.video.paused) entry.video.pause();
    if (entry.mutedByReader) entry.video.muted = false;
    visible.delete(entry);
  };

  const scan = () => {
    if (destroyed) return;
    observer?.disconnect();
    observer = null;
    const previous = new Map(entries.map(entry => [entry.video, entry]));
    entries = [];
    const videos = [...book.querySelectorAll<HTMLVideoElement>('video[data-enc-play]')]
      .filter((video) => video.closest('.enc-reader') === root);
    for (const video of videos) {
      const policy = parseVideoPlayPolicy(video.dataset.encPlay);
      if (!policy || policy === 'manual') continue;
      const existing = previous.get(video);
      if (existing?.policy === policy) {
        previous.delete(video);
        entries.push(existing);
      } else {
        entries.push({ video, policy, startedByReader: false, mutedByReader: false });
      }
    }
    for (const entry of previous.values()) release(entry);
    if (entries.length === 0) return;
    if (host.isReduced() || typeof win.IntersectionObserver !== 'function') {
      visible.clear();
      sync();
      return;
    }
    const byElement = new Map<Element, VideoEntry>(entries.map((entry) => [entry.video, entry]));
    observer = new win.IntersectionObserver((records) => {
      for (const record of records) {
        const entry = byElement.get(record.target);
        if (!entry) continue;
        if (record.isIntersecting) visible.add(entry);
        else visible.delete(entry);
      }
      sync();
    }, { threshold: 0.05 });
    for (const entry of entries) observer.observe(entry.video);
  };

  doc.addEventListener('visibilitychange', onVisibilityChange);

  return {
    notifyStageChange() {
      if (destroyed || host.isReduced()) return;
      sync();
    },
    refresh() {
      if (!destroyed) scan();
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      doc.removeEventListener('visibilitychange', onVisibilityChange);
      observer?.disconnect();
      for (const entry of entries) release(entry);
    },
  };
}
