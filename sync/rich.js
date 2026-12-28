import hljs from 'highlight.js/lib/common';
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
  mountComparisons(doc);
  for (const host of doc.querySelectorAll('.story-block[data-kind]')) mountWidget(host);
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
      // A group is a structural, attribute-free MDX wrapper. Only unwrap top-level
      // groups. Children keep their source positions for code, media and SSR.
      function read(node, group) {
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
        return group ? { node, raw, group } : { node, raw };
      }
      return fromMarkdown(body, syntax).children.flatMap((node) => {
        if (
          node.type !== 'mdxJsxFlowElement' ||
          node.name !== 'StudioGroup' ||
          node.attributes.length ||
          !node.children.length
        )
          return [read(node)];
        const group = node.children.length > 1 ? {} : null;
        return node.children.map((child) => read(child, group));
      });
    } catch {
      // Old text and incomplete markup remain readable, including braces and angle brackets.
    }
  }
  return body
    .split(/\r?\n\r?\n/)
    .map((text) => ({ node: paragraph(text), ...(plain ? {} : { raw: text }) }));
}
// The editor has already split the current paragraph into head and tail.
// Keep later items (and nested content) in their original relative order.
export function splitListItem(blocks, index, node, tail) {
  const block = blocks[index],
    list = block.node;
  const at = list.children.findIndex((item) => item.children.includes(node));
  if (at < 0) return null;
  const item = list.children[at],
    pos = item.children.indexOf(node);
  delete block.raw;
  if (!node.children.length && !tail.children.length && item.children.length === 1) {
    const after = list.children.splice(at + 1);
    list.children.pop();
    const paragraphBlock = { node: tail };
    const remainder = after.length
      ? [
          {
            node: {
              ...list,
              children: after,
              ...(list.ordered ? { start: (list.start || 1) + at } : {}),
            },
          },
        ]
      : [];
    if (block.group) {
      paragraphBlock.group = block.group;
      for (const rest of remainder) rest.group = block.group;
    }
    blocks.splice(index, 1, ...(at ? [block] : []), paragraphBlock, ...remainder);
    return { block: paragraphBlock };
  }
  const following = item.children.splice(pos + 1);
  const next = {
    type: 'listItem',
    checked: typeof item.checked === 'boolean' ? false : null,
    spread: false,
    children: [tail, ...following],
  };
  if (!node.children.length && pos === 0) {
    // Enter at the start inserts an empty item above the existing one.
    next.checked = item.checked;
    if (typeof item.checked === 'boolean') item.checked = false;
  }
  list.children.splice(at + 1, 0, next);
  return { block, itemIndex: at + 1 };
}
// Reference identity stays local to the document. Parsing a pasted group
// allocates a new identity, even if its exact content appears right beside it.
export function blockUnits(blocks) {
  const units = [];
  for (const block of blocks) {
    if (block.group && units.at(-1)?.[0].group === block.group) units.at(-1).push(block);
    else units.push([block]);
  }
  return units;
}
export function joinBlocks(blocks) {
  return blockUnits(blocks)
    .map((unit) => {
      const parts = unit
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
        .filter((s) => s.trim());
      const text = parts.join('\n\n');
      return parts.length > 1 ? '<StudioGroup>\n\n' + text + '\n\n</StudioGroup>' : text;
    })
    .filter(Boolean)
    .join('\n\n');
}

export function safeTarget(value, image = false) {
  if (typeof value !== 'string' || /[\s\\\x00-\x1f]/.test(value)) return false;
  if (/^https:\/\/[^/]/i.test(value) && URL.canParse(value)) {
    const url = new URL(value);
    return !url.username && !url.password;
  }
  return image
    ? /^\/(?:portfolio|covers|media|cases|neon)\/[a-z0-9-]+\.(?:webp|jpg|png|avif|svg)$/.test(value)
    : /^(?:mailto:|#|\/(?!\/)).+/i.test(value);
}
// Structured MDX blocks are plain data, never executable component props.
// Keep attachments in Markdown image nodes so existing draft pruning still works.
export const blockKinds = {
  carousel: ['Image carousel', 'Carrossel de imagens', '◧', 'photos slider fotos slides'],
  terminal: ['Animated terminal', 'Terminal animado', '>_', 'commands code comandos código'],
  layers: ['3D layers', 'Camadas 3D', '◈', 'depth perspective stack perspectiva interação'],
  gallery: ['Gallery', 'Galeria', '▧', 'fotos photos slides imagens'],
  video: ['Video', 'Vídeo', '▷', 'youtube vimeo mp4 player'],
  demo: ['Project demo', 'Demo do projeto', '↗', 'demonstração projeto live link site'],
  columns: ['Columns', 'Colunas', '◫', 'layout side lado'],
  compare: ['Before and after', 'Antes e depois', '◧', 'comparison comparação slider'],
  timeline: ['Timeline', 'Linha do tempo', '⋮', 'cronologia etapas história roadmap'],
  figma: ['Figma', 'Figma', 'F', 'design protótipo prototype'],
  github: ['GitHub', 'GitHub', 'GH', 'repositório repository repo'],
  toc: ['Table of contents', 'Sumário automático', '☰', 'indice index sumário contents'],
  metrics: ['Metrics', 'Métricas', '%', 'estatísticas números indicadores stats'],
  accordion: ['Accordion', 'Acordeão', '⌄', 'perguntas faq detalhes pergunta'],
};

export function blockUrl(kind, value) {
  if (!safeTarget(value) || value.length > 2048 || !/^https:\/\//i.test(value)) return false;
  const url = new URL(value);
  if (kind === 'figma' || kind === 'github') {
    const base = kind === 'figma' ? 'figma.com' : 'github.com';
    return [base, 'www.' + base].includes(url.hostname) && !url.port && url.pathname !== '/';
  }
  return true;
}

function validBlock(kind, title, rows) {
  if (
    !Object.hasOwn(blockKinds, kind) ||
    typeof title !== 'string' ||
    title.length > 120 ||
    !Array.isArray(rows) ||
    rows.length > 12
  )
    return false;
  if (kind === 'toc') return rows.length === 0;
  if (!rows.length) return false;
  if (kind === 'compare' && rows.length !== 2) return false;
  if (kind === 'carousel' && rows.length < 2) return false;
  if (kind === 'layers' && (rows.length < 2 || rows.length > 4)) return false;
  if (kind === 'columns' && (rows.length < 2 || rows.length > 3)) return false;
  const link = ['video', 'demo', 'github', 'figma'].includes(kind);
  if (link && rows.length !== 1) return false;
  return rows.every((pair) => {
    if (
      !Array.isArray(pair) ||
      pair.length !== 2 ||
      !pair.every((s) => typeof s === 'string' && s.length <= 2048)
    )
      return false;
    const [label, value] = pair;
    if (label.length > 160 || !value.trim()) return false;
    if (link) return blockUrl(kind, value);
    if (['gallery', 'compare', 'carousel'].includes(kind))
      return /^\/media\/studio-[a-f0-9-]{36}\.webp$/.test(value);
    return !!label.trim();
  });
}

export function portfolioNode(kind, title, rows) {
  if (!validBlock(kind, title, rows)) throw new TypeError('Invalid portfolio block');
  const images = ['gallery', 'compare', 'carousel'].includes(kind);
  const settings = encodeURIComponent(
    JSON.stringify([title, images ? rows.map(([alt]) => alt) : rows]),
  );
  return {
    type: 'mdxJsxFlowElement',
    name: 'PortfolioBlock',
    attributes: [
      { type: 'mdxJsxAttribute', name: 'kind', value: kind },
      { type: 'mdxJsxAttribute', name: 'data', value: settings },
    ],
    children: images
      ? rows.map(([, url]) => ({ type: 'paragraph', children: [{ type: 'image', url, alt: '' }] }))
      : [],
  };
}
export function readPortfolio(node) {
  if (
    node.type !== 'mdxJsxFlowElement' ||
    node.name !== 'PortfolioBlock' ||
    node.attributes.length !== 2
  )
    return null;
  const values = Object.create(null);
  for (const attr of node.attributes) {
    if (
      attr.type !== 'mdxJsxAttribute' ||
      typeof attr.value !== 'string' ||
      !['kind', 'data'].includes(attr.name) ||
      attr.name in values
    )
      return null;
    values[attr.name] = attr.value;
  }
  try {
    const { kind, data } = values;
    if (data.length > 240000) return null;
    const pair = JSON.parse(decodeURIComponent(data));
    if (!Array.isArray(pair) || pair.length !== 2) return null;
    let [title, rows] = pair;
    if (['gallery', 'compare', 'carousel'].includes(kind)) {
      if (rows.length !== node.children.length) return null;
      rows = rows.map((label, i) => {
        const p = node.children[i],
          im = p.children[0];
        if (p.type !== 'paragraph' || p.children.length !== 1 || im.type !== 'image') return null;
        return [label, im.url];
      });
    } else if (node.children.length) return null;
    return validBlock(kind, title, rows) ? { kind, title, rows } : null;
  } catch {
    return null;
  }
}

function part(parent, tag, text) {
  const el = parent.ownerDocument.createElement(tag);
  if (text !== undefined) el.textContent = text;
  parent.append(el);
  return el;
}

export function updateContents(paper) {
  const menus = paper.querySelectorAll('.story-block[data-kind=toc]');
  if (!menus.length) return;
  const pt = paper.ownerDocument.documentElement.lang.startsWith('pt');
  const headings = Array.from(
    paper.querySelectorAll(
      ':scope > :is(h2,h3,h4),:scope > .doc-block > .doc-content > :is(h2,h3,h4)',
    ),
  ).filter((h) => h.textContent.trim());
  for (const menu of menus) {
    const list = menu.querySelector('nav');
    list.replaceChildren();
    if (!headings.length)
      part(
        list,
        'small',
        pt
          ? 'Adicione títulos ao texto para montar o sumário.'
          : 'Add headings to build the table of contents.',
      );
    headings.forEach((heading, i) => {
      heading.id = 'story-heading-' + (i + 1);
      const link = part(list, 'a', heading.textContent);
      link.href = '#' + heading.id;
      link.dataset.depth = heading.localName;
    });
  }
}

function renderPortfolio(host, config, env) {
  const { kind, title, rows } = config;
  host.className = 'story-block';
  host.dataset.kind = kind;
  const pt = host.ownerDocument.documentElement.lang.startsWith('pt');
  const name = title || blockKinds[kind][pt ? 1 : 0];
  if (title || kind === 'toc') part(host, 'strong', name);
  const grid = part(host, kind === 'toc' ? 'nav' : 'div');
  grid.className = 'story-items';
  if (kind === 'toc') {
    grid.setAttribute('aria-label', name);
    return host;
  }
  if (['gallery', 'compare', 'carousel'].includes(kind)) {
    rows.forEach(([alt, url], i) => {
      const figure = part(grid, 'figure');
      renderNode(figure, { type: 'image', url, alt }, env);
      const label =
        alt || (kind === 'compare' ? (pt ? ['Antes', 'Depois'] : ['Before', 'After'])[i] : '');
      if (label) part(figure, 'figcaption', label);
    });
    if (kind === 'compare') {
      const slider = part(host, 'input');
      slider.type = 'range';
      slider.min = '0';
      slider.max = '100';
      slider.value = '50';
      slider.setAttribute(
        'aria-label',
        pt ? 'Comparar antes e depois' : 'Compare before and after',
      );
    }
  } else if (['video', 'demo', 'figma', 'github'].includes(kind)) {
    const href = rows[0][1];
    const url = new URL(href);
    const link = part(grid, 'a');
    link.href = href;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    const label = part(link, 'span');
    part(label, 'b', rows[0][0] || blockKinds[kind][pt ? 1 : 0]);
    part(label, 'small', url.hostname + url.pathname);
    part(link, 'span', '↗').setAttribute('aria-hidden', 'true');
    if (
      kind === 'video' &&
      /\.(mp4|webm|ogv)$/i.test(url.pathname) &&
      !host.ownerDocument.documentElement.hasAttribute('data-editing')
    ) {
      const play = part(grid, 'button', pt ? 'Reproduzir vídeo' : 'Play video');
      play.type = 'button';
      play.onclick = () => {
        const video = part(grid, 'video');
        video.controls = true;
        video.playsInline = true;
        video.src = href;
        play.replaceWith(video);
        video.play().catch(() => video.focus());
      };
    }
  } else
    for (const [label, value] of rows) {
      const item = part(grid, kind === 'accordion' ? 'details' : 'div');
      part(item, kind === 'accordion' ? 'summary' : 'b', label);
      part(item, 'span', value);
    }
  mountComparisons(host);
  mountWidget(host);
  return host;
}

// Both the detached Studio DOM and the published reader use this enhancement.
// Keep the transcript and its media readable when scripts are disabled.
function mountWidget(host) {
  const kind = host.dataset.kind;
  const doc = host.ownerDocument;
  if (
    !doc.defaultView ||
    !['carousel', 'terminal', 'layers'].includes(kind) ||
    host.querySelector(':scope > .story-controls')
  )
    return;
  const grid = host.querySelector(':scope > .story-items');
  if (!grid?.children.length) return;
  const rows = [...grid.children];
  const pt = doc.documentElement.lang.startsWith('pt');
  const reduced = () => doc.defaultView.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const tools = part(host, 'div');
  tools.className = 'story-controls';
  const control = (text, name) => {
    const button = part(tools, 'button', text);
    button.type = 'button';
    button.setAttribute('aria-label', name);
    return button;
  };
  if (kind === 'terminal') {
    grid.dir = 'ltr';
    const action = pt ? 'Repetir animação' : 'Replay animation';
    const replay = control('↻ ' + action, action);
    for (const [i, row] of rows.entries()) row.style.setProperty('--step', String(i));
    replay.onclick = () => {
      grid.classList.remove('story-replay');
      if (!reduced()) {
        void grid.offsetWidth;
        grid.classList.add('story-replay');
      }
    };
    grid.classList.add('story-replay');
    return;
  }
  const rtl = doc.documentElement.dir === 'rtl';
  const prev = control(rtl ? '→' : '←', pt ? 'Anterior' : 'Previous');
  const count = part(tools, 'output');
  count.setAttribute('aria-live', 'polite');
  const next = control(rtl ? '←' : '→', pt ? 'Próximo' : 'Next');
  let current = 0;
  const update = (index) => {
    current = (index + rows.length) % rows.length;
    count.textContent = current + 1 + ' / ' + rows.length;
  };
  if (kind === 'carousel') {
    grid.tabIndex = 0;
    grid.setAttribute('role', 'group');
    grid.setAttribute('aria-label', pt ? 'Carrossel de imagens' : 'Image carousel');
    const go = (step) => {
      update(current + step);
      grid.scrollTo({
        left: (rtl ? -1 : 1) * current * grid.clientWidth,
        behavior: reduced() ? 'instant' : 'smooth',
      });
    };
    prev.onclick = () => go(-1);
    next.onclick = () => go(1);
    grid.onkeydown = (e) => {
      if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
      e.preventDefault();
      go((e.key === 'ArrowRight' ? 1 : -1) * (rtl ? -1 : 1));
    };
    grid.onscroll = () => {
      if (grid.clientWidth) update(Math.round(Math.abs(grid.scrollLeft) / grid.clientWidth));
    };
    update(0);
    return;
  }
  const scene = part(host, 'div');
  scene.className = 'story-scene';
  scene.setAttribute('aria-hidden', 'true');
  grid.before(scene);
  const deck = part(scene, 'div');
  const tiles = rows.map((row, i) => {
    const tile = part(deck, 'div', row.querySelector('b').textContent);
    tile.style.setProperty('--layer', String(i - (rows.length - 1) / 2));
    return tile;
  });
  const show = (index) => {
    update(index);
    rows.forEach((row, i) => {
      row.hidden = i !== current;
      tiles[i].classList.toggle('selected', i === current);
    });
  };
  grid.setAttribute('aria-live', 'polite');
  prev.onclick = () => show(current - 1);
  next.onclick = () => show(current + 1);
  scene.onpointermove = (event) => {
    if (reduced()) return;
    const box = scene.getBoundingClientRect();
    scene.style.setProperty('--turn', ((event.clientX - box.left) / box.width) * 36 - 18 + 'deg');
  };
  scene.onpointerleave = scene.onpointerup = () => scene.style.removeProperty('--turn');
  show(0);
}

function mountComparisons(scope) {
  for (const slider of scope.querySelectorAll('.story-block[data-kind=compare] > input')) {
    slider.oninput = () => slider.parentElement.style.setProperty('--reveal', slider.value + '%');
  }
}

// Only bounded literal settings may cross from a Studio block into a lab.
const labValues = {
  MotionLab: ['duration', 100, 1800, 50],
  ButtonLab: ['radius', 0, 40, 1],
  GridLab: ['columns', 2, 6, 1],
};
export function studioLab(node) {
  if (
    node.type !== 'mdxJsxFlowElement' ||
    node.children.length ||
    !Object.hasOwn(labValues, node.name)
  )
    return null;
  const [field, min, max, step] = labValues[node.name];
  const settings = {};
  for (const attr of node.attributes) {
    if (attr.type !== 'mdxJsxAttribute' || typeof attr.value !== 'string') return null;
    const { name, value } = attr;
    if (name === field && settings.value === undefined && /^(0|[1-9][0-9]{0,3})$/.test(value)) {
      const n = Number(value);
      if (n < min || n > max || (n - min) % step) return null;
      settings.value = n;
    } else if (
      node.name === 'MotionLab' &&
      name === 'easing' &&
      !settings.easing &&
      ['linear', 'ease-in', 'ease-out', 'ease-in-out'].includes(value)
    )
      settings.easing = value;
    else if (
      node.name === 'MotionLab' &&
      name === 'accent' &&
      !settings.accent &&
      /^#[a-f0-9]{6}$/i.test(value)
    )
      settings.accent = value;
    else return null;
  }
  return labs[node.name](settings);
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
  const block = readPortfolio(node);
  if (block) return renderPortfolio(add('section'), block, env);
  const config = readPreview(node);
  if (config) {
    const host = add('div');
    if (doc.defaultView) mountPreview(host, config, env.origin);
    else host.dataset.pendingPreview = JSON.stringify(config);
    return host;
  }
  const lab = studioLab(node);
  if (lab) {
    const template = doc.createElement('template');
    template.innerHTML = renderToString(lab);
    return parent.appendChild(template.content.firstElementChild);
  }
  if (node.type === 'mdxJsxFlowElement' && !node.attributes?.length && node.name === 'Callout')
    tag = 'div';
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
    highlight(code, node.value, node.lang);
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

export function highlight(code, value, language) {
  code.textContent = value;
  if (!language || value.length > 40000 || !hljs.getLanguage(language)) return;
  // Only escaped token markup from the bundled highlighter is used.
  code.innerHTML = hljs.highlight(value, { language, ignoreIllegals: true }).value;
}
export function renderBody(container, entry, origin = '') {
  container.replaceChildren();
  for (const { node, raw } of parse(entry.body, !entry.mdx))
    renderNode(container, node, { raw, origin, media: entry.media });
  updateContents(container);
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
