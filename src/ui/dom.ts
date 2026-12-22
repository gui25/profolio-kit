export function get<T extends Element = HTMLElement>(
  selector: string,
  scope: ParentNode = document,
): T {
  const node = scope.querySelector<T>(selector);
  if (!node) throw new Error('Missing element ' + selector);
  return node;
}

export function label(button: HTMLElement, text: string) {
  button.setAttribute('aria-label', text);
}
