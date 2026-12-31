import { boxShadowToDropShadow } from './shadow.js';
import { writeInline } from './inline.js';
import { computeArtCropBox, parseArtCrop } from '../geometry/art-crop.js';
import { resolveCssLength } from '../geometry/cut-syntax.js';
import { clipPathToSvgPath, parseClipPolygonVertices } from '../geometry/panel-shapes.js';
import { panelPointToStage, parseRef } from '../geometry/panel-map.js';
import { layoutOffset, panelMetrics, rotationOf } from '../geometry/layout.js';
import { computeZoomGeometry, parseZoomTarget } from '../geometry/zoom.js';
import type { ZoomBox } from '../geometry/zoom.js';
import type { Composition } from './model.js';

const ZOOM_TOKENS = ['--enc-zoom-stroke', '--enc-zoom-width', '--enc-zoom-fill', '--enc-zoom-dash'] as const;

/**
 * Composition enhancement: positions data-enc-ref anchor markers and data-enc-coords="owner"
 * overlays in stage space, draws matched frames (and unclipped inset halos) for shaped panels,
 * and renders silhouette zoom callouts. Call refresh() after layout; destroy() restores DOM.
 */
export function enhanceComposition(root: HTMLElement, model: Composition) {
  const win = root.ownerDocument.defaultView!;
  const ns = 'http://www.w3.org/2000/svg';
  const anchors = model.entries.filter(({ element }) => element.matches('.enc-anchor[data-enc-ref]'));
  const restorePositions: (() => void)[] = [];
  const ownerCoordEntries = model.entries
    .filter(({ element, panel, owners }) => !panel && owners.length > 0 && element.dataset.encCoords?.trim() === 'owner');
  const panels = model.entries.filter(({ element }) => element.matches('.enc-panel')).map(({ element }) => element);
  const zoomPanels = model.entries.filter(({ element }) => element.matches('.enc-panel[data-enc-callout]'));
  const frames = new Map<HTMLElement, { svg: SVGSVGElement; path: SVGPathElement; outlinedBefore: boolean }>();
  const insetHalos = new Map<HTMLElement, { svg: SVGSVGElement; path: SVGPathElement }>();
  const zoomOverlays = new Map<HTMLElement, {
    svg: SVGSVGElement;
    cone: SVGPathElement;
    line1: SVGLineElement;
    line2: SVGLineElement;
    circle: SVGCircleElement;
  }>();
  const artLayers = [...root.querySelectorAll<HTMLElement>('.enc-art--layer')]
    .filter((el) => el.closest('.enc-reader') === root)
    .map((element) => ({ element, hadStyle: element.hasAttribute('style') }));
  const cropListeners = new AbortController();
  const observedCropImages = new WeakSet<HTMLImageElement>();
  let destroyed = false;

  const clearArtCrop = (element: HTMLElement, hadStyle: boolean) => {
    element.style.removeProperty('--_enc-art-crop-x');
    element.style.removeProperty('--_enc-art-crop-y');
    element.style.removeProperty('--_enc-art-crop-w');
    element.style.removeProperty('--_enc-art-crop-h');
    if (!hadStyle && element.getAttribute('style') === '') {
      element.removeAttribute('style');
    }
  };

  const applyArtCrop = (element: HTMLElement, hadStyle: boolean) => {
    if (destroyed) return;
    const raw = win.getComputedStyle(element).getPropertyValue('--enc-art-crop');
    const crop = parseArtCrop(raw);
    if (!crop) {
      clearArtCrop(element, hadStyle);
      return;
    }
    const img = element instanceof win.HTMLImageElement
      ? element
      : element.querySelector<HTMLImageElement>(':scope > img');
    if (!img) {
      clearArtCrop(element, hadStyle);
      return;
    }
    if (!img.complete && !observedCropImages.has(img)) {
      observedCropImages.add(img);
      img.addEventListener('load', () => { applyArtCrop(element, hadStyle); }, {
        once: true,
        signal: cropListeners.signal,
      });
    }
    const naturalW = img.naturalWidth || Number.parseFloat(img.getAttribute('width') ?? '') || 0;
    const naturalH = img.naturalHeight || Number.parseFloat(img.getAttribute('height') ?? '') || 0;
    const frame = element.offsetParent instanceof win.HTMLElement ? element.offsetParent : element.parentElement;
    const frameW = frame ? frame.clientWidth : 0;
    const frameH = frame ? frame.clientHeight : 0;
    const box = computeArtCropBox(crop, frameW, frameH, naturalW, naturalH);
    if (!box) {
      clearArtCrop(element, hadStyle);
      return;
    }
    element.style.setProperty('--_enc-art-crop-x', `${box.x}px`);
    element.style.setProperty('--_enc-art-crop-y', `${box.y}px`);
    element.style.setProperty('--_enc-art-crop-w', `${box.width}px`);
    element.style.setProperty('--_enc-art-crop-h', `${box.height}px`);
  };

  const unmountHalo = (panel: HTMLElement) => {
    const existing = insetHalos.get(panel);
    if (!existing) return;
    existing.svg.remove();
    insetHalos.delete(panel);
  };

  const ensureHalo = (panel: HTMLElement, host: HTMLElement) => {
    let reference = panel;
    while (reference.parentElement && reference.parentElement !== host) reference = reference.parentElement;
    const existing = insetHalos.get(panel);
    if (existing) {
      if (existing.svg.parentElement !== host || existing.svg.nextElementSibling !== reference) {
        host.insertBefore(existing.svg, reference);
      }
      return existing;
    }
    const svg = root.ownerDocument.createElementNS(ns, 'svg');
    const path = root.ownerDocument.createElementNS(ns, 'path');
    svg.classList.add('enc-panel-halo');
    svg.dataset.encGenerated = 'panel-halo';
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    svg.append(path);
    host.insertBefore(svg, reference);
    const created = { svg, path };
    insetHalos.set(panel, created);
    return created;
  };

  const unmountZoom = (panel: HTMLElement) => {
    const existing = zoomOverlays.get(panel);
    if (!existing) return;
    existing.svg.remove();
    zoomOverlays.delete(panel);
  };

  const ensureZoom = (panel: HTMLElement, host: HTMLElement) => {
    const existing = zoomOverlays.get(panel);
    if (existing) {
      if (existing.svg.parentElement !== host) host.append(existing.svg);
      return existing;
    }
    const svg = root.ownerDocument.createElementNS(ns, 'svg');
    const cone = root.ownerDocument.createElementNS(ns, 'path');
    const line1 = root.ownerDocument.createElementNS(ns, 'line');
    const line2 = root.ownerDocument.createElementNS(ns, 'line');
    const circle = root.ownerDocument.createElementNS(ns, 'circle');
    svg.classList.add('enc-zoom-callout');
    svg.dataset.encGenerated = 'zoom-callout';
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    cone.classList.add('enc-zoom-cone');
    line1.classList.add('enc-zoom-line');
    line2.classList.add('enc-zoom-line');
    circle.classList.add('enc-zoom-target');
    svg.append(cone, line1, line2, circle);
    host.append(svg);
    const created = { svg, cone, line1, line2, circle };
    zoomOverlays.set(panel, created);
    return created;
  };

  const unmountFrame = (panel: HTMLElement) => {
    const existing = frames.get(panel);
    if (!existing) return;
    existing.svg.remove();
    if (!existing.outlinedBefore) panel.removeAttribute('data-enc-outlined');
    frames.delete(panel);
  };

  const ensureFrame = (panel: HTMLElement) => {
    const existing = frames.get(panel);
    if (existing) return existing;
    const svg = root.ownerDocument.createElementNS(ns, 'svg');
    const path = root.ownerDocument.createElementNS(ns, 'path');
    svg.classList.add('enc-panel-frame');
    svg.dataset.encGenerated = 'panel-frame';
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    svg.append(path);
    const created = { svg, path, outlinedBefore: panel.hasAttribute('data-enc-outlined') };
    panel.prepend(svg);
    frames.set(panel, created);
    return created;
  };

  // These SVGs escape the panel clip. Mirror only the reveal and parallax
  // channels, without registering another observer or triggering extra events.
  const syncDecoration = (panel: HTMLElement) => {
    const halo = insetHalos.get(panel)?.svg;
    const zoom = zoomOverlays.get(panel)?.svg;
    if (!halo && !zoom) return;
    const computed = win.getComputedStyle(panel);
    for (const svg of [halo, zoom]) {
      if (!svg) continue;
      for (const name of ['data-enc-effect', 'data-enc-effect-state', 'data-enc-parallax']) {
        const value = panel.getAttribute(name);
        if (value === null) svg.removeAttribute(name);
        else svg.setAttribute(name, value);
      }
      for (const token of ['--enc-effect-duration', '--enc-effect-delay', '--enc-effect-distance', '--enc-effect-intensity']) {
        svg.style.setProperty(token, computed.getPropertyValue(token));
      }
      for (const axis of ['x', 'y']) {
        const name = '--_enc-parallax-' + axis;
        svg.style.setProperty(name, panel.style.getPropertyValue(name));
      }
    }
  };

  const refresh = () => {
    if (destroyed) return;
    for (const restore of restorePositions.splice(0)) restore();
    for (const { element: anchor, stage } of anchors) {
      const ref = parseRef(anchor.dataset.encRef!);
      const panel = ref && stage ? model.panelById(stage, ref.id) : null;
      if (!ref || !stage || !panel) continue;
      const metrics = panelMetrics(panel, stage);
      if (!metrics) continue;
      const point = panelPointToStage(metrics, (ref.x / 100) * metrics.width, (ref.y / 100) * metrics.height);
      restorePositions.push(writeInline(anchor, style => {
        style.left = `${point.x}px`;
        style.top = `${point.y}px`;
      }));
    }
    for (const { element, stage, owners } of ownerCoordEntries) {
      const owner = owners[0];
      if (!stage || !owner) continue;
      const metrics = panelMetrics(owner, stage);
      if (!metrics || !(metrics.width > 0) || !(metrics.height > 0)) continue;
      const elStyle = win.getComputedStyle(element);
      const prefix = element.classList.contains('enc-caption')
        ? '--enc-caption'
        : element.classList.contains('enc-sfx') ? '--enc-sfx' : '--enc-balloon';
      const rawX = elStyle.getPropertyValue(`${prefix}-x`).trim() || '0%';
      const rawY = elStyle.getPropertyValue(`${prefix}-y`).trim() || '0%';
      const localX = resolveCssLength(rawX, owner.clientWidth);
      const localY = resolveCssLength(rawY, owner.clientHeight);
      if (localX === null || localY === null) continue;
      const stagePt = panelPointToStage(metrics, localX + owner.clientLeft, localY + owner.clientTop);
      const parent = element.offsetParent;
      const parentOrigin = parent instanceof win.HTMLElement
        ? (parent === stage ? { x: 0, y: 0 } : layoutOffset(parent, stage))
        : null;
      if (!(parent instanceof win.HTMLElement) || !parentOrigin) continue;
      restorePositions.push(writeInline(element, style => {
        style.inset = 'auto';
        style.left = `${stagePt.x - parentOrigin.x - (parent === stage ? 0 : parent.clientLeft)}px`;
        style.top = `${stagePt.y - parentOrigin.y - (parent === stage ? 0 : parent.clientTop)}px`;
      }));
    }
    for (const panel of panels) {
      const style = win.getComputedStyle(panel);
      const clip = style.clipPath;
      if (!clip || clip === 'none') {
        unmountFrame(panel);
        unmountHalo(panel);
        continue;
      }
      // Framework panels use border-box sizing. Computed lengths retain
      // fractional design pixels that offsetWidth/offsetHeight would round.
      const width = Number.parseFloat(style.width);
      const height = Number.parseFloat(style.height);
      if (!width || !height) continue;
      const d = clipPathToSvgPath(clip, width, height);
      if (!d) {
        unmountFrame(panel);
        unmountHalo(panel);
        continue;
      }
      const { svg, path } = ensureFrame(panel);
      svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
      path.setAttribute('d', d);
      panel.setAttribute('data-enc-outlined', '');

      // Shaped .enc-panel--inset: render unclipped SVG halo + drop-shadow behind the panel.
      const host = panel.offsetParent;
      if (panel.classList.contains('enc-panel--inset') && host instanceof win.HTMLElement) {
        const off = layoutOffset(panel, host);
        if (off) {
          const halo = ensureHalo(panel, host);
          const haloW = Math.max(0, Number.parseFloat(style.getPropertyValue('--enc-panel-inset-halo')) || 4);
          const haloColor = style.getPropertyValue('--enc-panel-inset-halo-color').trim();
          const rawShadow = style.getPropertyValue('--enc-panel-inset-shadow').trim() || '0 8px 20px rgb(0 0 0 / 32%)';
          const dropFilter = boxShadowToDropShadow(rawShadow);
          halo.svg.style.left = `${off.x}px`;
          halo.svg.style.top = `${off.y}px`;
          halo.svg.style.width = `${width}px`;
          halo.svg.style.height = `${height}px`;
          halo.svg.style.zIndex = style.zIndex || '2';
          const rot = rotationOf(panel);
          if (rot !== 0 && !Number.isNaN(rot)) {
            halo.svg.style.rotate = `${rot}deg`;
            halo.svg.style.transformOrigin = style.transformOrigin;
          } else {
            halo.svg.style.removeProperty('rotate');
            halo.svg.style.removeProperty('transform-origin');
          }
          if (haloColor) halo.svg.style.setProperty('--_enc-halo-color', haloColor);
          else halo.svg.style.removeProperty('--_enc-halo-color');
          halo.svg.style.setProperty('--_enc-halo-stroke', `${haloW * 2}px`);
          if (dropFilter) halo.svg.style.setProperty('--_enc-halo-filter', dropFilter);
          else halo.svg.style.removeProperty('--_enc-halo-filter');
          halo.svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
          halo.path.setAttribute('d', d);
        } else {
          unmountHalo(panel);
        }
      } else {
        unmountHalo(panel);
      }
    }
    for (const { element: insetPanel, stage } of zoomPanels) {
      const spec = parseZoomTarget(insetPanel.dataset.encCallout);
      if (!spec || !stage) {
        unmountZoom(insetPanel);
        continue;
      }
      const targetPanel = spec.id
        ? model.panelById(stage, spec.id)
        : insetPanel.parentElement?.closest<HTMLElement>('.enc-panel') ?? null;
      if (!targetPanel || targetPanel === insetPanel) {
        unmountZoom(insetPanel);
        continue;
      }
      const targetMetrics = panelMetrics(targetPanel, stage);
      const insetMetrics = panelMetrics(insetPanel, stage);
      if (!targetMetrics || !insetMetrics) {
        unmountZoom(insetPanel);
        continue;
      }

      const insetStyle = win.getComputedStyle(insetPanel);
      const rawClip = insetStyle.clipPath ?? '';
      const isCircular = /^(?:circle|ellipse)\(/.test(rawClip);
      const localPoly = parseClipPolygonVertices(rawClip, insetMetrics.width, insetMetrics.height);
      const insetRot = Number.isNaN(insetMetrics.rotate) ? 0 : insetMetrics.rotate;
      const nested = targetPanel.contains(insetPanel);

      let host: HTMLElement;
      let viewW: number;
      let viewH: number;
      let targetX: number;
      let targetY: number;
      let targetR: number;
      let insetBox: ZoomBox;

      if (nested) {
        host = targetPanel;
        const targetStyle = win.getComputedStyle(targetPanel);
        const borderLeft = Number.parseFloat(targetStyle.borderLeftWidth) || 0;
        const borderRight = Number.parseFloat(targetStyle.borderRightWidth) || 0;
        const borderTop = Number.parseFloat(targetStyle.borderTopWidth) || 0;
        const borderBottom = Number.parseFloat(targetStyle.borderBottomWidth) || 0;
        viewW = Math.max(0, targetMetrics.width - borderLeft - borderRight);
        viewH = Math.max(0, targetMetrics.height - borderTop - borderBottom);
        targetX = (spec.x / 100) * viewW;
        targetY = (spec.y / 100) * viewH;
        targetR = spec.radius ? (spec.radius / 100) * Math.min(viewW, viewH) : 0;
        const bx = insetMetrics.x - targetMetrics.x - borderLeft;
        const by = insetMetrics.y - targetMetrics.y - borderTop;
        insetBox = {
          x: bx,
          y: by,
          width: insetMetrics.width,
          height: insetMetrics.height,
          isCircular,
          rotate: insetRot,
          ...(localPoly ? { vertices: localPoly.map((p) => ({ x: bx + p.x, y: by + p.y })) } : {}),
        };
      } else {
        host = stage;
        const stageStyle = win.getComputedStyle(stage);
        viewW = Number.parseFloat(stageStyle.width) || stage.offsetWidth;
        viewH = Number.parseFloat(stageStyle.height) || stage.offsetHeight;
        const stagePt = panelPointToStage(
          targetMetrics,
          (spec.x / 100) * targetMetrics.width,
          (spec.y / 100) * targetMetrics.height,
        );
        targetX = stagePt.x;
        targetY = stagePt.y;
        targetR = spec.radius ? (spec.radius / 100) * Math.min(targetMetrics.width, targetMetrics.height) : 0;
        insetBox = {
          x: insetMetrics.x,
          y: insetMetrics.y,
          width: insetMetrics.width,
          height: insetMetrics.height,
          isCircular,
          rotate: insetRot,
          ...(localPoly ? { vertices: localPoly.map((p) => ({ x: insetMetrics.x + p.x, y: insetMetrics.y + p.y })) } : {}),
        };
      }

      const geom = computeZoomGeometry({ x: targetX, y: targetY, radius: targetR }, insetBox);
      if (!geom || !viewW || !viewH) {
        unmountZoom(insetPanel);
        continue;
      }

      const { svg, cone, line1, line2, circle } = ensureZoom(insetPanel, host);
      for (const token of ZOOM_TOKENS) {
        const computedValue = insetStyle.getPropertyValue(token).trim();
        if (computedValue) svg.style.setProperty(token, computedValue);
        else svg.style.removeProperty(token);
      }
      svg.setAttribute('viewBox', `0 0 ${viewW} ${viewH}`);
      cone.setAttribute('d', geom.conePath);
      line1.setAttribute('x1', String(geom.start1.x));
      line1.setAttribute('y1', String(geom.start1.y));
      line1.setAttribute('x2', String(geom.end1.x));
      line1.setAttribute('y2', String(geom.end1.y));
      line2.setAttribute('x1', String(geom.start2.x));
      line2.setAttribute('y1', String(geom.start2.y));
      line2.setAttribute('x2', String(geom.end2.x));
      line2.setAttribute('y2', String(geom.end2.y));
      if (geom.targetCircle) {
        circle.setAttribute('cx', String(geom.targetCircle.cx));
        circle.setAttribute('cy', String(geom.targetCircle.cy));
        circle.setAttribute('r', String(geom.targetCircle.r));
        circle.removeAttribute('display');
      } else {
        circle.setAttribute('display', 'none');
      }
    }
    for (const panel of new Set([...insetHalos.keys(), ...zoomOverlays.keys()])) syncDecoration(panel);
    for (const { element, hadStyle } of artLayers) {
      applyArtCrop(element, hadStyle);
    }
  };

  return {
    refresh,
    syncDecoration,
    destroy() {
      if (destroyed) return;
      destroyed = true;
      cropListeners.abort();
      for (const { element, hadStyle } of artLayers) {
        clearArtCrop(element, hadStyle);
      }
      for (const restore of restorePositions.splice(0)) restore();
      for (const panel of [...frames.keys()]) {
        unmountFrame(panel);
      }
      for (const panel of [...insetHalos.keys()]) {
        unmountHalo(panel);
      }
      for (const panel of [...zoomOverlays.keys()]) {
        unmountZoom(panel);
      }
    },
  };
}
