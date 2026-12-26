import { technologies, alternatives } from '../src/icons.ts';

export const symbols = [
  ...technologies.map(({ slug, title, path }) => ({ id: slug, title, path })),
  ...Object.entries({ ...alternatives, code: 'M7 6 1 12l6 6m10-12 6 6-6 6M14 3l-4 18' }).map(
    ([id, path]) => ({ id, title: id, path, stroke: true }),
  ),
];
export function symbolFor(name, id) {
  const key = name.toLowerCase().trim();
  return (
    symbols.find((item) => item.id === id) ||
    symbols.find((item) => item.title.toLowerCase() === key || item.id === key) ||
    symbols.find((item) => item.id === 'code')
  );
}

export function skillIcon(doc, name, id) {
  if (id?.startsWith('data:image/')) {
    const img = doc.createElement('img');
    img.className = 'custom-icon';
    img.src = id;
    img.alt = '';
    return img;
  }
  const icon = symbolFor(name, id);
  const svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('fill', icon.stroke ? 'none' : 'currentColor');
  if (icon.stroke) {
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.8');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('stroke-linecap', 'round');
  }
  const path = doc.createElementNS(svg.namespaceURI, 'path');
  path.setAttribute('d', icon.path);
  svg.append(path);
  svg.dataset.symbol = icon.id;
  return svg;
}

export { palettes, contrast } from '../src/site/theme.ts';
