import { existsSync, readFileSync, statSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import type { Connect, Plugin } from 'vite';

export function trailingSlashRedirect(): Plugin {
  const middleware = (rootDir: string, base: string): Connect.NextHandleFunction => (req, res, next) => {
    const rawUrl = req.url ?? '';
    const qIndex = rawUrl.indexOf('?');
    const pathname = qIndex >= 0 ? rawUrl.slice(0, qIndex) : rawUrl;
    const query = qIndex >= 0 ? rawUrl.slice(qIndex) : '';
    if (pathname.startsWith(base) && pathname.length > base.length && !pathname.endsWith('/') && !pathname.split('/').at(-1)?.includes('.')) {
      const candidate = resolve(rootDir, pathname.slice(base.length));
      if (candidate.startsWith(rootDir + sep) && existsSync(candidate) && statSync(candidate).isDirectory()
        && existsSync(join(candidate, 'index.html'))) {
        res.statusCode = 302;
        res.setHeader('Location', `${pathname}/${query}`);
        res.end();
        return;
      }
    }
    next();
  };

  return {
    name: 'enceinte-trailing-slash-redirect',
    configureServer(server) {
      server.middlewares.use(middleware(server.config.root, server.config.base));
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware(resolve(server.config.root, server.config.build.outDir), server.config.base));
    },
  };
}

// Vite fingerprints image imports but leaves native download links alone.
// Keep the documented paths usable offline and before script initialization.
export function publicationDownloads(...paths: string[]): Plugin {
  let root: string;
  return {
    name: 'publication-downloads',
    apply: 'build',
    configResolved(config) { root = config.root; },
    generateBundle() {
      for (const fileName of paths) {
        this.emitFile({ type: 'asset', fileName, source: readFileSync(join(root, fileName)) });
      }
    },
  };
}
