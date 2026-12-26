export { mountFilter } from '../src/ui/filter.ts';
import { mountPreview, previewNode, readPreview } from './previews.js';
export {
  mountPreview,
  previewNode,
  readPreview,
  previewTypes,
  previewTemplates,
} from './previews.js';

export function withPreview(body, type, plain = false) {
  if (plain) body = joinBlocks(parse(body, true));
  return [serialize(previewNode(type)), body].filter(Boolean).join('\n\n');
}
export function mountPreviews(doc, origin) {
  for (const host of doc.querySelectorAll('[data-pending-preview]')) {
    const config = JSON.parse(host.dataset.pendingPreview);
    delete host.dataset.pendingPreview;
    mountPreview(host, config, origin);
  }
}
// Browser-only MDX reader. Parse syntax, never compile or execute document source.
import { fromMarkdown } from 'mdast-util-from-markdown';
import { toMarkdown } from 'mdast-util-to-markdown';
import { mdxFromMarkdown, mdxToMarkdown } from 'mdast-util-mdx';
import { gfmFromMarkdown, gfmToMarkdown } from 'mdast-util-gfm';
import { mdxjs } from 'micromark-extension-mdxjs';
import { gfm } from 'micromark-extension-gfm';
import { renderToString } from 'preact-render-to-string';
import { labs } from '../src/publishing/labs.ts';
import { mountLabs } from '../src/ui/labs.ts';

const syntax = {
  extensions: [mdxjs(), gfm()],
  mdastExtensions: [mdxFromMarkdown(), gfmFromMarkdown()],
};
const format = { bullet: '-', extensions: [mdxToMarkdown(), gfmToMarkdown()] };
export function serialize(node) {
  return toMarkdown({ type: 'root', children: [node] }, format).trimEnd();
}
export const paragraph = (value = '') => ({
  type: 'paragraph',
  children: value ? [{ type: 'text', value }] : [],
});
export function parse(body, plain = false) {
  if (!body) return [];
  if (!plain) {
    try {
      return fromMarkdown(body, syntax).children.map((node) => {
        const raw = body.slice(node.position.start.offset, node.position.end.offset);
        const child = node.children?.[0];
        if (
          node.type === 'paragraph' &&
          node.children.length === 1 &&
          child.type === 'mdxJsxTextElement' &&
          child.name === 'Callout' &&
          !child.attributes.length
        )
          node = {
            ...child,
            type: 'mdxJsxFlowElement',
            children: [{ type: 'paragraph', children: child.children }],
          };
        return { node, raw };
      });
    } catch {
      // Old text and incomplete markup remain readable, including braces and angle brackets.
    }
  }
  return body
    .split(/\r?\n\r?\n/)
    .map((text) => ({ node: paragraph(text), ...(plain ? {} : { raw: text }) }));
}
export function joinBlocks(blocks) {
  return blocks
    .filter(
      ({ node }) =>
        !(
          node.type === 'paragraph' &&
          node.children.length === 1 &&
          node.children[0].type === 'image' &&
          !node.children[0].url
        ),
    )
    .map(({ node, raw }) => raw ?? serialize(node))
    .filter((s) => s.trim())
    .join('\n\n');
}

export function safeTarget(value, image = false) {
  if (typeof value !== 'string' || /[\s\\\x00-\x1f]/.test(value)) return false;
  if (/^https:\/\/[^/]/i.test(value) && URL.canParse(value)) {
    const url = new URL(value);
    return !url.username && !url.password;
  }
  return image
    ? /^\/(?:portfolio|covers|media)\/[a-z0-9-]+\.(?:webp|jpg|png|avif|svg)$/.test(value)
    : /^(?:mailto:|#|\/(?!\/)).+/i.test(value);
}
const names = {
  paragraph: 'p',
  strong: 'strong',
  emphasis: 'em',
  delete: 'del',
  inlineCode: 'code',
  break: 'br',
  blockquote: 'blockquote',
  listItem: 'li',
  thematicBreak: 'hr',
  table: 'table',
  tableRow: 'tr',
  tableCell: 'td',
  link: 'a',
  image: 'img',
  code: 'pre',
};
// Live pages and the editor share the same allowlist. Never copy JSX attributes into the DOM.
export function renderNode(parent, node, env = {}) {
  const doc = parent.ownerDocument;
  const add = (tag) => {
    const el = doc.createElement(tag);
    parent.append(el);
    return el;
  };
  let tag = Object.hasOwn(names, node.type) && names[node.type];
  if (node.type === 'text') return parent.appendChild(doc.createTextNode(node.value));
  if (node.type === 'heading') tag = 'h' + Math.max(2, Math.min(6, node.depth));
  if (node.type === 'list') tag = node.ordered ? 'ol' : 'ul';
  if (node.type === 'tableCell' && env.heading) tag = 'th';
  const config = readPreview(node);
  if (config) {
    const host = add('div');
    if (doc.defaultView) mountPreview(host, config, env.origin);
    else host.dataset.pendingPreview = JSON.stringify(config);
    return host;
  }
  if (node.type === 'mdxJsxFlowElement' && !node.attributes?.length) {
    if (Object.hasOwn(labs, node.name)) {
      // Only constant, application-owned lab markup reaches this template.
      const template = doc.createElement('template');
      template.innerHTML = renderToString(labs[node.name]());
      return parent.appendChild(template.content.firstElementChild);
    }
    if (node.name === 'Callout') tag = 'div';
  }
  if (!tag) {
    const literal = add('code');
    literal.textContent = env.raw ?? node.value ?? '';
    return literal;
  }
  const el = add(tag);
  if (tag === 'div') {
    el.className = 'callout';
    el.setAttribute('role', 'note');
  }
  if (tag === 'ol' && node.start) el.start = node.start;
  if (tag === 'li' && typeof node.checked === 'boolean') {
    const check = doc.createElement('input');
    check.type = 'checkbox';
    check.checked = node.checked;
    check.setAttribute('aria-label', env.taskLabel || 'Task');
    el.append(check);
  }
  if (tag === 'pre') {
    const code = doc.createElement('code');
    code.textContent = node.value;
    if (node.lang) code.dataset.language = node.lang;
    code.translate = false;
    el.dir = 'ltr';
    el.append(code);
  }
  if (tag === 'code') el.textContent = node.value;
  if (tag === 'a' && safeTarget(node.url)) {
    el.setAttribute('href', node.url);
    el.rel = 'noopener noreferrer';
  }
  if (tag === 'img') {
    el.alt = node.alt || '';
    el.loading = 'lazy';
    el.referrerPolicy = 'no-referrer';
    el.dataset.path = node.url;
    if (safeTarget(node.url, true)) {
      const attached = env.media?.[node.url];
      if (attached && /^data:image\/(webp|jpeg|png);base64,/.test(attached)) el.src = attached;
      else el.src = node.url.startsWith('/') ? (env.origin || '') + node.url : node.url;
    }
  }
  if (tag === 'table') {
    const header = doc.createElement('thead'),
      body = doc.createElement('tbody');
    el.append(header, body);
    node.children.forEach((row, i) =>
      renderNode(i ? body : header, row, { ...env, heading: i === 0 }),
    );
  } else {
    for (const child of node.children || []) renderNode(el, child, env);
  }
  env.edit?.(el, node);
  return el;
}

export function renderBody(container, entry, origin = '') {
  container.replaceChildren();
  for (const { node, raw } of parse(entry.body, !entry.mdx))
    renderNode(container, node, { raw, origin, media: entry.media });
  mountLabs(container);
  const doc = container.ownerDocument;
  const pt = doc.documentElement.lang.startsWith('pt');
  for (const pre of container.querySelectorAll('pre')) {
    const code = pre.querySelector('code');
    const bar = doc.createElement('div');
    bar.className = 'code-bar';
    bar.dir = 'ltr';
    bar.textContent = code.dataset.language || '';
    const button = doc.createElement('button');
    const prompt = pt ? 'Copiar código' : 'Copy code';
    button.textContent = prompt;
    button.setAttribute('aria-live', 'polite');
    button.onclick = async () => {
      try {
        await navigator.clipboard.writeText(code.textContent);
        button.textContent = pt ? 'Copiado' : 'Copied';
        setTimeout(() => {
          button.textContent = prompt;
        }, 1800);
      } catch {
        const range = doc.createRange();
        range.selectNodeContents(code);
        const selection = doc.getSelection();
        selection?.removeAllRanges();
        selection?.addRange(range);
      }
    };
    bar.append(button);
    pre.before(bar);
  }
}
export { mountLabs };
