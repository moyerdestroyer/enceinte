import { writeInline } from '../composition/inline.js';
import { createWarningReporter } from '../composition/warnings.js';
import type { CompositionWarningDetail } from '../composition/warnings.js';
import { createMediaController } from '../media/controller.js';
import {
  computeParallaxShift,
  parseEffectPreset,
  parseEffectTrigger,
  parseMotionPreference,
  parseParallaxFactor,
} from './presets.js';
import type { EffectEventDetail, EffectPreset, EffectTrigger, MotionPreference } from './presets.js';

export interface EffectsController {
  readonly motion: MotionPreference;
  setMotion(preference: MotionPreference): void;
  notifyStageChange(): void;
  triggerEffect(element: Element): boolean;
  refresh(): void;
  destroy(): void;
}

interface EffectEntry {
  element: HTMLElement;
  effect: EffectPreset;
  trigger: EffectTrigger;
  replay: boolean;
  observeTarget: HTMLElement;
  stage: HTMLElement | null;
  activatedOnce: boolean;
}

interface ParallaxEntry {
  element: HTMLElement;
  host: HTMLElement;
  factor: number;
  axis: 'x' | 'y';
  hadStyle: boolean;
}

interface StaggeredChild {
  element: HTMLElement;
  container: HTMLElement;
  addedEffect: string | null;
  restoreDelay?: () => void;
}

function parseDurationSeconds(raw: string): number {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed || trimmed === '0') return 0;
  const match = /^([+-]?(?:\d+\.?\d*|\.\d+))(ms|s)$/.exec(trimmed);
  if (!match) return 0;
  const value = Number.parseFloat(match[1]!);
  if (!Number.isFinite(value) || value < 0) return 0;
  return match[2] === 'ms' ? value / 1000 : value;
}

function isStageHidden(stage: HTMLElement | null): boolean {
  if (!stage) return false;
  const slot = stage.closest<HTMLElement>('.enc-stage-slot');
  return Boolean(slot?.hasAttribute('data-enc-hidden'));
}

export function enhanceEffects(
  root: HTMLElement,
  book: HTMLElement,
  initialMotion: MotionPreference,
  syncDecoration: (element: HTMLElement) => void,
): EffectsController {
  const win = root.ownerDocument.defaultView!;
  const doc = root.ownerDocument;
  const hadMotionAttr = root.hasAttribute('data-enc-motion');
  const initialMotionAttr = root.getAttribute('data-enc-motion');
  const warningReporter = createWarningReporter(root);
  const reducedQuery = typeof win.matchMedia === 'function'
    ? win.matchMedia('(prefers-reduced-motion: reduce)')
    : null;

  let userPreference: MotionPreference = initialMotion;
  let destroyed = false;
  let frame = 0;

  let effectEntries: EffectEntry[] = [];
  let parallaxEntries: ParallaxEntry[] = [];
  let overlayEntries: HTMLElement[] = [];
  let staggeredChildren: StaggeredChild[] = [];

  const visibleParallax = new Set<ParallaxEntry>();
  const visibleOverlays = new Set<HTMLElement>();
  let effectObserver: IntersectionObserver | null = null;
  let visibilityObserver: IntersectionObserver | null = null;
  let parallaxObserver: IntersectionObserver | null = null;

  const isReduced = () => userPreference === 'reduced' || Boolean(reducedQuery?.matches);

  // Visible-only muted video playback lives in the media module; motion state stays here.
  const media = createMediaController(root, book, { isReduced, isStageHidden });

  const syncRootMotionAttr = () => {
    if (isReduced()) root.setAttribute('data-enc-motion', 'reduced');
    else if (hadMotionAttr && initialMotionAttr !== null && initialMotionAttr !== 'reduced') {
      root.setAttribute('data-enc-motion', initialMotionAttr);
    } else {
      root.removeAttribute('data-enc-motion');
    }
  };

  const dispatchEffectEnter = (entry: EffectEntry) => {
    root.dispatchEvent(new win.CustomEvent<EffectEventDetail>('enc:effect-enter', {
      detail: { element: entry.element, effect: entry.effect, trigger: entry.trigger },
    }));
  };

  const activateEffect = (entry: EffectEntry): boolean => {
    if (destroyed || isReduced()) return false;
    const isActive = entry.element.getAttribute('data-enc-effect-state') === 'active';
    if (isActive && !entry.replay) return false;
    if (isActive) {
      // Flush the armed state for both the panel and its sibling decoration
      // so transitions and finite animations can replay together.
      if (entry.effect === 'shake') entry.element.removeAttribute('data-enc-effect-state');
      else entry.element.setAttribute('data-enc-effect-state', 'armed');
      syncDecoration(entry.element);
      void entry.element.offsetWidth;
    }
    entry.element.setAttribute('data-enc-effect-state', 'active');
    syncDecoration(entry.element);
    entry.activatedOnce = true;
    dispatchEffectEnter(entry);
    return true;
  };

  const armEffect = (entry: EffectEntry) => {
    if (destroyed || isReduced()) return;
    entry.element.setAttribute('data-enc-effect-state', 'armed');
    syncDecoration(entry.element);
  };

  const syncMotionVisibility = () => {
    const enabled = !destroyed && !isReduced() && !doc.hidden;
    for (const overlay of overlayEntries) {
      const stage = overlay.closest<HTMLElement>('.enc-page, .enc-spread');
      overlay.toggleAttribute('data-enc-effect-paused',
        !enabled || !visibleOverlays.has(overlay) || isStageHidden(stage));
    }
    for (const item of parallaxEntries) {
      const stage = item.element.closest<HTMLElement>('.enc-page, .enc-spread');
      item.element.toggleAttribute('data-enc-parallax-active',
        enabled && visibleParallax.has(item) && !isStageHidden(stage));
    }
  };

  const clearParallaxWrites = () => {
    for (const item of parallaxEntries) {
      item.element.removeAttribute('data-enc-parallax-active');
      item.element.style.removeProperty('--_enc-parallax-x');
      item.element.style.removeProperty('--_enc-parallax-y');
      syncDecoration(item.element);
      if (!item.hadStyle && item.element.getAttribute('style') === '') {
        item.element.removeAttribute('style');
      }
    }
  };

  const updateParallax = () => {
    frame = 0;
    if (destroyed || isReduced() || doc.hidden) return;
    const vh = win.innerHeight || 1;
    for (const item of visibleParallax) {
      if (isStageHidden(item.element.closest<HTMLElement>('.enc-page, .enc-spread'))) continue;
      const rect = item.host.getBoundingClientRect();
      const computed = win.getComputedStyle(item.element);
      const parsedRange = Number.parseFloat(computed.getPropertyValue('--enc-parallax-range'));
      const range = Number.isFinite(parsedRange) && parsedRange > 0 ? parsedRange : 64;
      const shift = computeParallaxShift(rect.top + rect.height / 2, vh, item.factor, range);
      if (item.axis === 'x') {
        item.element.style.setProperty('--_enc-parallax-x', `${shift}px`);
        item.element.style.removeProperty('--_enc-parallax-y');
      } else {
        item.element.style.setProperty('--_enc-parallax-y', `${shift}px`);
        item.element.style.removeProperty('--_enc-parallax-x');
      }
      syncDecoration(item.element);
    }
  };

  const scheduleParallax = () => {
    if (!destroyed && !frame && !isReduced() && visibleParallax.size > 0 && !doc.hidden) {
      frame = win.requestAnimationFrame(updateParallax);
    }
  };

  const teardownObservers = () => {
    if (frame) {
      win.cancelAnimationFrame(frame);
      frame = 0;
    }
    effectObserver?.disconnect();
    visibilityObserver?.disconnect();
    parallaxObserver?.disconnect();
    effectObserver = null;
    visibilityObserver = null;
    parallaxObserver = null;
    visibleParallax.clear();
    visibleOverlays.clear();
  };

  const clearElementState = (preserve = false) => {
    for (const entry of effectEntries) {
      if (preserve && entry.element.dataset.encEffectState === 'active') continue;
      entry.element.removeAttribute('data-enc-effect-state');
      syncDecoration(entry.element);
    }
    for (const child of staggeredChildren) {
      if (child.addedEffect && child.element.dataset.encEffect === child.addedEffect) {
        child.element.removeAttribute('data-enc-effect');
      }
      child.restoreDelay?.();
    }
    staggeredChildren = [];
    for (const overlay of overlayEntries) overlay.removeAttribute('data-enc-effect-paused');
    clearParallaxWrites();
  };

  const scanAndBind = (preserve = false) => {
    const activated = new Map(effectEntries.filter(entry => preserve && entry.element.dataset.encEffectState === 'active')
      .map(entry => [entry.element, entry]));
    teardownObservers();
    clearElementState(preserve);
    if (destroyed) return;

    const scoped = <T extends HTMLElement>(selector: string) =>
      [...book.querySelectorAll<T>(selector)].filter((el) => !el.hasAttribute('data-enc-generated') && el.closest('.enc-reader') === root);

    const warnings: CompositionWarningDetail[] = [];
    const childContainerDefaults = new Map<HTMLElement, {
      container: HTMLElement;
      trigger?: string | undefined;
      target?: string | undefined;
      replay: boolean;
    }>();

    for (const container of scoped<HTMLElement>('[data-enc-effect-children]')) {
      const raw = container.dataset.encEffectChildren;
      const preset = parseEffectPreset(raw);
      if (!preset) {
        warnings.push({
          element: container,
          reason: 'invalid-effect',
          owners: [],
          message: `Unknown data-enc-effect-children preset "${raw ?? ''}"; retaining static children.`,
        });
        continue;
      }
      const computed = win.getComputedStyle(container);
      const stagger = parseDurationSeconds(computed.getPropertyValue('--enc-effect-stagger'));
      const baseDelay = parseDurationSeconds(computed.getPropertyValue('--enc-effect-delay'));
      const defaults = {
        container,
        trigger: container.dataset.encTrigger,
        target: container.dataset.encEffectTarget,
        replay: container.hasAttribute('data-enc-effect-replay'),
      };
      let order = 0;
      for (const node of [...container.children]) {
        if (!(node instanceof win.HTMLElement)) continue;
        if (node.dataset.encEffect?.trim().toLowerCase() === 'none') continue;
        if (node.hasAttribute('data-enc-generated')) continue;
        const addedEffect = node.hasAttribute('data-enc-effect') ? null : preset;
        const child: StaggeredChild = { element: node, container, addedEffect };
        staggeredChildren.push(child);
        if (addedEffect) node.dataset.encEffect = addedEffect;
        const delay = baseDelay + order * stagger;
        if (delay > 0 && !node.style.getPropertyValue('--enc-effect-delay').trim()) {
          child.restoreDelay = writeInline(node, style => {
            style.setProperty('--enc-effect-delay', `${Number(delay.toFixed(4))}s`);
          });
        }
        childContainerDefaults.set(node, defaults);
        order += 1;
      }
    }

    effectEntries = [];
    for (const element of scoped<HTMLElement>('[data-enc-effect]')) {
      const raw = element.dataset.encEffect;
      if (raw?.trim().toLowerCase() === 'none') continue;
      const preset = parseEffectPreset(raw);
      if (!preset) {
        warnings.push({
          element,
          reason: 'invalid-effect',
          owners: [],
          message: `Unknown data-enc-effect preset "${raw ?? ''}"; retaining static element.`,
        });
        continue;
      }
      const inherited = childContainerDefaults.get(element);
      const trigger = parseEffectTrigger(element.dataset.encTrigger ?? inherited?.trigger);
      const replay = element.hasAttribute('data-enc-effect-replay') || Boolean(inherited?.replay);
      const stage = element.closest<HTMLElement>('.enc-page, .enc-spread');
      // Standalone prose has no comic stage. Keep its text in the static state.
      if (trigger === 'stage' && !stage) continue;
      const targetAttr = element.dataset.encEffectTarget ?? inherited?.target;
      const observeTarget = (trigger === 'stage' || targetAttr === 'stage') && stage
        ? stage
        : inherited?.container ?? element;
      const previous = activated.get(element);
      activated.delete(element);
      effectEntries.push({
        element,
        effect: preset,
        trigger,
        replay,
        observeTarget,
        stage,
        activatedOnce: previous?.replay === replay && previous.effect === preset && previous.trigger === trigger
          && previous.observeTarget === observeTarget,
      });
    }
    for (const { element } of activated.values()) {
      element.removeAttribute('data-enc-effect-state');
      syncDecoration(element);
    }
    warningReporter.report(warnings);

    parallaxEntries = [];
    for (const element of scoped<HTMLElement>('[data-enc-parallax]')) {
      const factor = parseParallaxFactor(element.dataset.encParallax);
      if (factor === 0) continue;
      const host = element.closest<HTMLElement>('.enc-panel, .enc-page, .enc-spread') ?? element;
      const axis = element.dataset.encParallaxAxis?.trim().toLowerCase() === 'x' ? 'x' : 'y';
      parallaxEntries.push({
        element,
        host,
        factor,
        axis,
        hadStyle: element.hasAttribute('style'),
      });
    }

    overlayEntries = scoped<HTMLElement>('.enc-effect');

    media.refresh();

    syncRootMotionAttr();
    if (isReduced()) return;

    // 1. Observe declarative reveals/impacts
    if (effectEntries.length > 0 && typeof win.IntersectionObserver === 'function') {
      const byTarget = new Map<Element, EffectEntry[]>();
      effectObserver = new win.IntersectionObserver((records) => {
        for (const record of records) {
          const linked = byTarget.get(record.target);
          if (!linked) continue;
          for (const entry of linked) {
            if (record.isIntersecting && !isStageHidden(entry.stage)) {
              if (entry.element.dataset.encEffectState === 'active') continue;
              activateEffect(entry);
              if (!entry.replay && linked.every((item) => !item.replay && item.activatedOnce)) {
                effectObserver?.unobserve(record.target);
              }
            } else if (entry.replay && entry.activatedOnce) {
              armEffect(entry);
            }
          }
        }
      }, { threshold: 0.2, rootMargin: '0px 0px -6% 0px' });

      for (const entry of effectEntries) {
        if (entry.activatedOnce) {
          entry.element.dataset.encEffectState = 'active';
          syncDecoration(entry.element);
          if (!entry.replay) continue;
        } else armEffect(entry);
        if (entry.trigger !== 'manual') {
          const list = byTarget.get(entry.observeTarget) ?? [];
          list.push(entry);
          byTarget.set(entry.observeTarget, list);
          effectObserver.observe(entry.observeTarget);
        }
      }
    }

    // 2. Pause offscreen atmospheric overlays
    if (overlayEntries.length > 0 && typeof win.IntersectionObserver === 'function') {
      visibilityObserver = new win.IntersectionObserver((records) => {
        for (const record of records) {
          const overlay = record.target as HTMLElement;
          if (record.isIntersecting) visibleOverlays.add(overlay);
          else visibleOverlays.delete(overlay);
        }
        syncMotionVisibility();
      }, { threshold: 0.05 });

      for (const overlay of overlayEntries) {
        overlay.setAttribute('data-enc-effect-paused', '');
        visibilityObserver.observe(overlay);
      }
    }

    // 3. Observe visible parallax hosts
    if (parallaxEntries.length > 0 && typeof win.IntersectionObserver === 'function') {
      const byHost = new Map<Element, ParallaxEntry[]>();
      parallaxObserver = new win.IntersectionObserver((records) => {
        for (const record of records) {
          const linked = byHost.get(record.target);
          if (!linked) continue;
          for (const item of linked) {
            if (record.isIntersecting) visibleParallax.add(item);
            else visibleParallax.delete(item);
          }
        }
        syncMotionVisibility();
        scheduleParallax();
      }, { rootMargin: '20% 0px' });

      for (const item of parallaxEntries) {
        const list = byHost.get(item.host) ?? [];
        list.push(item);
        byHost.set(item.host, list);
        parallaxObserver.observe(item.host);
      }
    }
  };

  const onVisibilityChange = () => {
    if (destroyed) return;
    syncMotionVisibility();
    scheduleParallax();
  };

  const onMotionMediaChange = () => {
    if (!destroyed) scanAndBind();
  };

  win.addEventListener('scroll', scheduleParallax, { passive: true });
  root.addEventListener('scroll', scheduleParallax, { passive: true });
  win.addEventListener('resize', scheduleParallax, { passive: true });
  doc.addEventListener('visibilitychange', onVisibilityChange);
  reducedQuery?.addEventListener('change', onMotionMediaChange);

  scanAndBind();

  return {
    get motion(): MotionPreference {
      return isReduced() ? 'reduced' : 'auto';
    },
    setMotion(preference: MotionPreference) {
      if (destroyed) return;
      const parsed = parseMotionPreference(preference);
      if (parsed === null || userPreference === parsed) return;
      userPreference = parsed;
      scanAndBind();
    },
    notifyStageChange() {
      if (destroyed || isReduced()) return;
      syncMotionVisibility();
      media.notifyStageChange();
      scheduleParallax();
    },
    triggerEffect(element: Element): boolean {
      if (destroyed || isReduced()) return false;
      const entry = effectEntries.find((item) => item.element === element);
      if (entry) return activateEffect(entry);
      const childSet = new Set(staggeredChildren.filter((item) => item.container === element).map((item) => item.element));
      if (childSet.size === 0) return false;
      let triggered = false;
      for (const item of effectEntries) {
        if (childSet.has(item.element) && activateEffect(item)) triggered = true;
      }
      return triggered;
    },
    refresh() {
      if (!destroyed) scanAndBind(true);
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      win.removeEventListener('scroll', scheduleParallax);
      root.removeEventListener('scroll', scheduleParallax);
      win.removeEventListener('resize', scheduleParallax);
      doc.removeEventListener('visibilitychange', onVisibilityChange);
      reducedQuery?.removeEventListener('change', onMotionMediaChange);
      teardownObservers();
      clearElementState();
      media.destroy();
      warningReporter.clear();
      if (hadMotionAttr && initialMotionAttr !== null) root.setAttribute('data-enc-motion', initialMotionAttr);
      else root.removeAttribute('data-enc-motion');
    },
  };
}
