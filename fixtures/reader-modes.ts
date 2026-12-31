import 'enceinte/style.css';
import { createReader } from 'enceinte';
import type { ReaderPageEventDetail, ReaderPositionEventDetail } from 'enceinte';

// Isolated public-package consumer; never imports the docs or private sources.
export { createReader };

export const events: { type: string; pageId: string | null; stageIndex: number; mode?: string | undefined }[] = [];
const ltrRoot = document.querySelector<HTMLElement>('#reader-ltr');
const rtlRoot = document.querySelector<HTMLElement>('#reader-rtl');

for (const type of ['enc:page-enter', 'enc:page-exit', 'enc:position-change'] as const) {
  ltrRoot?.addEventListener(type, (event) => {
    const detail = (event as CustomEvent<ReaderPageEventDetail | ReaderPositionEventDetail>).detail;
    events.push({
      type,
      pageId: detail.position.pageId,
      stageIndex: detail.position.stageIndex,
      mode: 'mode' in detail ? detail.mode : undefined,
    });
  });
}

export const ltrReader = createReader(ltrRoot, { hash: true });
export const rtlReader = createReader(rtlRoot);
