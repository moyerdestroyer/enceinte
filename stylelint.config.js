// Source rules: Sass-aware checks shared by the library and its applications.
import { classNamePattern, tokenNamePattern } from './scripts/stylelint/ownership-contracts.mjs';

/** @type {import('stylelint').Config} */
export default {
  extends: 'stylelint-config-standard-scss',
  ignoreFiles: [
    '**/dist/**',
    '**/node_modules/**',
    '**/.impeccable/**',
    'coverage/**',
    'test-results/**',
    'playwright-report/**',
  ],
  reportDescriptionlessDisables: true,
  reportInvalidScopeDisables: true,
  reportNeedlessDisables: true,
  reportUnscopedDisables: true,
  rules: {
    // The SCSS rule resolves nested modifiers such as &--whisper correctly.
    'selector-class-pattern': null,
    'scss/selector-class-pattern': [`^${classNamePattern}$`, { resolveNestedSelectors: true }],
    'custom-property-pattern': `^_?${tokenNamePattern}$`,
    'keyframes-name-pattern': `^${tokenNamePattern}$`,
    'max-nesting-depth': 2,
    'declaration-no-important': true,
    'at-rule-disallowed-list': ['import', 'extend'],
  },
  overrides: [{
    files: ['packages/enceinte/**/*.{css,scss}'],
    rules: {
      'scss/selector-class-pattern': [`^enc-${classNamePattern}$`, { resolveNestedSelectors: true }],
      // Stylelint matches the property name without its leading --.
      'custom-property-pattern': `^_?enc-${tokenNamePattern}$`,
      'keyframes-name-pattern': `^enc-${tokenNamePattern}$`,
    },
  }],
};
