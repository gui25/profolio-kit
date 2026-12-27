import { h, Fragment } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { labs } from '../src/publishing/labs.ts';
import { blockKinds, parse, previewTypes, readPortfolio, readPreview, safeTarget } from './rich.js';

// Render the Studio syntax tree as data. Published MDX never enters an evaluator,
// and the only components we call are built-in labs with no user-supplied props.
export function articleBody(entry) {
  const source = entry.body || '';
  const blocks = parse(source, !entry.mdx);
  const language = entry.lang?.startsWith('pt') ? 1 : 0;
  const headings = blocks.filter(({ node }) => node.type === 'heading' && node.depth <= 4);
  const anchors = new Map(headings.map(({ node }, i) => [node, 'story-heading-' + (i + 1)]));

  // Repeated references to one attachment must not inflate the response past the
  // function limit. Larger galleries retain captions until the reader mounts.
  let remaining = 3_000_000;
  function image(url, alt = '') {
    if (!safeTarget(url, true)) return alt;
    const attached = entry.media?.[url];
    let src = url;
    if (url.startsWith('/media/studio-')) {
      if (
        !attached ||
        attached.length > remaining ||
        !/^data:image\/(webp|jpeg|png);base64,[a-zA-Z0-9+/]+={0,2}$/.test(attached)
      )
        return alt;
      remaining -= attached.length;
      src = attached;
    }
    return h('img', { src, alt, loading: 'lazy', referrerpolicy: 'no-referrer' });
  }

  function literal(node) {
    const pos = node.position;
    return pos ? source.slice(pos.start.offset, pos.end.offset) : node.value || '';
  }

  function text(node) {
    return node.children?.map(text).join('') ?? node.alt ?? node.value ?? '';
  }

  let hasContents = false;
  function portfolio({ kind, title, rows }) {
    const label = title || blockKinds[kind][language];
    let items;
    if (kind === 'toc') {
      if (hasContents || !headings.length) return null;
      hasContents = true;
      items = h(
        'nav',
        { class: 'story-items', 'aria-label': label },
        headings.map(({ node }) =>
          h(
            'a',
            { href: '#' + anchors.get(node), 'data-depth': 'h' + Math.max(2, node.depth) },
            text(node),
          ),
        ),
      );
    } else {
      items = h(
        'div',
        { class: 'story-items' },
        rows.map(([key, value]) => {
          switch (kind) {
            case 'gallery':
            case 'compare':
              return h('figure', null, image(value, key), key && h('figcaption', null, key));
            case 'demo':
            case 'figma':
            case 'github':
            case 'video':
              return h('a', { href: value, rel: 'noopener noreferrer' }, key || label);
            case 'accordion':
              return h('details', null, h('summary', null, key), h('span', null, value));
            default:
              return h('div', null, h('b', null, key), h('span', null, value));
          }
        }),
      );
    }
    // A static comparison displays both images side by side before its slider mounts.
    return h(
      'section',
      { class: 'story-block', 'data-kind': kind === 'compare' ? 'gallery' : kind },
      (title || kind === 'toc') && h('strong', null, label),
      items,
    );
  }

  const tags = {
    paragraph: 'p',
    emphasis: 'em',
    strong: 'strong',
    delete: 'del',
    blockquote: 'blockquote',
    break: 'br',
    thematicBreak: 'hr',
  };
  function render(node) {
    const children = () => node.children?.map(render);
    if (Object.hasOwn(tags, node.type)) return h(tags[node.type], null, children());
    switch (node.type) {
      case 'text':
        return node.value;
      case 'heading':
        return h('h' + Math.max(2, node.depth), { id: anchors.get(node) }, children());
      case 'inlineCode':
        return h('code', null, node.value);
      case 'code':
        return h(
          'pre',
          { dir: 'ltr' },
          h('code', { translate: 'no', 'data-language': node.lang }, node.value),
        );
      case 'image':
        return image(node.url, node.alt);
      case 'link':
        return safeTarget(node.url)
          ? h('a', { href: node.url, rel: 'noopener noreferrer' }, children())
          : children();
      case 'list':
        return node.ordered
          ? h('ol', { start: node.start }, children())
          : h('ul', null, children());
      case 'listItem':
        return h(
          'li',
          null,
          typeof node.checked === 'boolean' &&
            h('input', { type: 'checkbox', checked: node.checked, disabled: true }),
          children(),
        );
      case 'table': {
        const row = (r, tag) =>
          h(
            'tr',
            null,
            r.children.map((cell) => h(tag, null, cell.children.map(render))),
          );
        return h(
          'table',
          null,
          h('thead', null, row(node.children[0], 'th')),
          h(
            'tbody',
            null,
            node.children.slice(1).map((r) => row(r, 'td')),
          ),
        );
      }
      case 'mdxJsxFlowElement': {
        const block = readPortfolio(node);
        if (block) return portfolio(block);
        const preview = readPreview(node);
        if (preview) return h('p', null, preview.title || previewTypes[preview.type][language]);
        if (!node.attributes.length) {
          if (node.name === 'Callout')
            return h('div', { class: 'callout', role: 'note' }, children());
          if (Object.hasOwn(labs, node.name)) return labs[node.name]();
        }
        break;
      }
    }
    return h('code', null, literal(node));
  }
  try {
    return renderToString(
      h(
        Fragment,
        null,
        blocks.map(({ node }) => render(node)),
      ),
    );
  } catch {
    // Very deep or malformed trees still yield a readable, escaped document.
    return renderToString(h('p', null, source));
  }
}
