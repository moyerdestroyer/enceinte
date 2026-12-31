import stylelint from 'stylelint';
import selectorParser from 'postcss-selector-parser';
import {
  attributeContracts, bookPageDefaults, colorTokens, composedArtTransform, guardedProperties,
  localTokenOwners, modifierContracts, themeTokens,
} from './ownership-contracts.mjs';

const ruleName = 'enc/property-ownership';
const messages = stylelint.utils.ruleMessages(ruleName, {
  rejected: (property, selector, reason) => `Unexpected "${property}" in "${selector}": ${reason}`,
  unregistered: (name) => `Define an ownership contract for ".${name}" before adding framework styles`,
});

// Expand positive selector alternatives before finding the declaration target.
// An owner in :not(), :has(), or an ancestor cannot authorize a target's write.
function alternatives(selector) {
  const choice = selector.nodes.find((node) => node.type === 'pseudo'
    && [':is', ':where'].includes(node.value.toLowerCase()));
  if (!choice) return [selector];
  return choice.nodes.flatMap((branch) => {
    const expanded = selector.clone();
    expanded.nodes[selector.nodes.indexOf(choice)].replaceWith(...branch.nodes.map((node) => node.clone()));
    return alternatives(expanded);
  });
}

function isContractedClass(name) {
  return name.startsWith('enc-') && (
    name.includes('--')
    || name.startsWith('enc-fit-')
    || name.startsWith('enc-theme-')
    || name.startsWith('enc-surface-')
  );
}

function targetOf(selector) {
  const lastCombinator = selector.nodes.findLastIndex((node) => node.type === 'combinator');
  const ancestorNodes = lastCombinator >= 0 ? selector.nodes.slice(0, lastCombinator) : [];
  const subject = selector.nodes.slice(lastCombinator + 1);
  const ancestorModifiers = [];
  for (const node of ancestorNodes) {
    if (node.type === 'class' && isContractedClass(node.value)) ancestorModifiers.push(node.value);
    else if (typeof node.walkClasses === 'function') {
      node.walkClasses((cls) => {
        if (isContractedClass(cls.value)) ancestorModifiers.push(cls.value);
      });
    }
  }
  const allClasses = [];
  selector.walkClasses((node) => {
    allClasses.push(node.value);
  });
  return {
    classes: subject.filter((node) => node.type === 'class').map((node) => node.value),
    attrs: subject.filter((node) => node.type === 'attribute').map((node) => node.attribute.toLowerCase()),
    ancestorModifiers,
    allClasses,
    pseudoElement: subject.some((node) => node.type === 'pseudo'
      && /^(?:::|:(?:before|after|first-line|first-letter)$)/i.test(node.value)),
  };
}

const effectKeyframeProperties = new Set([
  'opacity', 'translate', 'scale', 'filter', 'background-position', 'mask-position',
]);

function isKeyframesStop(rule) {
  const parent = rule.parent;
  return Boolean(parent && parent.type === 'atrule' && parent.name.toLowerCase() === 'keyframes');
}

function isApprovedEffectKeyframe(rule, property) {
  if (!effectKeyframeProperties.has(property)) return false;
  const parent = rule.parent;
  return Boolean(
    parent && parent.type === 'atrule'
    && parent.name.toLowerCase() === 'keyframes'
    && /^enc-(?:effect|atmosphere)-[a-z0-9-]+$/.test(parent.params.trim()),
  );
}

function isPrintStageReset(rule, selector, property, value) {
  const compact = selector.toString().replace(/\s+/g, '');
  const stage = /^\[data-enc-enhanced\]\.enc-stage-slot>\.enc-(?:page|spread)$/.test(compact);
  const slot = compact === '[data-enc-enhanced].enc-stage-slot';
  const printSize = stage && property === 'zoom' &&
    (value === 'min(1,tan(atan2(100cqw,var(--enc-design-width))))' ||
      (compact.endsWith('.enc-spread') && value === 'min(1,tan(atan2(50cqw,var(--enc-design-width))))'));
  if (!printSize && !(slot && property === 'container-type' && value === 'inline-size')
    && !(stage && property === 'transform' && value === 'none')) return false;
  for (let ancestor = rule.parent; ancestor; ancestor = ancestor.parent) {
    if (ancestor.type === 'atrule' && ancestor.name.toLowerCase() === 'media'
      && ancestor.params.trim().toLowerCase() === 'print') return true;
  }
  return false;
}

function paintOwner(target, property, value) {
  if (target.pseudoElement) return false;
  const has = (name) => target.classes.includes(name);
  const hasAttr = (name) => target.attrs.includes(name);
  const isEffectOverlay = target.classes.some((name) => /^enc-effect(?:--|$)/.test(name));
  const isPureEffectAttr = hasAttr('data-enc-effect') && target.classes.length === 0;
  const isPureParallaxAttr = hasAttr('data-enc-parallax') && target.classes.length === 0;

  if (property === 'z-index') {
    return (!has('enc-panel') && (has('enc-panel--absolute') || has('enc-panel--inset') || has('enc-panel--full')) && value === 'var(--enc-panel-z)')
      || (!has('enc-band') && has('enc-band--absolute') && value === 'var(--enc-band-z)')
      || ((has('enc-art--breakout') || has('enc-balloon--breakout')) && /^\d+$/.test(value))
      || ((has('enc-balloon') || has('enc-balloon-group') || has('enc-caption') || has('enc-sfx')
        || has('enc-messages--overlay') || has('enc-note--overlay')
        || has('enc-email--overlay') || has('enc-post--overlay')) && (value === '2' || value === '3000'))
      || (has('enc-balloon-shape') && value === '-1')
      || (has('enc-panel-halo') && value === '2')
      || ((has('enc-panel-frame') || has('enc-zoom-callout') || has('enc-effect')) && value === '1')
      || ((has('enc-balloon') || has('enc-balloon-group')) && value === '3001')
      || (has('enc-anchor') && value === '3000');
  }
  if (property === 'transform') return !has('enc-panel') && has('enc-art--layer') && value === composedArtTransform;
  if (property === 'transform-origin') {
    return (!has('enc-panel') && has('enc-art--layer') && value === 'var(--enc-art-origin)')
      || ((has('enc-balloon') || has('enc-balloon-group'))
        && value === 'var(--enc-balloon-hover-origin,var(--_enc-balloon-hover-origin,50%50%))');
  }
  if (property === 'scale' && (has('enc-balloon') || has('enc-balloon-group'))) {
    return value === 'var(--enc-balloon-hover-scale)' || value === 'none';
  }
  if (property === 'rotate') {
    return (has('enc-panel') && value === 'var(--enc-panel-rotation)')
      || (has('enc-sfx') && value === 'var(--enc-sfx-rotation)')
      || (has('enc-note') && value === 'var(--enc-note-rotation)');
  }
  if (property === 'isolation') return (has('enc-page') || has('enc-spread')) && value === 'isolate';
  const isShapedPanel = has('enc-panel--shaped') || has('enc-panel--inset')
    || has('enc-panel--shape-circle')
    || has('enc-panel--shape-ellipse')
    || has('enc-panel--shape-rounded');
  if (property === 'clip-path') return (isShapedPanel && value === 'var(--enc-panel-shape)')
    || (has('enc-sr-only') && value === 'inset(50%)');
  if (property === 'filter' && has('enc-balloon-shape')) return value === 'var(--_enc-balloon-shadow-override,var(--_enc-balloon-filter,none))';
  if (property === 'filter' && (has('enc-balloon') || has('enc-balloon-group'))) {
    return value === 'var(--enc-balloon-hover-shadow)' || value === 'none';
  }
  if (property === 'filter' && has('enc-panel-halo')) return value === 'var(--_enc-halo-filter,none)';
  if (/^overflow(?:-[xy]|-block|-inline)?$/.test(property)) {
    return has('enc-reader') || ((has('enc-page') || has('enc-spread') || has('enc-panel--clip')) && value === 'clip')
      || ((has('enc-art-frame') || has('enc-effect') || has('enc-stage-slot')) && value === 'hidden')
      || ((has('enc-balloon-shape') || has('enc-zoom-callout') || has('enc-sfx-svg') || has('enc-panel-halo')) && value === 'visible')
      || (has('enc-sr-only') && value === 'hidden');
  }
  if (property === 'transition' && (has('enc-page') || has('enc-spread'))) {
    return value === 'none' || value.startsWith('transform');
  }
  if (property === 'transition' && (has('enc-balloon') || has('enc-balloon-group'))) {
    return value === 'none' || value === 'var(--_enc-balloon-hover-transition)';
  }
  if (isEffectOverlay) {
    return ['opacity', 'mix-blend-mode', 'mask-image', 'animation', 'animation-duration', 'animation-play-state'].includes(property);
  }
  if (isPureEffectAttr) {
    if (property === 'animation-composition') return value === 'add';
    if (property === 'translate' && isPureParallaxAttr) {
      return value === 'var(--_enc-parallax-x)calc(var(--_enc-parallax-y)+var(--enc-effect-distance))';
    }
    return ['opacity', 'translate', 'scale', 'filter', 'mask-image', 'mask-size', 'mask-position', 'mask-repeat', 'transition', 'animation'].includes(property);
  }
  if (isPureParallaxAttr) {
    if (property === 'translate') return value === 'var(--_enc-parallax-x,0)var(--_enc-parallax-y,0)' || value === 'none';
    if (property === 'will-change') return value === 'translate' || value === 'auto';
  }
  return false;
}

function violation(target, property, value, rule, selector) {
  if (isKeyframesStop(rule)) {
    if (!isApprovedEffectKeyframe(rule, property)) {
      return 'keyframes may only animate approved non-colliding effect channels inside @keyframes enc-effect-*/enc-atmosphere-*';
    }
    return null;
  }

  if (target.ancestorModifiers.length > 0) {
    return `modifier/theme/surface ".${target.ancestorModifiers[0]}" cannot style descendant targets across a combinator`;
  }

  const { classes } = target;
  // Compound selectors must satisfy every modifier, rather than borrowing a
  // permissive component or a second modifier's unrelated responsibility.
  for (const name of classes) {
    const allowed = modifierContracts.get(name);
    if (allowed && !allowed.has(property)) return `.${name} does not own this property`;
    if (/^enc-theme-/.test(name) || /^enc-surface-/.test(name)) {
      const tokens = name.startsWith('enc-theme-') ? themeTokens : colorTokens;
      if (!tokens.has(property) && !['color', 'background', 'color-scheme'].includes(property)) {
        return `.${name} owns inherited theme/surface roles, not local layout or geometry`;
      }
    }
  }

  if (classes.length === 0) {
    const encAttrs = target.attrs.filter((attr) => attr.startsWith('data-enc-'));
    if (encAttrs.length > 0) {
      const owners = encAttrs.filter((attr) => attributeContracts.has(attr));
      if (owners.length === 0) return `[${encAttrs[0]}] requires an owning component class or registered attribute contract`;
      for (const ownerAttr of owners) {
        if (!attributeContracts.get(ownerAttr).has(property)) return `[${ownerAttr}] does not own this property`;
      }
    }
  }

  if (guardedProperties.test(property)
    && !paintOwner(target, property, value)
    && !isPrintStageReset(rule, selector, property, value)) {
    return 'this transform, mask, containment, motion or compositing write has no declared composition owner';
  }

  const local = property.match(/^--_?enc-(?:(panel|band|art|balloon|caption|sfx|halo|grid|gutter|cut|page|stage|spread|reader|prose|paragraph|document|messages|message|note|email|post|zoom|lettering|atmosphere|effect|parallax)-|(cuts)$)/);
  if (local) {
    const tokenKey = local[1] ?? local[2];
    const bookDefaults = classes.some((name) => name === 'enc-book' || name.startsWith('enc-theme-'))
      && themeTokens.has(property);
    const bookPage = classes.includes('enc-book') && bookPageDefaults.has(property);
    const surfaceDefaults = classes.some((name) => name.startsWith('enc-surface-')) && colorTokens.has(property);
    const attrOwner = (tokenKey === 'effect'
      && (target.attrs.includes('data-enc-effect') || target.attrs.includes('data-enc-effect-children'))
      && classes.length === 0)
      || (tokenKey === 'parallax' && target.attrs.includes('data-enc-parallax') && classes.length === 0);
    const owner = property === '--enc-page-gap' ? /^enc-reader(?:--|$)/ : localTokenOwners.get(tokenKey);
    if (!bookDefaults && !bookPage && !surfaceDefaults && !attrOwner
      && !(owner && classes.some((name) => owner.test(name)))) {
      return 'local tokens must be declared on their owning primitive or registered modifier';
    }
  }
  return null;
}

/** @type {import('stylelint').Rule} */
const ruleFunction = (enabled) => (root, result) => {
  if (!stylelint.utils.validateOptions(result, ruleName, { actual: enabled, possible: [true] })) return;

  root.walkRules((rule) => {
    let selectors;
    try {
      selectors = selectorParser().astSync(rule.selector).nodes.flatMap(alternatives);
    } catch {
      stylelint.utils.report({
        result, ruleName, node: rule,
        message: `Cannot check ownership for selector "${rule.selector}"; this rule requires compiled CSS`,
      });
      return;
    }

    for (const selector of selectors) {
      const target = targetOf(selector);
      for (const name of target.allClasses) {
        if ((name.includes('--') || name.startsWith('enc-fit-')) && name.startsWith('enc-')
          && !modifierContracts.has(name)) {
          stylelint.utils.report({ result, ruleName, node: rule, message: messages.unregistered(name) });
        }
      }
      // Only immediate declarations: do not apply a parent's ownership to a
      // nested rule. The generated pass has already resolved Sass nesting.
      for (const node of rule.nodes ?? []) {
        if (node.type !== 'decl') continue;
        const property = node.prop.startsWith('--') ? node.prop : node.prop.toLowerCase().replace(/^-(?:webkit|moz|ms|o)-/, '');
        const value = node.value.replace(/\s+/g, '');
        const reason = violation(target, property, value, rule, selector);
        if (reason) stylelint.utils.report({
          result, ruleName, node, message: messages.rejected(node.prop, selector.toString(), reason),
        });
      }
    }
  });
};

ruleFunction.ruleName = ruleName;
ruleFunction.messages = messages;

export default stylelint.createPlugin(ruleName, ruleFunction);
