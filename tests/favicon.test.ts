import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const pngSignature = Buffer.from('89504e470d0a1a0a', 'hex');

function assertPng(data: Buffer, size: number) {
  assert.deepEqual(data.subarray(0, 8), pngSignature, 'Missing PNG signature');
  assert.equal(data.readUInt32BE(8), 13, 'Invalid IHDR size');
  assert.equal(data.toString('ascii', 12, 16), 'IHDR');
  assert.equal(data.readUInt32BE(16), size, 'Unexpected PNG width');
  assert.equal(data.readUInt32BE(20), size, 'Unexpected PNG height');

  let imageBytes = 0;
  // Each chunk has a length, type, payload and CRC. The first one is IHDR.
  for (let offset = 33; offset + 12 <= data.length; ) {
    const length = data.readUInt32BE(offset);
    const type = data.toString('ascii', offset + 4, offset + 8);
    offset += 12 + length;
    assert.ok(offset <= data.length, 'Truncated PNG chunk: ' + type);
    if (type === 'IDAT') imageBytes += length;
    if (type === 'IEND') {
      assert.equal(length, 0);
      assert.ok(imageBytes > 0, 'PNG contains no image data');
      return;
    }
  }
  assert.fail('PNG is missing its IEND chunk');
}

function assertBitmap(data: Buffer, size: number) {
  // An ICO embeds a DIB without the BMP file header. Its height counts both masks.
  const headerSize = data.readUInt32LE(0);
  assert.ok(headerSize >= 40, 'Expected a BITMAPINFOHEADER or later');
  assert.equal(data.readInt32LE(4), size);
  assert.equal(Math.abs(data.readInt32LE(8)), size * 2);
  assert.equal(data.readUInt16LE(12), 1, 'Expected one bitmap plane');
  assert.equal(data.readUInt16LE(14), 32, 'Expected a 32-bit bitmap');
  const pixels = data.subarray(headerSize, headerSize + size * size * 4);
  assert.equal(pixels.length, size * size * 4, 'Truncated bitmap pixels');
  assert.ok(
    pixels.some((byte) => byte !== 0),
    'Empty bitmap',
  );
}

test('favicon.ico includes 16, 32 and 48 pixel images with distinct 32-bit payloads', () => {
  const ico = readFileSync('dist/favicon.ico');
  assert.equal(ico.readUInt16LE(0), 0, 'Invalid ICO reserved field');
  assert.equal(ico.readUInt16LE(2), 1, 'Expected ICO type 1');
  const count = ico.readUInt16LE(4);
  const directoryEnd = 6 + count * 16;
  assert.ok(count >= 3 && directoryEnd <= ico.length, 'Invalid icon directory');

  const entries = Array.from({ length: count }, (_, i) => {
    const entry = 6 + i * 16;
    const size = ico[entry] || 256;
    assert.equal(ico[entry + 1] || 256, size, 'Icon must be square');
    assert.equal(ico.readUInt16LE(entry + 6), 32, 'Expected 32 bits per pixel');
    const length = ico.readUInt32LE(entry + 8);
    const start = ico.readUInt32LE(entry + 12);
    return { size, start, end: start + length };
  });

  for (const expected of [16, 32, 48]) {
    assert.ok(
      entries.some(({ size }) => size === expected),
      'Missing icon size ' + expected,
    );
  }

  let previousEnd = directoryEnd;
  for (const { size, start, end } of entries.sort((a, b) => a.start - b.start)) {
    assert.ok(start >= previousEnd, 'Image overlaps the directory or another image');
    assert.ok(end > start && end <= ico.length, 'Invalid image length or offset');
    const data = ico.subarray(start, end);
    if (data.subarray(0, 8).equals(pngSignature)) assertPng(data, size);
    else assertBitmap(data, size);
    previousEnd = end;
  }
});

for (const [file, size] of [
  ['apple-touch-icon.png', 180],
  ['icon-192.png', 192],
  ['icon-512.png', 512],
] as const) {
  test(file + ' contains a square PNG at the intended resolution', () => {
    assertPng(readFileSync('dist/' + file), size);
  });
}
