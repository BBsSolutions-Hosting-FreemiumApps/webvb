import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

import { renderPage } from '../src/render/page.js';
import { catalog } from '../src/content/catalog.js';
import { copy } from '../src/content/copy.js';
import { faq } from '../src/content/faq.js';

const pages = { nl: renderPage('nl', { year: 2026 }), en: renderPage('en', { year: 2026 }) };

const ids = (doc) => [...doc.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const withoutScripts = (doc) => doc.replace(/<script[\s\S]*?<\/script>/g, '');
const scriptJson = (doc, selector) => {
  const match = doc.match(new RegExp(`<script ${escapeRegExp(selector)}>([\\s\\S]*?)</script>`));
  assert.ok(match, `script ${selector} ontbreekt`);
  return JSON.parse(match[1]);
};

for (const [lang, doc] of Object.entries(pages)) {
  test(`${lang}: juiste taal, titel en canonical`, () => {
    assert.match(doc, new RegExp(`<html lang="${lang}"`));
    assert.match(doc, /<title>[^<]{20,}<\/title>/);
    assert.match(doc, /<link rel="canonical" href="https:\/\/bbss\.to\/(en\/)?">/);
    assert.doesNotMatch(doc, /user-scalable|maximum-scale/, 'zoomen moet mogelijk blijven');
  });

  test(`${lang}: geen lege of kapotte waarden`, () => {
    assert.doesNotMatch(doc, /undefined|\[object Object\]|NaN/);
    // In de JSON voor de browser staan bewust nog sjablonen; de rest moet ingevuld zijn.
    assert.doesNotMatch(withoutScripts(doc), /\{[a-z]+\}/i, 'alle {plaatshouders} moeten ingevuld zijn');
  });

  test(`${lang}: id's zijn uniek en elke #link heeft een doel`, () => {
    const all = ids(doc);
    assert.equal(new Set(all).size, all.length, `dubbele id's: ${all.filter((id, i) => all.indexOf(id) !== i)}`);
    const targets = new Set(all);
    for (const [, target] of doc.matchAll(/href="#([^"]*)"/g)) {
      assert.ok(targets.has(target), `#${target} bestaat niet`);
    }
    for (const [, target] of doc.matchAll(/aria-(?:labelledby|describedby)="([^"]+)"/g)) {
      for (const id of target.split(' ')) assert.ok(targets.has(id), `aria-verwijzing naar ${id} bestaat niet`);
    }
  });

  test(`${lang}: elk formulierveld heeft een label`, () => {
    for (const [, id] of doc.matchAll(/<(?:input|textarea)[^>]*\sid="([^"]+)"/g)) {
      assert.match(doc, new RegExp(`<label[^>]*for="${id}"`), `label voor ${id} ontbreekt`);
    }
  });

  test(`${lang}: alle modules en vragen staan in de HTML`, () => {
    for (const item of [...catalog.modules, ...catalog.extras]) {
      assert.ok(doc.includes(`value="${item.id}"`), item.id);
    }
    for (const { q } of faq(lang)) {
      const escaped = q.replace(/'/g, '&#39;');
      assert.ok(doc.includes(escaped), q);
    }
    assert.ok(doc.includes(copy[lang].hero.title));
  });

  test(`${lang}: gestructureerde en client-gegevens zijn geldige JSON`, () => {
    const ld = scriptJson(doc, 'type="application/ld+json"');
    assert.equal(ld['@graph'][1].mainEntity.length, faq(lang).length);
    const data = scriptJson(doc, 'type="application/json" id="bbs-data"');
    assert.equal(data.lang, lang);
    assert.equal(data.catalog.modules.length, catalog.modules.length);
    assert.ok(!('desc' in data.catalog.modules[0]), 'beschrijvingen hoeven niet mee naar de browser');
  });
}

test('de gebouwde bestanden in site/ zijn bijgewerkt', async () => {
  for (const [lang, file] of [
    ['nl', 'site/index.html'],
    ['en', 'site/en/index.html'],
  ]) {
    const onDisk = await readFile(new URL(`../${file}`, import.meta.url), 'utf8');
    const fresh = renderPage(lang, { year: Number(onDisk.match(/© (\d{4})/)[1]) });
    assert.equal(onDisk, fresh, `${file} is verouderd: draai npm run build`);
  }
});
