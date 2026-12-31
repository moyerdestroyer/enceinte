import 'enceinte/style.css';
import { createReader } from 'enceinte';
import { findBalloonOverlaps, getLetteringBounds, measureLettering } from 'enceinte/lettering';

export { createReader, findBalloonOverlaps, getLetteringBounds, measureLettering };
const root = document.querySelector<HTMLElement>('#measurement')!;
export const reader = createReader(root);
const balloon = root.querySelector<HTMLElement>('.enc-balloon')!;
const body = balloon.querySelector<HTMLElement>('.enc-balloon-text')!;
body.style.setProperty('--enc-balloon-text-width', `${getLetteringBounds(balloon)!.safe.width}px`);
