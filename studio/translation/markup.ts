import { createProcessor } from '@mdx-js/mdx';
import remarkGfm from 'remark-gfm';
import { visit } from 'unist-util-visit';
import type { Root } from 'mdast';
import { renderMdx } from '../../src/publishing/mdx.ts';
import type { Translate } from './engine.ts';

const parser = createProcessor({ format: 'mdx', remarkPlugins: [remarkGfm] });
/** Keep translated punctuation as text. In particular, never accept generated JSX or Markdown URLs. */
function literal(value: string) {
  return value
    .replace(/[&\\<>{}`*_~[\]|!#$]/g, (c) => '&#' + c.charCodeAt(0) + ';')
    .replace(
      /^([+-]|\d+\.)(?=\s)/,
      (s) => s.slice(0, -1) + '&#' + s.charCodeAt(s.length - 1) + ';',
    );
}
function structure(tree: Root) {
  const parts: unknown[] = [];
  visit(tree, (n) => {
    parts.push([
      n.type,
      'url' in n ? n.url : null,
      'name' in n ? n.name : null,
      'identifier' in n ? n.identifier : null,
      n.type === 'code' || n.type === 'inlineCode' ? n.value : null,
    ]);
  });
  return JSON.stringify(parts);
}
export async function translateMdx(source: string, translate: Translate, signal: AbortSignal) {
  if (!source.trim()) return source;
  const root = parser.parse(source);
  const ranges: { start: number; end: number; text: string }[] = [];
  visit(root, (node, _index, parent) => {
    if (!node.position) return;
    const start = node.position.start.offset!,
      end = node.position.end.offset!;
    const raw = source.slice(start, end);
    if (node.type === 'text') {
      if (parent?.type === 'link' && parent.url === node.value) return;
      if (parent?.type === 'linkReference' && parent.referenceType !== 'full') return;
      // Ranges spanning lines can include blockquote prefixes or list indentation.
      if (/[\r\n]/.test(raw)) {
        let cursor = start;
        for (const line of raw.split(/(\r?\n)/)) {
          const prefix = line.match(/^(?:[ \t]*>[ \t]?)+/)?.[0] ?? '';
          if (line.trim())
            ranges.push({
              start: cursor + prefix.length,
              end: cursor + line.length,
              text: line.slice(prefix.length),
            });
          cursor += line.length;
        }
      } else ranges.push({ start, end, text: node.value });
    } else if (
      (node.type === 'image' || node.type === 'imageReference') &&
      node.alt &&
      raw.startsWith('![' + node.alt + ']') &&
      (node.type === 'image' || node.referenceType === 'full')
    ) {
      ranges.push({ start: start + 2, end: start + 2 + node.alt.length, text: node.alt });
    }
  });
  const parts: string[] = [];
  let cursor = 0;
  for (const { start, end, text } of ranges) {
    signal.throwIfAborted();
    const value = await translate(text);
    parts.push(
      source.slice(cursor, start),
      value === text ? source.slice(start, end) : literal(value),
    );
    cursor = end;
  }
  const result = parts.join('') + source.slice(cursor);
  if (structure(root) !== structure(parser.parse(result))) throw Error('translationError');
  await renderMdx(result);
  return result;
}
