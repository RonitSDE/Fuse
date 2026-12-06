// Small DOM helpers. The page CSP (style-src 'self') blocks inline style attributes in markup,
// so widths are set through element.style, and markup is built with elements, not HTML strings.

export const $ = id => document.getElementById(id);

/** el('a', { href, className: 'x', target: '_blank' }, 'text', childNode) */
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'dataset') Object.assign(node.dataset, value);
    else if (key in node) node[key] = value;
    else node.setAttribute(key, value === true ? '' : value);
  }
  node.append(...children.flat().filter(c => c !== null && c !== undefined && c !== false));
  return node;
}

export const externalLink = (href, text, className) =>
  el('a', { href, className, target: '_blank', rel: 'noopener noreferrer' }, text);

export function setText(values) {
  for (const [id, text] of Object.entries(values)) $(id).textContent = text;
}

export function setHidden(values) {
  for (const [id, hidden] of Object.entries(values)) $(id).hidden = Boolean(hidden);
}

/** Toggle a YES/NO button pair: [['sideYes','yes'],['sideNo','no']]. */
export function renderToggle(pairs, current) {
  for (const [id, value] of pairs) {
    $(id).classList.toggle('selected', current === value);
    $(id).setAttribute('aria-pressed', String(current === value));
  }
}

export function setWidth(id, percent) {
  $(id).style.width = `${Math.max(0, Math.min(100, percent))}%`;
}

/** Status line with a tone: '', 'ok' or 'error'. */
export function setTone(id, text, tone = '') {
  const node = $(id);
  node.textContent = text;
  node.className = `trade-status ${tone}`.trim();
}

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const coarsePointer = () => matchMedia('(pointer: coarse)').matches;

export function focusInto(id) {
  const node = $(id);
  node?.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'center' });
  setTimeout(() => node?.focus({ preventScroll: true }), 350);
}

export async function copyText(text) {
  await navigator.clipboard.writeText(text);
}
