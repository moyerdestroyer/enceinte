import 'enceinte/style.css';
import { createReader } from 'enceinte';

// Isolated public-package consumer; never imports the docs or private sources.
export { createReader };
export const reader = createReader(document.querySelector('#lettering'));
