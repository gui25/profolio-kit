import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fingerprint, reconcile } from './sync.js';
test('published refresh preserves divergent, legacy and unacknowledged local drafts', async () => {
  const a = await fingerprint({ title: 'Início' }),
    b = await fingerprint({ title: 'Local' }),
    c = await fingerprint({ title: 'Online' });
  assert.equal(reconcile(a, a, b), 'pull');
  assert.equal(reconcile(a, b, b), 'equal');
  assert.equal(reconcile(a, b, a), 'local');
  assert.equal(reconcile(a, b, c), 'conflict');
  assert.equal(reconcile(null, b, c), 'conflict');
});
