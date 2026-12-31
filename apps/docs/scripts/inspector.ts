import { createReader, type CompositionWarningDetail, type Reader } from 'enceinte';
import '../styles/inspector.scss';

const form = document.querySelector<HTMLFormElement>('#inspector-controls')!;
const preview = document.querySelector<HTMLElement>('#inspector-preview')!;
const root = preview.querySelector<HTMLElement>('.enc-reader')!;
const report = document.querySelector<HTMLOutputElement>('#inspector-report')!;
const balloon = root.querySelector<HTMLElement>('.enc-balloon')!;
const dialogue = balloon.textContent!;
const panel = root.querySelector<HTMLElement>('.enc-panel')!;
const listeners = new AbortController();
const { signal } = listeners;

const scenarios = {
  clean: {
    line: dialogue,
    height: '',
    tail: '72,68',
  },
  overflow: {
    line: 'Long line '.repeat(12).trim(),
    height: '120px',
    tail: '72,68',
  },
  'bad-tail': {
    line: dialogue,
    height: '',
    tail: 'no-panel:10,30',
  },
} as const;

type ScenarioKey = keyof typeof scenarios;

let reader: Reader | undefined;
let measurement: AbortController | undefined;
const warnings = new Set<string>();
root.addEventListener('enc:composition-warning', event => {
  warnings.add((event as CustomEvent<CompositionWarningDetail>).detail.message);
}, { signal });

async function inspect(activeReader: Reader, activeSignal: AbortSignal) {
  // Report bounds only after the initial face swap and lettering redraw.
  await root.ownerDocument.fonts.ready;
  if (activeSignal.aborted) return;
  const page = root.querySelector<HTMLElement>('.enc-page')!;
  const panels = [...page.querySelectorAll<HTMLElement>('.enc-panel')];
  let evidence = '';
  const issues = new Set<string>(warnings);
  const text = balloon.getBoundingClientRect();
  const box = panel.getBoundingClientRect();
  if (text.right > box.right || text.bottom > box.bottom || text.left < box.left || text.top < box.top) {
    issues.add('Balloon extends past the panel.');
  }
  if (page.querySelector('img:not([alt])')) issues.add('Image missing alt text.');
  try {
    const { findBalloonOverlaps, measureLettering } = await import('enceinte/lettering');
    if (activeSignal.aborted) return;
    const fit = await measureLettering(balloon, { signal: activeSignal });
    if (activeSignal.aborted) return;
    const { shape, width, height } = fit.bounds;
    const engine = fit.backend === 'pretext' ? 'Pretext height within tolerance' : 'Browser measurement';
    evidence = `${shape} ${Math.round(width)} × ${Math.round(height)} px · ${engine}`;
    if (fit.status === 'overflow') issues.add('Dialogue exceeds the balloon.');
    if (findBalloonOverlaps(page).length > 0) issues.add('Unconnected balloons overlap.');
  } catch {
    if (activeSignal.aborted) return;
    issues.add('Lettering measurement unavailable.');
  }
  const order = panels.map((item, i) => {
    const lettering = item.querySelector('.enc-balloon, .enc-caption');
    const role = lettering?.classList.contains('enc-balloon') ? 'Dialogue' : 'Caption';
    return `${i + 1}. ${role}`;
  });
  report.value = [
    `${page.offsetWidth} × ${page.offsetHeight} px at ${Math.round(activeReader.scale * 100)}%`,
    order.join(' → '),
    evidence,
    issues.size > 0 ? [...issues].join(' · ') : 'No issues found.',
  ].filter(Boolean).join(' · ');
}

function scheduleInspect() {
  if (!reader) return;
  measurement?.abort();
  measurement = new AbortController();
  void inspect(reader, measurement.signal);
}

function syncOverlays() {
  const fields = new FormData(form);
  preview.classList.toggle('inspector-bounds', fields.has('bounds'));
  preview.classList.toggle('inspector-lettering', fields.has('lettering'));
}

function loadScenario() {
  measurement?.abort();
  reader?.destroy();
  warnings.clear();
  const fields = new FormData(form);
  const key = String(fields.get('scenario') ?? 'clean') as ScenarioKey;
  const state = scenarios[key] ?? scenarios.clean;
  balloon.textContent = state.line;
  if (state.height) balloon.style.setProperty('--enc-balloon-height', state.height);
  else balloon.style.removeProperty('--enc-balloon-height');
  balloon.dataset.encTail = state.tail;
  syncOverlays();
  reader = createReader(root);
  scheduleInspect();
}

form.querySelector('fieldset')!.disabled = false;
form.addEventListener('submit', event => event.preventDefault(), { signal });
form.querySelector<HTMLSelectElement>('[name="scenario"]')!.addEventListener('change', loadScenario, { signal });
form.querySelector<HTMLInputElement>('[name="bounds"]')!.addEventListener('change', syncOverlays, { signal });
form.querySelector<HTMLInputElement>('[name="lettering"]')!.addEventListener('change', syncOverlays, { signal });
loadScenario();

const observer = new ResizeObserver(scheduleInspect);
observer.observe(preview);
observer.observe(balloon);

if (import.meta.hot) import.meta.hot.dispose(() => {
  listeners.abort();
  measurement?.abort();
  observer.disconnect();
  reader?.destroy();
});
