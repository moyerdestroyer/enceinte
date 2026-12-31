import 'enceinte/style.css';
import { createReader } from 'enceinte';
import type { CompositionWarningDetail } from 'enceinte';

// Isolated public-package consumer; never imports the docs or private sources.
export { createReader };
export const warnings: CompositionWarningDetail[] = [];
const root = document.querySelector<HTMLElement>('#compound');
root?.addEventListener('enc:composition-warning', (event) => {
  warnings.push((event as CustomEvent<CompositionWarningDetail>).detail);
});
export const reader = createReader(root);
