import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { collectCodeAttributes } from './api-docs.ts';
import { STANDALONE_EXAMPLES } from './specimen-examples.ts';
import { readerModes } from '../packages/enceinte/src/reader/spreads.ts';

const skipDirs = new Set(['node_modules', 'dist', '.git', 'test-results', 'playwright-report', '.impeccable']);

export function markdownSlug(text: string): string {
  return text.replace(/<[^>]+>/g, '').toLowerCase().trim()
    .replace(/[^\p{L}\p{N} _-]/gu, '').replace(/ +/g, '-');
}

export function stripFencedCode(markdown: string): string {
  return markdown.replace(/^(?:`{3,}|~{3,})[^\n]*\n[\s\S]*?^(?:`{3,}|~{3,})\s*$/gm, '');
}

function headingAndIdAnchors(markdown: string): Set<string> {
  const clean = stripFencedCode(markdown);
  const anchors = new Set<string>();
  for (const match of clean.matchAll(/^#{1,6}\s+(.+)$/gm)) {
    anchors.add(markdownSlug(match[1]!.replace(/\s+#+$/, '')));
  }
  for (const match of clean.matchAll(/\b(?:id|name)="([^"]+)"/g)) anchors.add(match[1]!);
  return anchors;
}

export function collectMarkdownFiles(root: string): string[] {
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!skipDirs.has(entry.name)) walk(full);
      } else if (entry.name.endsWith('.md')) {
        files.push(full);
      }
    }
  };
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    if (entry.isFile() && entry.name.endsWith('.md')) files.push(entry.name);
  }
  for (const dir of ['packages', 'fixtures']) {
    if (existsSync(join(root, dir))) walk(join(root, dir));
  }
  const appsRoot = join(root, 'apps');
  for (const app of existsSync(appsRoot) ? readdirSync(appsRoot, { withFileTypes: true }) : []) {
    if (!app.isDirectory()) continue;
    const appDir = join(appsRoot, app.name);
    for (const entry of readdirSync(appDir, { withFileTypes: true })) {
      if (entry.isFile() && entry.name.endsWith('.md')) files.push(join(appDir, entry.name));
      else if (entry.isDirectory() && ['labs', 'guides', 'gallery'].includes(entry.name)) walk(join(appDir, entry.name));
    }
  }
  return files.map((f) => resolve(root, f)).sort();
}

export function collectMarkdownLinkErrors(root: string, files = collectMarkdownFiles(root)): string[] {
  const errors: string[] = [];
  const anchorCache = new Map<string, Set<string>>();
  for (const file of files) {
    const text = stripFencedCode(readFileSync(file, 'utf8'));
    for (const match of text.matchAll(/\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
      let target = match[1]!;
      if (target.startsWith('<') && target.endsWith('>')) target = target.slice(1, -1);
      if (/^(https?:|mailto:|tel:|data:)/.test(target)) continue;
      const [rawPath, rawHash] = target.split('#');
      if (!rawPath && !rawHash) continue;
      const decodedPath = decodeURIComponent(rawPath ?? '');
      const resolved = resolve(dirname(file), decodedPath || '.');
      const rel = relative(root, file);
      if (decodedPath && !existsSync(resolved)) {
        errors.push(`${rel} -> ${target} (target missing)`);
        continue;
      }
      if (rawHash && resolved.endsWith('.md')) {
        if (!anchorCache.has(resolved)) anchorCache.set(resolved, headingAndIdAnchors(readFileSync(resolved, 'utf8')));
        if (!anchorCache.get(resolved)!.has(decodeURIComponent(rawHash))) {
          errors.push(`${rel} -> ${target} (anchor missing)`);
        }
      } else if (rawHash && /^L\d+(?:-L\d+)?$/.test(rawHash)) {
        const lineNumbers = rawHash.match(/\d+/g)!.map(Number);
        const totalLines = readFileSync(resolved, 'utf8').split('\n').length;
        if (lineNumbers.some((n) => n < 1 || n > totalLines)) {
          errors.push(`${relative(root, file)} -> ${target} (line anchor out of range; file has ${totalLines} lines)`);
        }
      } else if (rawHash && resolved.endsWith('.html') && existsSync(resolved)) {
        const html = readFileSync(resolved, 'utf8');
        const id = decodeURIComponent(rawHash);
        if (!new RegExp(`\\bid="${id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`).test(html)) {
          errors.push(`${rel} -> ${target} (HTML id missing)`);
        }
      }
    }
  }
  return errors;
}

export function collectDocConsistencyErrors(root: string): string[] {
  const errors = collectMarkdownLinkErrors(root);
  const knownAttrs = new Set(collectCodeAttributes(join(root, 'packages/enceinte/src')));
  const shippedReadmes = [
    'packages/enceinte/README.md',
    'packages/enceinte/src/effects/README.md',
    'packages/enceinte/src/media/README.md',
    'packages/enceinte/src/lettering/README.md',
  ];
  for (const rel of shippedReadmes) {
    const text = readFileSync(join(root, rel), 'utf8');
    for (const match of text.matchAll(/`(data-enc-[\w-]+)`/g)) {
      if (!knownAttrs.has(match[1]!)) errors.push(`${rel} backticks unknown attribute ${match[1]}`);
    }
  }

  const rootScripts = new Set<string>(
    Object.keys(JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).scripts ?? {}),
  );
  for (const file of collectMarkdownFiles(root)) {
    const text = readFileSync(file, 'utf8');
    for (const match of text.matchAll(/npm run ([a-z][a-z0-9:-]*)/g)) {
      if (!rootScripts.has(match[1]!)) {
        errors.push(`${relative(root, file)} references missing npm script ${match[1]}`);
      }
    }
  }

  const rootReadme = readFileSync(join(root, 'README.md'), 'utf8');
  if (!rootReadme.includes(`all ${STANDALONE_EXAMPLES.length} complete disclosed`)) {
    errors.push(`README.md packed-check example count must match STANDALONE_EXAMPLES.length (${STANDALONE_EXAMPLES.length})`);
  }

  const pkgReadme = readFileSync(join(root, 'packages/enceinte/README.md'), 'utf8');
  const expectedModes = `['${readerModes.join("', '")}']`;
  if (!pkgReadme.includes('`readerModes` is `' + expectedModes + '`')) {
    errors.push(`Package README readerModes list does not match source (${expectedModes})`);
  }

  const techDesign = readFileSync(join(root, 'tech-design.md'), 'utf8');
  const modeLine = techDesign.match(/^type ReaderMode = (.+);$/m)?.[1] ?? '';
  const docModes = [...modeLine.matchAll(/'([^']+)'/g)].map((m) => m[1]);
  if (docModes.join('|') !== [...readerModes].join('|')) {
    errors.push(`tech-design.md current ReaderMode union (${docModes.join('|')}) differs from readerModes (${[...readerModes].join('|')})`);
  }
  for (const marker of ['Current 0.1.0 vs. historical/proposal content', 'unimplemented sequential step-reveal proposal', 'Unimplemented post-M4 sketch']) {
    if (!techDesign.includes(marker)) errors.push(`tech-design.md is missing current/proposal separation label: ${marker}`);
  }

  const pwConfig = readFileSync(join(root, 'playwright.config.ts'), 'utf8');
  const webkitLine = pwConfig.split('\n').find((l) => l.includes("name: 'webkit'")) ?? '';
  for (const token of ['host-themes', 'lettering-', 'reader-']) {
    if (!webkitLine.includes(token)) errors.push(`WebKit testMatch in playwright.config.ts missing expected family ${token}`);
  }
  const pkgWebkitRow = pkgReadme.split('\n').find((l) => l.startsWith('| Playwright WebKit |')) ?? '';
  if (!pkgWebkitRow.toLowerCase().includes('lettering')) {
    errors.push('Package README WebKit row must mention lettering coverage to match playwright.config.ts');
  }

  return errors;
}
