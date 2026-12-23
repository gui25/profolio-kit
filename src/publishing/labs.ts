import { h } from 'preact';

/** Each lab emits ordinary HTML. The tiny client module adds behavior without hydration. */
function lab(
  kind: 'grid' | 'button' | 'motion',
  label: string,
  min: number,
  max: number,
  value: number,
  step: number,
  unit: string,
) {
  const stage =
    kind === 'grid'
      ? Array.from({ length: 12 }, () => h('i', {}))
      : h('span', {}, kind === 'button' ? 'Aa' : null);
  return h(
    'div',
    { 'data-lab': kind, class: 'lab', dir: 'ltr' },
    h('div', { class: 'lab-canvas', 'aria-hidden': true }, stage),
    h(
      'label',
      {},
      h('span', {}, label),
      h('input', { type: 'range', min, max, step, value, 'data-unit': unit, 'aria-label': label }),
      h('output', {}, value + unit),
    ),
  );
}
export const labs = {
  GridLab: () => lab('grid', 'grid-template-columns', 2, 6, 4, 1, ''),
  ButtonLab: () => lab('button', 'border-radius', 0, 40, 14, 1, 'px'),
  MotionLab: () => lab('motion', 'duration', 100, 1800, 600, 50, 'ms'),
};
