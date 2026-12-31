import { labTerms } from './reference.ts';
import { defineConfig } from 'vite';
import { fontNotices, letteringNotices } from 'enceinte/vite';
import { publicationDownloads, trailingSlashRedirect } from '../../scripts/publication-links.ts';

export default defineConfig({
  define: { __LAB_TERMS__: JSON.stringify(labTerms()) },
  plugins: [
    trailingSlashRedirect(), publicationDownloads('assets/layout/crop-chart.svg'),
    fontNotices(), letteringNotices(),
  ],
  base: './',
  optimizeDeps: { exclude: ['enceinte'] },
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true },
  build: {
    rolldownOptions: {
      input: [
        'index.html', 'guides/getting-started/index.html', 'gallery/index.html',
        'labs/layout/index.html', 'labs/lettering/index.html', 'labs/editorial/index.html',
        'labs/motion/index.html', 'labs/theme/index.html', 'labs/reader/index.html',
      ],
    },
  },
});
