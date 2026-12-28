import { h } from 'preact';

type LabSettings = { value?: number; easing?: string; accent?: string };

/** Each lab emits ordinary HTML. The tiny client module adds behavior without hydration. */
function lab(
  kind: 'grid' | 'button' | 'motion',
  label: string,
  min: number,
  max: number,
  value: number,
  step: number,
  unit: string,
  settings: LabSettings,
) {
  value = settings.value ?? value;
  const color = kind === 'motion' && settings.accent ? { background: settings.accent } : undefined;
  const stage =
    kind === 'grid'
      ? Array.from({ length: 12 }, () => h('i', {}))
      : h('span', { style: color }, kind === 'button' ? 'Aa' : null);
  return h(
    'div',
    { 'data-lab': kind, 'data-easing': settings.easing, class: 'lab', dir: 'ltr' },
    h(
      'div',
      { class: 'lab-canvas', 'aria-hidden': true, style: { '--setting': value + unit } },
      stage,
    ),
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
  GridLab: (settings: LabSettings = {}) =>
    lab('grid', 'grid-template-columns', 2, 6, 4, 1, '', settings),
  ButtonLab: (settings: LabSettings = {}) =>
    lab('button', 'border-radius', 0, 40, 14, 1, 'px', settings),
  MotionLab: (settings: LabSettings = {}) =>
    lab('motion', 'duration', 100, 1800, 600, 50, 'ms', settings),
};
