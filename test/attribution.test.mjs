// Unit tests for the tile attribution sanitizer. Run: npm test.
// Node has no DOM, so the parsed nodes are minimal stand-ins with the fields the sanitizer reads.
import assert from 'node:assert/strict';
import { test } from 'node:test';

const { attributionFromNodes } = await import('../src/utils.js');

const text = (t) => ({ nodeType: 3, textContent: t });
const el = (name, attrs, ...children) => ({
  nodeType: 1,
  nodeName: name,
  childNodes: children,
  textContent: children.map((c) => c.textContent).join(''),
  getAttribute: (k) => (k in attrs ? attrs[k] : null),
});

test('keeps text and http(s) links', () => {
  const out = attributionFromNodes([
    text('© '), el('a', { href: 'https://www.openstreetmap.org/copyright' }, text('OpenStreetMap')), text(' contributors'),
  ]);
  assert.equal(out, '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors');
});

test('drops event handlers and other elements', () => {
  assert.equal(attributionFromNodes([el('img', { src: 'x', onerror: 'alert(1)' })]), '');
  assert.equal(attributionFromNodes([el('b', { onclick: 'x' }, text('bold'))]), 'bold');
  assert.equal(attributionFromNodes([el('script', {}, text('alert(1)'))]), '');
});

test('links with unsafe or relative href become plain text', () => {
  for (const href of ['javascript:alert(1)', ' JaVaScRiPt:alert(1)', 'data:text/html,x', '/local', null]) {
    assert.equal(attributionFromNodes([el('a', { href }, text('x'))]), 'x');
  }
});

test('escapes text and markup nested in links', () => {
  assert.equal(attributionFromNodes([text('<img src=x onerror=1>')]), '&lt;img src=x onerror=1&gt;');
  const out = attributionFromNodes([el('a', { href: 'https://a.b/"x' }, el('img', { onerror: '1' }), text('ok'))]);
  assert.equal(out, '<a href="https://a.b/%22x" target="_blank" rel="noopener noreferrer">ok</a>');
});
