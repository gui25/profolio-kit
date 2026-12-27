import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseFragment } from 'parse5';
import { articleBody } from '../sync/article-body.js';
import { portfolioNode, previewNode, serialize } from '../sync/rich.js';

const mdx = (body) => articleBody({ body, mdx: true, lang: 'pt-BR' });
test('Article HTML retains headings, body text, tables, links and code without JavaScript', () => {
  const body = [
    '# A **section**',
    'Texto *em português*, [leia](https://example.org/test) e `a < b`.',
    '- [x] One\n- [ ] Two',
    '| A | B |\n| -- | -- |\n| 1 | 2 |',
    '~~~js\nif (x < 1) y();\n~~~',
    '<Callout>Cuidado</Callout>',
    '<GridLab />',
  ].join('\n\n');
  const html = mdx(body);
  assert.match(html, /<h2 [^>]*>A <strong>section<\/strong><\/h2>/);
  assert.match(html, /Texto <em>em português<\/em>, <a href="https:\/\/example.org\/test"/);
  assert.match(html, /<code>a &lt; b<\/code>/);
  assert.match(html, /<pre dir="ltr"><code [^>]*>if \(x &lt; 1\) y\(\);<\/code>/);
  assert.match(html, /<input type="checkbox" checked disabled/);
  assert.match(html, /<thead><tr><th>A<\/th><th>B<\/th>/);
  assert.match(html, /<td>1<\/td><td>2<\/td>/);
  assert.match(html, /role="note"><p>Cuidado<\/p>/);
  assert.match(html, /data-lab="grid"/);
});
test('Plain article text and unsupported MDX are inert, including broken markup and expressions', () => {
  assert.equal(
    articleBody({ body: '## Plain\n\n<script>hi()</script>' }),
    '<p>## Plain</p><p>&lt;script>hi()&lt;/script></p>',
  );
  const body = [
    '{globalThis.articleBodyExecuted = true}',
    '<script>alert(0)</script>',
    '<Callout onClick={run()}>Unsafe</Callout>',
    '[JS](javascript:alert(1)) ![Photo](data:text/html,unsafe)',
    '[Page](//example.org) [Mail](mailto:hello@example.org)',
    '[Private](https://user:pass@example.org)',
  ].join('\n\n');
  const html = mdx(body);
  assert.equal(globalThis.articleBodyExecuted, undefined);
  assert.ok(html.includes('globalThis.articleBodyExecuted'));
  const nodes = [];
  function collect(node) {
    nodes.push(node);
    for (const child of node.childNodes || []) collect(child);
  }
  collect(parseFragment(html));
  assert.ok(!nodes.some((n) => ['script', 'img', 'iframe'].includes(n.tagName)));
  assert.deepEqual(
    nodes.flatMap((n) => n.attrs?.filter((a) => a.name === 'href').map((a) => a.value) || []),
    ['mailto:hello@example.org'],
  );
  assert.ok(!nodes.some((n) => n.attrs?.some((a) => a.name.startsWith('on'))));
  assert.match(mdx('Unfinished <script'), /Unfinished &lt;script/);
});
test('Portfolio blocks and validated attachment paths provide semantic HTML before hydration', () => {
  const url = '/media/studio-11111111-1111-1111-1111-111111111111.webp';
  const data = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB';
  const body = [
    serialize(portfolioNode('toc', '', [])),
    '## **Detalhes**',
    serialize(portfolioNode('gallery', 'Galeria', [['Lua', url]])),
    serialize(portfolioNode('accordion', 'FAQ', [['Uma pergunta', 'Uma resposta']])),
    serialize(portfolioNode('metrics', 'Métricas', [['4', 'Regiões']])),
    serialize(
      portfolioNode('github', 'Código', [['Repositório', 'https://github.com/gui25/profolio-kit']]),
    ),
    serialize(previewNode('motion', 'Animação')),
    '![Uma capa](/covers/title.webp)',
  ].join('\n\n');
  const html = articleBody({ body, lang: 'pt-BR', mdx: true, media: { [url]: data } });
  assert.match(html, /href="#story-heading-1"[^>]*>Detalhes<\/a>/);
  assert.ok(html.includes('src="' + data + '" alt="Lua"'));
  assert.match(html, /<details><summary>Uma pergunta<\/summary><span>Uma resposta<\/span>/);
  assert.match(html, /<b>4<\/b><span>Regiões<\/span>/);
  assert.match(html, /href="https:\/\/github.com\/gui25\/profolio-kit"/);
  assert.match(html, /<p>Animação<\/p>/);
  assert.match(html, /src="\/covers\/title.webp" alt="Uma capa"/);
  assert.doesNotMatch(html, /PortfolioBlock|LivePreview/);
});
