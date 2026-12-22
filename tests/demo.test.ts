import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadSite } from '../src/site/storage.ts';
import { readEntries, selectEntries } from '../src/publishing/content.ts';
const { site } = await loadSite();
const visible =
  !site.hidden.includes('player') &&
  !site.hidden.includes('portfolio') &&
  selectEntries(await readEntries(), 'en', 'portfolio').some((entry) => entry.status === 'sample');
import { jump } from '../src/visual/assembly.ts';
import { duration, formatTime, tracks } from '../src/visual/tracks.ts';
import { buildWaveforms, waveform } from '../scripts/waveforms.ts';

test('the play button traces two diminishing arcs and settles at the interactive position', () => {
  const frames = jump();
  const positions = frames.map((frame) =>
    String(frame.translate).split(' ').map(Number.parseFloat),
  );
  const heights = positions.map(([, y]) => -y);
  const peaks = heights.filter((height, i) => heights[i - 1] < height && height > heights[i + 1]);
  assert.equal(peaks.length, 2);
  assert.ok(peaks[0] > peaks[1] && peaks[1] > 0);
  assert.ok(positions.every(([x, y, z]) => x >= 0 && y <= 1e-9 && z >= 0));
  assert.equal(frames[0].offset, 0);
  assert.equal(frames.at(-1)?.offset, 1);
  assert.ok(positions.at(-1)?.every((value) => Math.abs(value) < 1e-9));
  assert.equal(frames.at(-1)?.scale, '1 1');
});

test('waveforms in the shipped player correspond to the rendered stereo tracks', async () => {
  const html = readFileSync('dist/index.html', 'utf8');
  const traces = await buildWaveforms();
  assert.equal(new Set(traces).size, tracks.length);
  for (const [index, path] of traces.entries()) {
    assert.equal(path.split('M').length - 1, 48);
    assert.doesNotMatch(path, /NaN|Infinity/);
    assert.equal(html.includes(`id="wave-${index}" d="${path}"`), visible);
  }
});

test('waveform energy is symmetric across channels and stable during silence', () => {
  const silence = new Float32Array(960);
  const pulse = silence.slice();
  pulse.fill(1, 0, 20);
  assert.equal(waveform(pulse, silence), waveform(silence, pulse));
  assert.match(waveform(pulse, silence), /^M2\.5 3\.0V45\.0M7\.5 22\.0V26\.0/);
  assert.doesNotMatch(waveform(silence, silence), /NaN|Infinity/);
});

test('remaining time is clamped, rounded and padded across minute boundaries', () => {
  assert.equal(formatTime(duration), '0:32');
  assert.equal(formatTime(-0.1), '0:00');
  assert.equal(formatTime(0.01), '0:01');
  assert.equal(formatTime(59.1), '1:00');
});

test('source viewer shows the exact TypeScript inputs used for the demo', () => {
  const html = readFileSync('dist/index.html', 'utf8');
  const files = Array.from(html.matchAll(/data-file="(\w+)"/g), (match) => match[1]);
  assert.deepEqual(files, visible ? ['player', 'assembly', 'audio'] : []);
  for (const name of files)
    assert.deepEqual(
      readFileSync('dist/code/' + name + '.txt'),
      readFileSync('src/visual/' + name + '.ts'),
    );
});
