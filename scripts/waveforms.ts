import { framesPerChannel, renderScore } from '../src/visual/audio.ts';
import { tracks } from '../src/visual/tracks.ts';

/** Draw the RMS energy of each time window without shipping audio files. */
export function waveform(left: Float32Array, right: Float32Array) {
  const count = 48;
  const levels = Array.from({ length: count }, (_, bar) => {
    const start = Math.floor((bar * left.length) / count);
    const end = Math.floor(((bar + 1) * left.length) / count);
    let sum = 0;
    for (let i = start; i < end; i++) sum += left[i] ** 2 + right[i] ** 2;
    return Math.sqrt(sum / (2 * (end - start)));
  });
  const peak = Math.max(...levels) || 1;
  return levels
    .map((level, i) => {
      const radius = 2 + 19 * (level / peak) ** 2;
      return `M${2.5 + 5 * i} ${(24 - radius).toFixed(1)}V${(24 + radius).toFixed(1)}`;
    })
    .join('');
}

export async function buildWaveforms() {
  const left = new Float32Array(framesPerChannel);
  const right = new Float32Array(framesPerChannel);
  const paths: string[] = [];
  for (const index of tracks.keys()) {
    await renderScore([left.fill(0), right.fill(0)], index);
    paths.push(waveform(left, right));
  }
  return paths;
}
