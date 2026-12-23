import { createProcessor, evaluate, type EvaluateOptions } from '@mdx-js/mdx';
import { h, type ComponentChildren } from 'preact';
import { Fragment, jsx, jsxs } from 'preact/jsx-runtime';
import { renderToString } from 'preact-render-to-string';
import remarkGfm from 'remark-gfm';
import { visit } from 'unist-util-visit';
import type { Root } from 'mdast';
import hljs from 'highlight.js/lib/common';
import { localImage } from './content.ts';

import { labs } from './labs.ts';

const registry = {
  ...labs,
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
