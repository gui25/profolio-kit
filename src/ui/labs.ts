import { get } from './dom.ts';
export function mountLabs(root: ParentNode = document) {
  for (const demo of root.querySelectorAll<HTMLElement>('[data-lab]')) {
    const range = get<HTMLInputElement>('input', demo);
    const output = get<HTMLOutputElement>('output', demo);
    const canvas = get('.lab-canvas', demo);
    const update = () => {
      const value = range.value + range.dataset.unit;
      output.value = value;
      range.setAttribute('aria-valuetext', value);
      canvas.style.setProperty('--setting', value);
      if (demo.dataset.lab === 'motion') {
        const ball = get('span', canvas);
        for (const animation of ball.getAnimations()) animation.cancel();
        const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (!reduced)
          ball.animate(
            [
              { transform: 'translateX(0)' },
              {
                transform:
                  'translateX(' +
                  (getComputedStyle(canvas).direction === 'rtl' ? -1 : 1) *
                    Math.max(0, canvas.clientWidth - ball.clientWidth) +
                  'px)',
              },
            ],
            {
              duration: range.valueAsNumber,
              direction: 'alternate',
              iterations: 2,
              easing: demo.dataset.easing || 'ease-in-out',
            },
          );
      }
    };
    range.addEventListener('input', update);
    if (demo.dataset.lab !== 'motion') update();
  }
}
