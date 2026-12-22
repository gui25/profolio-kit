import { get } from '../ui/dom.ts';

const tokens =
  /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|'[^'\n]*'|\x60[^\x60]*\x60|\b(?:if|async|function|await|else|return|new|export|import|from|type|const|let|for|of|try|catch|void|interface|typeof)\b|\b\d+\.?\d*\b)/g;
function highlight(text: string) {
  const view = new DocumentFragment();
  for (const [i, word] of text.split(tokens).entries()) {
    if (i % 2 === 0) {
      view.append(word);
      continue;
    }
    const span = document.createElement('span');
    span.textContent = word;
    span.className = word.startsWith('/')
      ? 'comment'
      : /^[\x60']/.test(word)
        ? 'string'
        : /^\d/.test(word)
          ? 'numeric'
          : 'keyword';
    view.append(span);
  }
  return view;
}

export function mountSource() {
  const dialog = get<HTMLDialogElement>('#source');
  const tabs = dialog.querySelectorAll<HTMLButtonElement>('[data-file]');
  const code = get('pre code', dialog);
  const cache = new Map<string, string>();
  let lastRequest = 0;
  async function reveal(button: HTMLButtonElement) {
    const request = ++lastRequest;
    const file = button.dataset.file!;
    for (const other of tabs) other.setAttribute('aria-pressed', String(other === button));
    code.textContent = '…';
    try {
      if (!cache.has(file)) {
        const response = await fetch(
          (document.documentElement.dataset.root || '/') + 'code/' + file + '.txt',
        );
        if (!response.ok) throw new Error('Source unavailable');
        cache.set(file, await response.text());
      }
      if (request !== lastRequest) return;
      code.replaceChildren(highlight(cache.get(file)!));
      get('pre', dialog).scrollTo(0, 0);
    } catch {
      if (request !== lastRequest) return;
      const link = document.createElement('a');
      link.href = (document.documentElement.dataset.root || '/') + 'code/' + file + '.txt';
      link.textContent = file + '.ts';
      code.replaceChildren(link);
    }
  }
  for (const tab of tabs) tab.addEventListener('click', () => void reveal(tab));
  get('.code-tag').addEventListener('click', () => void reveal(tabs[0]));
}
