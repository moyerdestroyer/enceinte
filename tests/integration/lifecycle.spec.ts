import { expect, test } from '@playwright/test';

test('initializes twice, restores exact markup, and supports reinitialization', async ({ page }) => {
  await page.goto('http://127.0.0.1:4175/');
  const result = await page.evaluate(async () => {
    const entry = '/reader.ts';
    const { createReader } = await import(entry);
    const root = document.querySelector<HTMLElement>('#first')!;
    const original = root.outerHTML;
    let ready = 0;
    root.addEventListener('enc:reader-ready', () => ready++);
    const first = createReader(root);
    const same = first === createReader(root);
    const slots = root.querySelectorAll('.enc-stage-slot').length;
    first.destroy();
    first.destroy();
    first.refresh();
    const restored = original === root.outerHTML;
    const replacement = createReader(root);
    const reinitialized = first !== replacement;
    replacement.destroy();
    return { same, slots, restored, reinitialized, ready };
  });
  expect(result).toEqual({ same: true, slots: 1, restored: true, reinitialized: true, ready: 2 });
});

test('flow height changes update footprint and two readers remain independent', async ({ page }) => {
  await page.goto('http://127.0.0.1:4175/');
  await page.evaluate(async () => {
    const entry = '/reader.ts';
    const { createReader } = await import(entry);
    const first = createReader(document.querySelector('#first'));
    createReader(document.querySelector('#second'));
    document.querySelector<HTMLElement>('#flow-page .enc-band')!.style.setProperty('--enc-band-height', '400px');
    first.refresh();
  });
  const flow = page.locator('#first .enc-stage-slot');
  await expect.poll(() => flow.evaluate((element) => element.getBoundingClientRect().height)).toBeCloseTo(480, 0);
  const spread = page.locator('#spread');
  await expect.poll(() => spread.evaluate((element) => element.getBoundingClientRect().width)).toBeCloseTo(600, 0);
  await expect(page.locator('#ordinary')).toHaveCSS('width', '1000px');
  expect(await page.locator('#ordinary').evaluate((element) => element.getBoundingClientRect().width)).toBeCloseTo(600, 0);
  await page.evaluate(async () => {
    const entry = '/reader.ts';
    const { createReader } = await import(entry);
    createReader(document.querySelector('#first')).destroy();
  });
  await expect(page.locator('#first .enc-stage-slot')).toHaveCount(0);
  await expect(page.locator('#second .enc-stage-slot')).toHaveCount(2);
});

test('rejects invalid markup before mutating it', async ({ page }) => {
  await page.goto('http://127.0.0.1:4175/');
  const errors = await page.evaluate(async () => {
    const entry = '/reader.ts';
    const { createReader } = await import(entry);
    const root = document.querySelector<HTMLElement>('#first')!;
    root.querySelector<HTMLElement>('.enc-book')!.style.setProperty('--enc-design-width', '0px');
    const before = root.outerHTML;
    const messages: string[] = [];
    for (const input of [null, document.body, root]) {
      try { createReader(input); } catch (error) { messages.push((error as Error).message); }
    }
    return { messages, unchanged: before === root.outerHTML };
  });
  expect(errors.unchanged).toBe(true);
  expect(errors.messages).toHaveLength(3);
  expect(errors.messages[2]).toContain('--enc-design-width');
});

test('leading authored spacing remains inside the flow surface', async ({ page }) => {
  await page.goto('http://127.0.0.1:4175/');
  await page.evaluate(async () => {
    const root = document.querySelector<HTMLElement>('#first')!;
    root.querySelector<HTMLElement>('.enc-panel')!.style.setProperty('--enc-panel-gap-before', '100px');
    const entry = '/reader.ts';
    const { createReader } = await import(entry);
    createReader(root);
  });
  await expect.poll(() => page.locator('#first .enc-stage-slot').evaluate((element) => element.getBoundingClientRect().height)).toBeCloseTo(420, 0);
});

test("repeated init, mode/zoom/refresh and destroy retain no observers, listeners, RAFs or generated nodes", async ({ page }) => {
  await page.goto("http://127.0.0.1:4175/");
  const rows = await page.evaluate(async () => {
    const origAdd = EventTarget.prototype.addEventListener;
    const origRemove = EventTarget.prototype.removeEventListener;
    const origRaf = window.requestAnimationFrame.bind(window);
    const origCancelRaf = window.cancelAnimationFrame.bind(window);

    interface ListenerRec { target: EventTarget; type: string; cb: unknown; capture: boolean; wrapper: EventListener; active: boolean }
    const activeRecords = new Set<ListenerRec>();
    let trackCycle = false;
    const cycleRecords = new Set<ListenerRec>();

    EventTarget.prototype.addEventListener = function (type, cb, options) {
      if (!cb) return origAdd.call(this, type, cb, options);
      const capture = typeof options === "boolean" ? options : Boolean(options && typeof options === "object" && options.capture);
      const signal = options && typeof options === "object" ? options.signal : undefined;
      const once = Boolean(options && typeof options === "object" && options.once);
      const passive = Boolean(options && typeof options === "object" && options.passive);
      const opts: AddEventListenerOptions = { capture, once, passive };
      const rec: ListenerRec = {
        target: this, type, cb, capture, active: true,
        wrapper: (event: Event) => {
          if (rec.active && once) cleanup();
          if (typeof cb === "function") (cb as EventListener).call(event.currentTarget, event);
          else (cb as EventListenerObject).handleEvent(event);
        },
      };
      const cleanup = () => {
        if (!rec.active) return;
        rec.active = false;
        activeRecords.delete(rec);
        cycleRecords.delete(rec);
        origRemove.call(this, type, rec.wrapper, capture);
      };
      for (const existing of activeRecords) {
        if (existing.target === this && existing.type === type && existing.cb === cb && existing.capture === capture) {
          return origAdd.call(this, type, existing.wrapper, opts);
        }
      }
      activeRecords.add(rec);
      if (trackCycle) cycleRecords.add(rec);
      if (signal) origAdd.call(signal, "abort", cleanup, { once: true });
      return origAdd.call(this, type, rec.wrapper, opts);
    };
    EventTarget.prototype.removeEventListener = function (type, cb, options) {
      const capture = typeof options === "boolean" ? options : Boolean(options && typeof options === "object" && options.capture);
      for (const rec of activeRecords) {
        if (rec.target === this && rec.type === type && rec.cb === cb && rec.capture === capture) {
          rec.active = false;
          activeRecords.delete(rec);
          cycleRecords.delete(rec);
        }
      }
      return origRemove.call(this, type, cb, options);
    };

    const NativeRO = window.ResizeObserver;
    const NativeIO = window.IntersectionObserver;
    const roEntries: Array<{ targets: Set<Element>; disconnected: boolean }> = [];
    const ioEntries: Array<{ targets: Set<Element> }> = [];
    window.ResizeObserver = class extends NativeRO {
      private __rec: { targets: Set<Element>; disconnected: boolean };
      constructor(cb: ResizeObserverCallback) {
        super(cb);
        const entry = { targets: new Set<Element>(), disconnected: false };
        this.__rec = entry;
        roEntries.push(entry);
      }
      observe(el: Element, options?: ResizeObserverOptions) { this.__rec.targets.add(el); return super.observe(el, options); }
      unobserve(el: Element) { this.__rec.targets.delete(el); return super.unobserve(el); }
      disconnect() { this.__rec.targets.clear(); this.__rec.disconnected = true; return super.disconnect(); }
    };
    window.IntersectionObserver = class extends NativeIO {
      private __rec: { targets: Set<Element> };
      constructor(cb: IntersectionObserverCallback, options?: IntersectionObserverInit) {
        super(cb, options);
        const entry = { targets: new Set<Element>() };
        this.__rec = entry;
        ioEntries.push(entry);
      }
      observe(el: Element) { this.__rec.targets.add(el); return super.observe(el); }
      unobserve(el: Element) { this.__rec.targets.delete(el); return super.unobserve(el); }
      disconnect() { this.__rec.targets.clear(); return super.disconnect(); }
    };

    const pendingRaf = new Set<number>();
    window.requestAnimationFrame = (cb: FrameRequestCallback) => {
      let id = 0;
      id = origRaf((time) => { pendingRaf.delete(id); cb(time); });
      pendingRaf.add(id);
      return id;
    };
    window.cancelAnimationFrame = (id: number) => { pendingRaf.delete(id); origCancelRaf(id); };

    const entry = "/reader.ts";
    const { createReader } = await import(entry);
    const host = document.createElement("div");
    host.innerHTML = `<div class="enc-reader" style="width: 900px; height: 600px; overflow: auto"><article class="enc-book" lang="en">` +
      Array.from({ length: 6 }, (_, s) =>
        `<section class="enc-page" id="lp-${s}" style="--enc-page-height: 600px"><div class="enc-panel" style="--enc-panel-height: 280px" data-enc-effect="fade">` +
        `<div class="enc-balloon" data-enc-tail="bottom-right">Tail balloon ${s} for resource leak checks.</div>` +
        `<div class="enc-balloon enc-balloon--thought">Thought balloon ${s}.</div>` +
        `</div></section>`).join("") + `</article></div>`;
    const readerRoot = host.firstElementChild as HTMLElement;
    document.body.append(readerRoot);
    const book = readerRoot.querySelector("article")!;
    const initialInlineStyles = [...book.querySelectorAll("*")].map((el) => (el as HTMLElement).getAttribute("style"));
    const frame = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

    const results = [];
    for (let cycle = 0; cycle < 20; cycle++) {
      roEntries.length = 0;
      ioEntries.length = 0;
      cycleRecords.clear();
      trackCycle = true;
      const reader = createReader(readerRoot, { mode: cycle % 2 ? "page" : "continuous" });
      reader.setZoom(0.8);
      reader.setMode("panel");
      reader.refresh();
      await frame();
      trackCycle = false;
      reader.destroy();
      reader.destroy();
      await frame();

      const remaining = [...cycleRecords].filter((rec) => rec.active).length;
      results.push({
        cycle,
        leftoverListeners: remaining,
        roNotDisconnected: roEntries.filter((o) => !o.disconnected).length,
        roTargetsLeft: roEntries.reduce((sum, o) => sum + o.targets.size, 0),
        ioTargetsLeft: ioEntries.reduce((sum, o) => sum + o.targets.size, 0),
        rafPending: pendingRaf.size,
        generatedLeft: readerRoot.querySelectorAll(".enc-stage-slot, .enc-panel-frame, .enc-panel-halo, .enc-balloon-shape, .enc-balloon-rail, [data-enc-generated]").length,
        svgLeft: readerRoot.querySelectorAll("svg").length,
        inlineStylesPreserved: [...book.querySelectorAll("*")].every((el, i) => (el as HTMLElement).getAttribute("style") === initialInlineStyles[i]),
      });
    }
    readerRoot.remove();
    window.ResizeObserver = NativeRO;
    window.IntersectionObserver = NativeIO;
    EventTarget.prototype.addEventListener = origAdd;
    EventTarget.prototype.removeEventListener = origRemove;
    window.requestAnimationFrame = origRaf;
    window.cancelAnimationFrame = origCancelRaf;
    return results;
  });

  expect(rows).toHaveLength(20);
  for (const row of rows) {
    expect(row, JSON.stringify(row)).toEqual({
      cycle: row.cycle,
      leftoverListeners: 0,
      roNotDisconnected: 0,
      roTargetsLeft: 0,
      ioTargetsLeft: 0,
      rafPending: 0,
      generatedLeft: 0,
      svgLeft: 0,
      inlineStylesPreserved: true,
    });
  }
});
