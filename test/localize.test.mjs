import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLocalizer, STRINGS } from '../src/localize.js';

const hassFor = (language) => ({ locale: { language, time_format: '24' }, config: { unit_system: { length: 'km' } } });
const placeholders = (text) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
const forms = (entry) => (typeof entry === 'object' ? Object.values(entry) : [entry]);

for (const lang of Object.keys(STRINGS).filter((l) => l !== 'en')) {
  test(`${lang} has exactly the English keys`, () => {
    const en = Object.keys(STRINGS.en).sort();
    const own = Object.keys(STRINGS[lang]).sort();
    assert.deepEqual(en.filter((k) => !own.includes(k)), [], `${lang} is missing keys`);
    assert.deepEqual(own.filter((k) => !en.includes(k)), [], `${lang} has keys that English does not`);
  });

  test(`${lang} keeps the English placeholders`, () => {
    for (const [key, enEntry] of Object.entries(STRINGS.en)) {
      const expected = placeholders(forms(enEntry)[0]);
      for (const text of forms(STRINGS[lang][key])) {
        assert.deepEqual(placeholders(text), expected, `${lang}.${key}`);
      }
      if (typeof enEntry === 'object') assert.ok('other' in STRINGS[lang][key], `${lang}.${key} needs an "other" form`);
    }
  });
}

test('Dutch is picked for regional codes and pluralises stops', () => {
  const nl = createLocalizer(hassFor('nl-BE'));
  assert.equal(nl.lang, 'nl');
  assert.equal(nl.t('stops', { n: 1 }), '1 stop');
  assert.equal(nl.t('stops', { n: 3 }), '3 stops');
  assert.equal(nl.t('tag_stopped_for', { duration: '5 min' }), 'staat 5 min stil');
  assert.equal(nl.t('live_badge'), 'LIVE');
});
