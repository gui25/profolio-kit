import { createProcessor, evaluate, type EvaluateOptions } from '@mdx-js/mdx';
import { h, type ComponentChildren } from 'preact';
import { Fragment, jsx, jsxs } from 'preact/jsx-runtime';
import { renderToString } from 'preact-render-to-string';
import remarkGfm from 'remark-gfm';
import { visit } from 'unist-util-visit';
import type { Root } from 'mdast';
import hljs from 'highlight.js/lib/common';
import { localImage } from './content.ts';

/** Each lab emits ordinary HTML. The tiny client module adds behavior without hydration. */
function lab(
  kind: 'grid' | 'button' | 'motion',
  label: string,
  min: number,
  max: number,
  value: number,
  step: number,
  unit: string,
) {
  const stage =
    kind === 'grid'
      ? Array.from({ length: 12 }, () => h('i', {}))
      : h('span', {}, kind === 'button' ? 'Aa' : null);
  return h(
    'div',
    { 'data-lab': kind, class: 'lab', dir: 'ltr' },
    h('div', { class: 'lab-canvas', 'aria-hidden': true }, stage),
    h(
      'label',
      {},
      h('span', {}, label),
      h('input', { type: 'range', min, max, step, value, 'data-unit': unit, 'aria-label': label }),
      h('output', {}, value + unit),
    ),
  );
}
const registry = {
  GridLab: () => lab('grid', 'grid-template-columns', 2, 6, 4, 1, ''),
  ButtonLab: () => lab('button', 'border-radius', 0, 40, 14, 1, 'px'),
  MotionLab: () => lab('motion', 'duration', 100, 1800, 600, 50, 'ms'),
  Callout: ({ children }: { children?: ComponentChildren }) =>
    h('div', { class: 'callout', role: 'note' }, children),
};
const components = {
  ...registry,
  code: ({ className, children }: { className?: string; children?: string }) => {
    const language = className?.replace(/^language-/, '');
    if (!language || !hljs.getLanguage(language)) return h('code', {}, children);
    const { value } = hljs.highlight(String(children ?? ''), { language, ignoreIllegals: true });
    // Highlight.js escapes the input before adding its own token spans.
    return h('code', {
      class: 'hljs',
      'data-language': language,
      dangerouslySetInnerHTML: { __html: value },
    });
  },
  img: ({ src, alt }: { src: string; alt?: string }) =>
    h('img', { src, alt: alt ?? '', loading: 'lazy', decoding: 'async' }),
};

/** Validate MDX before compilation. Only registered components and Markdown are executable. */
function checkMarkup() {
  return (root: Root) => {
    visit(root, (node) => {
      const line = node.position?.start.line ?? 1;
      function fail(reason: string): never {
        throw new Error('MDX · ' + line + ' · ' + reason);
      }
      switch (node.type) {
        case 'mdxjsEsm':
        case 'mdxFlowExpression':
        case 'mdxTextExpression':
        case 'html':
          fail('Use Markdown, registered components or fenced code.');
          break;
        case 'mdxJsxFlowElement':
        case 'mdxJsxTextElement':
          if (
            node.type !== 'mdxJsxFlowElement' ||
            !node.name ||
            !Object.hasOwn(registry, node.name) ||
            node.attributes.length
          )
            fail('Expected GridLab, ButtonLab, MotionLab or Callout on a separate line.');
          break;
        case 'heading':
          if (node.depth === 1) fail('The title is already an H1. Use ## for a section.');
          break;
        case 'image':
        case 'definition':
        case 'link': {
          const target = node.url;
          if (
            localImage.test(target) ||
            (/^https:\/\/[^\s\\]+$/iu.test(target) && URL.canParse(target))
          )
            break;
          if (node.type !== 'image' && /^(?:mailto:|#|\/(?!\/))[^\\\s]+$/iu.test(target)) break;
          fail('Invalid URL.');
          break;
        }
      }
    });
  };
}
const runtime = { jsx, jsxs, Fragment } as Pick<EvaluateOptions, 'jsx' | 'jsxs' | 'Fragment'>;
export async function renderMdx(body: string) {
  const module = await evaluate(body, {
    ...runtime,
    format: 'mdx',
    remarkPlugins: [remarkGfm, checkMarkup],
  });
  return renderToString(module.default({ components }));
}

/** Split on syntax nodes, preserving blank lines inside JSX and fenced code. */
export function splitBlocks(body: string) {
  const tree = createProcessor({ format: 'mdx', remarkPlugins: [remarkGfm] }).parse(body);
  return tree.children.map((node) =>
    body.slice(node.position!.start.offset, node.position!.end.offset),
  );
}
