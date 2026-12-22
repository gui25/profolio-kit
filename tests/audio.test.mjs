import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createSound } from '../src/visual/audio.ts';

/** @param {import("node:test").TestContext} t */
function audioFixture(t) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const original = Object.getOwnPropertyDescriptor(globalThis, 'AudioContext');
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'AudioContext', original);
    else Reflect.deleteProperty(globalThis, 'AudioContext');
  });

  const buffers = /** @type {Float32Array[][]} */ ([]);
  const starts = /** @type {number[]} */ ([]);
  let time = 0;
  let stops = 0;
  let suspensions = 0;
  let resume = () => {};
  class AudioContextStub {
    state = 'running';
    get currentTime() {
      return time;
    }
    /** @param {number} channels @param {number} length @param {number} rate */
    createBuffer(channels, length, rate) {
      assert.equal(channels, 2);
      assert.equal(length / rate, 32);
      const data = [new Float32Array(length), new Float32Array(length)];
      buffers.push(data);
      return { getChannelData: (/** @type {number} */ index) => data[index] };
    }
    createGain() {
      return {
        gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {} },
        connect() {},
      };
    }
    createBufferSource() {
      return {
        loop: false,
        connect: (/** @type {object} */ node) => node,
        /** @param {number} now @param {number} offset */
        start(now, offset) {
          assert.ok(this.loop);
          assert.equal(now, time);
          starts.push(offset);
        },
        stop() {
          stops++;
        },
      };
    }
    resume() {
      return new Promise((resolve) => {
        resume = () => resolve(undefined);
      });
    }
    suspend() {
      suspensions++;
      return Promise.resolve();
    }
  }
  Object.defineProperty(globalThis, 'AudioContext', {
    configurable: true,
    value: AudioContextStub,
  });

  const sound = createSound();
  return {
    sound,
    buffers,
    starts,
    resume: () => resume(),
    async start() {
      const pending = sound.play();
      resume();
      await pending;
    },
    advance: (/** @type {number} */ seconds) => {
      time += seconds;
    },
    stops: () => stops,
    suspensions: () => suspensions,
  };
}

test('muting during a pending resume cannot turn sound back on', async (t) => {
  const { sound, starts, resume, suspensions } = audioFixture(t);
  const pending = sound.play();
  sound.mute();
  resume();
  await pending;
  assert.equal(sound.playing, false);
  assert.deepEqual(starts, []);
  t.mock.timers.tick(500);
  assert.equal(suspensions(), 1);
});

test('pause retains the cursor and replay cancels any pending suspension', async (t) => {
  const { sound, start, starts, advance, resume, suspensions, buffers } = audioFixture(t);
  await start();
  advance(35.5);
  sound.mute();
  advance(5);
  assert.equal(sound.position, 3.5);
  const second = sound.play();
  t.mock.timers.tick(500);
  resume();
  await second;
  assert.equal(sound.playing, true);
  assert.deepEqual(starts, [0, 3.5]);
  assert.equal(suspensions(), 0);
  assert.equal(buffers.length, 1);
});

test('seeking wraps in both directions without starting a paused track', async (t) => {
  const { sound, start, starts, advance, stops } = audioFixture(t);
  sound.tune(1);
  sound.seek(-0.25);
  assert.equal(sound.position, 31.75);
  assert.deepEqual(starts, []);
  await start();
  advance(1);
  assert.equal(sound.position, 0.75);
  sound.seek(35);
  sound.seek(Number.NaN);
  assert.equal(sound.position, 3);
  assert.equal(stops(), 1);
  assert.deepEqual(starts, [31.75, 3]);
  sound.tune(1);
  assert.equal(sound.position, 3);
  sound.tune(2);
  assert.equal(sound.position, 0);
  assert.equal(stops(), 2);
  assert.equal(sound.playing, true);
  sound.mute();
});

test('all three stereo loops are distinct, audible, quiet, and continuous across the seam', async (t) => {
  const { sound, start, buffers } = audioFixture(t);
  const signatures = new Set();
  for (let index = 0; index < 3; index++) {
    sound.tune(index);
    await start();
    sound.mute();
    for (const samples of buffers[index]) {
      let peak = 0;
      let power = 0;
      for (const sample of samples) {
        peak = Math.max(peak, Math.abs(sample));
        power += sample * sample;
      }
      const rms = Math.sqrt(power / samples.length);
      assert.ok(peak < 0.2);
      assert.ok(rms > 0.015 && rms < 0.05);
      assert.ok(Math.abs(samples[0] - samples[samples.length - 1]) < 0.012);
      signatures.add(samples.slice(0, 32).join(','));
    }
  }
  assert.equal(signatures.size, 6);
});
