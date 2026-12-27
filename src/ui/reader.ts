import { mountPage } from './main.ts';
import { mountLabs } from './labs.ts';
import { get } from './dom.ts';

mountPage(false);
mountLabs();
const article = get('.prose');
const meter = document.createElement('div');
meter.className = 'reading-progress';
meter.setAttribute('aria-hidden', 'true');
get('header').append(meter);
function progress() {
  const bottom = article.getBoundingClientRect().bottom + scrollY - innerHeight;
  meter.style.transform = 'scaleX(' + Math.max(0, Math.min(1, scrollY / Math.max(bottom, 1))) + ')';
}
addEventListener('scroll', progress, { passive: true });
new ResizeObserver(progress).observe(document.body);
progress();
for (const code of article.querySelectorAll('code')) code.translate = false;
// Only add a keyboard stop when horizontal scrolling is required.
const overflow = new ResizeObserver((entries) => {
  for (const { target } of entries) {
    if (target.scrollWidth > target.clientWidth) target.setAttribute('tabindex', '0');
    else target.removeAttribute('tabindex');
  }
});
for (const node of article.querySelectorAll('pre,table')) overflow.observe(node);
for (const block of article.querySelectorAll('pre')) {
  if (!block.querySelector('code')) continue;
  let timer: number;
  const button = document.createElement('button');
  button.lang = document.documentElement.lang;
  button.dir = 'auto';
  button.textContent = article.dataset.copyLabel!;
  button.setAttribute('aria-live', 'polite');
  const content = get('code', block);
  const bar = document.createElement('div');
  bar.className = 'code-bar';
  bar.dir = 'ltr';
  bar.textContent = content.dataset.language ?? '';
  bar.append(button);
  block.before(bar);
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(content.textContent ?? '');
      button.textContent = article.dataset.copiedLabel!;
      clearTimeout(timer);
      timer = window.setTimeout(() => {
        button.textContent = article.dataset.copyLabel!;
      }, 1800);
    } catch {
      const range = document.createRange();
      range.selectNodeContents(content);
      window.getSelection()?.removeAllRanges();
      window.getSelection()?.addRange(range);
    }
  });
}
