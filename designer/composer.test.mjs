import assert from 'node:assert/strict';
import { test } from 'node:test';
import { joinBlocks, paragraph, parse, splitListItem } from '../sync/rich.js';

test('Enter at the start of a task keeps its check state and the next item in place', () => {
  const blocks = parse('- [x] First\n- [ ] Second');
  const node = blocks[0].node.children[0].children[0];
  const tail = paragraph('First');
  node.children = [];
  const result = splitListItem(blocks, 0, node, tail);
  assert.equal(result.itemIndex, 1);
  const items = blocks[0].node.children;
  assert.deepEqual(
    items.map((item) => item.checked),
    [false, true, false],
  );
  assert.equal(items[1].children[0], tail);
  assert.equal(items[2].children[0].children[0].value, 'Second');
  assert.equal(blocks[0].raw, undefined);
});

test('Leaving a blank item in the middle preserves subsequent numbering and nested content', () => {
  const blocks = parse('3. First\n4. Erase\n5. Last\n   - Nested');
  const node = blocks[0].node.children[1].children[0];
  node.children = [];
  const result = splitListItem(blocks, 0, node, paragraph());
  assert.equal(result.block, blocks[1]);
  assert.equal(blocks[2].node.start, 4);
  result.block.node = paragraph('Break');
  assert.match(joinBlocks(blocks), /^3\. First\n\nBreak\n\n4\. Last\n\s+- Nested$/);
});

test('A split keeps any nested sublist underneath the new line', () => {
  const blocks = parse('- AB\n  - Nested\n- End');
  const head = blocks[0].node.children[0].children[0];
  head.children = paragraph('A').children;
  splitListItem(blocks, 0, head, paragraph('B'));
  assert.match(joinBlocks(blocks), /^- A\n- B\n  - Nested\n- End$/);
});
