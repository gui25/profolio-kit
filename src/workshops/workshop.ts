import { get } from '../ui/dom.ts';
import { assemblyDuration } from '../visual/assembly.ts';
import { mountDemo } from '../visual/controller.ts';
import { choose, input, initialTheme, setValue, slider, toggle, workshop } from './controls.ts';
import { mountGrid } from './frame.ts';
import { mountLocales, mountProfile } from './profile.ts';
import { mountThemes } from './themes.ts';

function mountButtons() {
  const scene = get('.ws-actions');
  const action = get('.primary span', scene);
  const code = get('.ws-snippet code');
  const theme = initialTheme();
  const caption = input('cta');
  const pin = input('pin');
  const radius = input('radius');
  const offset = input('offset');
  const sync = () => {
    action.textContent = caption.value.trim() || caption.defaultValue;
    scene.style.setProperty('--radius', radius.value + 'px');
    scene.style.setProperty('--offset', offset.value + 'px');
    scene.classList.toggle('ws-pin', pin.checked);
    code.textContent = `.button {
  border-radius: ${radius.value}px;
}
button:focus-visible {
  outline: 2px solid var(--hot);
  outline-offset: ${offset.value}px;
}`;
  };
  const mode = (value: string) => {
    const selected = value === 'light' ? 'light' : 'dark';
    choose('mode', selected);
    for (const [k, v] of Object.entries(theme[selected])) scene.style.setProperty('--' + k, v);
  };
  toggle('mode', mode);
  caption.addEventListener('input', sync);
  pin.addEventListener('change', sync);
  slider('offset', sync);
  slider('radius', sync);
  const reset = () => {
    caption.value = caption.defaultValue;
    pin.checked = true;
    setValue('radius', theme.dimensions.radius);
    setValue('offset', 4);
    mode(document.documentElement.dataset.theme!);
    sync();
  };
  reset();
  return reset;
}

function mountMotion() {
  const scene = mountDemo(false);
  const duration = get('#ws-duration');
  const replay = get('#replay');
  let frame = 0;
  function follow() {
    cancelAnimationFrame(frame);
    const clock = get('.handles', workshop)
      .getAnimations()
      .find((a) => (a.effect?.getTiming().delay ?? 0) > 0);
    if (!clock) {
      setValue('time', assemblyDuration);
      return;
    }
    setValue('time', Math.min(assemblyDuration, Number(clock.currentTime)));
    if (clock.playState === 'running') frame = requestAnimationFrame(follow);
  }
  function speed(value: string) {
    const rate = Number(value);
    scene.setSpeed(rate);
    duration.textContent =
      value + '× · ' + Number((assemblyDuration / rate / 1000).toFixed(2)) + 's';
  }
  function seek(time: number) {
    cancelAnimationFrame(frame);
    scene.seek(time);
    setValue('time', time);
  }
  toggle('speed', (value) => {
    speed(value);
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) replay.click();
  });
  slider('time', seek);
  for (const bar of workshop.querySelectorAll<HTMLElement>('[data-time]')) {
    bar.addEventListener('click', () => seek(Number(bar.dataset.time)));
  }
  for (const button of [replay, get('#motion'), get('#layers')])
    button.addEventListener('click', follow);
  // The sequence starts when the stage enters the viewport, which can be after page load.
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.intersectionRatio >= 0.5) {
          observer.disconnect();
          follow();
        }
      },
      { threshold: 0.5 },
    );
    observer.observe(get('.stage'));
  } else follow();
  return () => {
    speed('1');
    choose('speed', '1');
    scene.reset();
    follow();
  };
}

const guides: Record<string, () => () => void> = {
  themes: mountThemes,
  studio: mountProfile,
  i18n: mountLocales,
  'fluid-grid': mountGrid,
  button: mountButtons,
  motion: mountMotion,
};
if (workshop.matches('.sample-demo')) {
  // Studio and standalone player blocks have no workshop controls.
  mountDemo(false);
} else {
  workshop.hidden = false;
  const reset = guides[workshop.dataset.guide!]();
  get('#ws-reset', workshop).addEventListener('click', reset);
}
