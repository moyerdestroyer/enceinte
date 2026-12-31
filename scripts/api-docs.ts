import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import postcss from 'postcss';
import selectorParser from 'postcss-selector-parser';
import ts from 'typescript';

export const labs = ['layout', 'lettering', 'editorial', 'motion', 'theme', 'reader'] as const;
export type LabSlug = typeof labs[number];

export const generatedClasses = [
  'enc-stage-slot', 'enc-spread-row', 'enc-panel-frame', 'enc-panel-halo',
  'enc-zoom-callout', 'enc-zoom-cone', 'enc-zoom-line', 'enc-zoom-target',
  'enc-balloon-shape', 'enc-balloon-rail', 'enc-sfx-svg',
] as const;

const runtimeAttributes = new Set([
  'data-enc-enhanced', 'data-enc-generated', 'data-enc-hidden', 'data-enc-outlined',
  'data-enc-contoured', 'data-enc-tails', 'data-enc-compound', 'data-enc-cuts-active',
  'data-enc-spread-side', 'data-enc-shape', 'data-enc-effect-state',
  'data-enc-effect-paused', 'data-enc-parallax-active',
]);

export function collectCssNames(cssText: string) {
  const root = postcss.parse(cssText);
  const classes = new Set<string>();
  const tokens = new Set<string>();
  root.walkRules((rule) => {
    selectorParser((selectors) => {
      selectors.walkClasses((node) => {
        classes.add(node.value);
      });
    }).processSync(rule.selector);
  });
  root.walkDecls((decl) => {
    if (decl.prop.startsWith('--enc-')) tokens.add(decl.prop);
  });
  for (const match of cssText.matchAll(/--enc-[\w-]+/g)) tokens.add(match[0]!);
  return {
    authoredClasses: [...classes].filter((name) => name.startsWith('enc-') && !(generatedClasses as readonly string[]).includes(name)).sort(),
    generatedClasses: [...classes].filter((name) => (generatedClasses as readonly string[]).includes(name)).sort(),
    tokens: [...tokens].sort(),
  };
}

function walkFiles(dir: string, extension: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(path, extension, out);
    else if (entry.name.endsWith(extension)) out.push(path);
  }
  return out;
}

export function collectCodeAttributes(srcDir: string): string[] {
  const attrs = new Set<string>();
  for (const file of walkFiles(srcDir, '.ts')) {
    const text = readFileSync(file, 'utf8');
    for (const match of text.matchAll(/\bdataset\.enc([A-Z][a-zA-Z]*)/g)) {
      attrs.add('data-enc' + match[1]!.replace(/[A-Z]/g, (ch) => '-' + ch.toLowerCase()));
    }
    for (const match of text.matchAll(/['"](data-enc-[a-z][a-z0-9-]*)['"]/g)) {
      if (!match[1]!.endsWith('-')) attrs.add(match[1]!);
    }
  }
  return [...attrs].sort();
}

export function collectModuleExports(file: string): string[] {
  const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.ES2022, true);
  const names = new Set<string>();
  for (const statement of source.statements) {
    if (!ts.isExportDeclaration(statement) || !statement.exportClause || !ts.isNamedExports(statement.exportClause)) continue;
    for (const element of statement.exportClause.elements) names.add(element.name.text);
  }
  return [...names].sort();
}

function inBackticks(text: string, name: string): boolean {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`(^|[^a-zA-Z0-9_.-])${escaped}(?![a-zA-Z0-9_-])`);
  return text.split('`').some((span, index) => index % 2 === 1 && pattern.test(span));
}

export interface ApiDocInput {
  root: string;
  cssText: string;
  labTerms: Record<string, string>;
  labSources: Record<string, string>;
  readme: string;
}

export function collectApiDocErrors({ root, cssText, labTerms, labSources, readme }: ApiDocInput): string[] {
  const errors: string[] = [];
  const { authoredClasses, generatedClasses: cssGenerated, tokens } = collectCssNames(cssText);
  const generatedSet = new Set<string>(generatedClasses);

  for (const name of generatedClasses) {
    if (!inBackticks(readme, name)) errors.push(`Generated class missing from README internal note: ${name}`);
  }
  for (const name of cssGenerated) {
    if (!generatedSet.has(name)) errors.push(`Unlisted generated class in compiled CSS: ${name}`);
  }
  for (const name of authoredClasses) {
    if (!inBackticks(readme, '.' + name) && !inBackticks(readme, name)) {
      errors.push(`Authored class missing from package README reference: .${name}`);
    }
    if (!(('.' + name) in labTerms)) {
      errors.push(`Authored class missing from example search index: .${name}`);
    }
  }

  for (const token of tokens) {
    const documented = readme.includes(token) || Object.values(labSources).some((html) => html.includes(token));
    if (!documented) errors.push(`Public CSS token undocumented in README and labs: ${token}`);
  }

  for (const attr of collectCodeAttributes(join(root, 'packages/enceinte/src'))) {
    if (!inBackticks(readme, attr)) errors.push(`data-enc-* attribute used by source missing from README: ${attr}`);
  }

  for (const entry of ['src/api.ts', 'src/lettering-api.ts']) {
    for (const name of collectModuleExports(join(root, 'packages/enceinte', entry))) {
      if (!inBackticks(readme, name)) errors.push(`Exported symbol missing from package README: ${name} (${entry})`);
    }
  }

  const validClassNames = new Set([...authoredClasses, ...cssGenerated]);
  const codeAttrs = new Set(collectCodeAttributes(join(root, 'packages/enceinte/src')));
  for (const [lab, html] of Object.entries(labSources)) {
    const decoded = html
      .replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&quot;', '"').replaceAll('&#39;', "'").replaceAll('&amp;', '&');
    for (const match of decoded.matchAll(/\bclass="([^"]+)"/g)) {
      for (const name of match[1]!.split(/\s+/)) {
        if (name.startsWith('enc-') && !validClassNames.has(name)) {
          errors.push(`Example uses unknown or removed enc-* class in ${lab}: .${name}`);
        }
      }
    }
    for (const match of decoded.matchAll(/\b(data-enc-[\w-]+)\s*=/g)) {
      if (!codeAttrs.has(match[1]!)) errors.push(`Example uses unknown or removed data-enc-* attribute in ${lab}: ${match[1]}`);
    }
  }

  for (const [term, destination] of Object.entries(labTerms)) {
    const match = /^([a-z]+)\/#([a-zA-Z0-9_-]+)$/.exec(destination);
    if (!match) {
      errors.push(`Example search destination is malformed for ${term}: ${destination}`);
      continue;
    }
    const [, lab, anchor] = match;
    const html = lab ? labSources[lab] : undefined;
    if (!html || !anchor) {
      errors.push(`Example search destination names unknown lab for ${term}: ${destination}`);
    } else if (!new RegExp(`\\bid="${anchor.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`).test(html)) {
      errors.push(`Example search anchor missing in ${lab} for ${term}: ${destination}`);
    }
    if (term.startsWith('data-enc-') && runtimeAttributes.has(term)) {
      errors.push(`Runtime-only attribute indexed in example search: ${term}`);
    }
    if (term.startsWith('.') && generatedSet.has(term.slice(1))) {
      errors.push(`Generated class indexed in example search: ${term}`);
    }
  }

  return errors;
}

export function loadLabSources(root: string): Record<string, string> {
  return Object.fromEntries(labs.map((lab) => [
    lab,
    readFileSync(join(root, 'apps/docs/labs', lab, 'index.html'), 'utf8'),
  ]));
}
