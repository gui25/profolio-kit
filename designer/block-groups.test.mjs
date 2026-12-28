import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse, joinBlocks, blockUnits } from '../sync/rich.js';
import { articleBody } from '../sync/article-body.js';
const content = '## Section\n\nBody **with** formatting\n\n<GridLab />';
const grouped = '<StudioGroup>\n\n' + content + '\n\n</StudioGroup>';
test('Persistent block groups round-trip without changing published HTML', () => {
  const blocks = parse(grouped);
  assert.deepEqual(
    blockUnits(blocks).map((u) => u.length),
    [3],
  );
  assert.equal(joinBlocks(blocks), grouped);
  const render = (body) => articleBody({ body, mdx: true, lang: 'en' });
  assert.equal(render(grouped), render(content));
  assert.deepEqual(
    blockUnits(parse(grouped + '\n\n' + grouped)).map((u) => u.length),
    [3, 3],
  );
  for (const block of blocks) delete block.group;
  assert.equal(joinBlocks(blocks), content);
});
test('Group markup in plain text, a code sample or an attributed tag is not interpreted', () => {
  for (const blocks of [
    parse(grouped, true),
    parse('```mdx\n' + grouped + '\n```'),
    parse(grouped.replace('Group>', 'Group flag>')),
  ])
    assert.equal(
      blocks.some((b) => b.group),
      false,
    );
});
