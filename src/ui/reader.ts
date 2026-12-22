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
  meter.style.transform = 'scaleX(' + Math.min(1, scrollY / Math.max(bottom, 1)) + ')';
}
addEventListener('scroll', progress, { passive: true });
new ResizeObserver(progress).observe(document.body);
progress();
for (const code of article.querySelectorAll('code')) code.translate = false;
for (const block of article.querySelectorAll('pre')) {
  block.tabIndex = 0;
  const button = document.createElement('button');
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
      setTimeout(() => {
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
