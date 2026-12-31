import { createReader, type Reader, type ReaderOptions } from 'enceinte';

declare global {
  interface Window {
    embedded: Reader;
    mountBook: (options?: ReaderOptions) => Reader;
  }
}

window.mountBook = options => {
  window.embedded = createReader(document.querySelector('.enc-reader'), options);
  return window.embedded;
};
export { createReader };
