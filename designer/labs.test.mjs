import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse, joinBlocks, readPreview, previewNode } from '../sync/rich.js';
import { articleBody } from '../sync/article-body.js';
const render = (body) => articleBody({ body, lang: 'pt-BR', mdx: true });
test('Studio lab settings round trip to interactive HTML through literal MDX', () => {
  const [motion, grid, button] = parse('<MotionLab />\n\n<GridLab />\n\n<ButtonLab />');
  for (const [block, options] of [
    [motion, { duration: '850', easing: 'ease-out', accent: '#00aa44' }],
    [grid, { columns: '6' }],
    [button, { radius: '0' }],
  ]) {
    delete block.raw;
    block.node.attributes = Object.entries(options).map(([name, value]) => ({
      type: 'mdxJsxAttribute',
      name,
      value,
    }));
  }
  const body = joinBlocks([motion, grid, button]);
  assert.equal(joinBlocks(parse(body)), body);
  const html = render(body);
  assert.match(html, /data-easing="ease-out"/);
  assert.match(html, /#00aa44/);
  assert.match(html, />850ms</);
  assert.match(html, />6<\/output>/);
  assert.match(html, />0px</);
});
test('Unsupported lab attributes never become interactive markup', () => {
  for (const example of [
    '<MotionLab duration="851" />',
    '<MotionLab duration="800" duration="450" />',
    '<MotionLab duration={800} />',
    '<MotionLab accent="url(external)" />',
    '<MotionLab easing="inherit" />',
    '<GridLab columns="1" />',
    '<ButtonLab radius="120" />',
    '<MotionLab onClick="alert()" />',
  ]) {
    assert.doesNotMatch(render(example), /data-lab=/, example);
  }
});
test('Web Audio accent, title and text round trip without changing other blocks', () => {
  const settings = { accent: '#ff00cd', artist: 'Árvore', track1: 'Azul', track3: 'Teste' };
  const body = joinBlocks([
    { node: previewNode('web-audio', 'Player', settings) },
    ...parse('<MotionLab />'),
  ]);
  const [player, lab] = parse(body);
  assert.deepEqual(readPreview(player.node), {
    type: 'web-audio',
    title: 'Player',
    state: settings,
  });
  assert.equal(lab.node.name, 'MotionLab');
  assert.equal(readPreview(previewNode('web-audio', '', { accent: 'url(example)' })), null);
});
