// Check final selectors after Sass nesting, interpolation and bundling resolve.
// The source config intentionally ignores dist; this separate config does not.
import { classNamePattern, tokenNamePattern } from './scripts/stylelint/ownership-contracts.mjs';

/** @type {import('stylelint').Config} */
export default {
  ignoreDisables: true,
  plugins: ['./scripts/stylelint/property-ownership.mjs'],
  rules: {
    'enc/property-ownership': true,
    'selector-class-pattern': `^enc-${classNamePattern}$`,
    'custom-property-pattern': `^_?enc-${tokenNamePattern}$`,
    'keyframes-name-pattern': `^enc-${tokenNamePattern}$`,
    'selector-max-id': 0,
    'selector-max-combinators': 2,
    'selector-max-specificity': '0,2,0',
  },
};
