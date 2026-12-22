import type { Site } from '../../../src/site/schema.ts';
export type History = { past: Site[]; current: Site; future: Site[]; group: string; time: number };
export function begin(current: Site): History {
  return { past: [], current, future: [], group: '', time: 0 };
}
export function record(
  history: History,
  recipe: (draft: Site) => void,
  group = '',
  time = Date.now(),
): History {
  const current = structuredClone(history.current);
  recipe(current);
  const same = group && group === history.group && time - history.time < 900;
  return {
    current,
    past: same ? history.past : [...history.past.slice(-39), history.current],
    future: [],
    group,
    time,
  };
}
export function step(history: History, undo: boolean): History {
  const { past, current, future } = history;
  const target = (undo ? past : future).at(-1);
  if (!target) return history;
  return {
    current: target,
    group: '',
    time: 0,
    past: undo ? past.slice(0, -1) : [...past, current],
    future: undo ? [...future, current] : future.slice(0, -1),
  };
}
