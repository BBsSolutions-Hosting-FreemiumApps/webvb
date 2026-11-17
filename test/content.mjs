import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { checkContent, toJson } from '../site/assets/js/content.js';

const raw = readFileSync(new URL('../inhoud.json', import.meta.url), 'utf8');
const content = JSON.parse(raw);
const variant = (change) => {
  const copy = structuredClone(content);
  change(copy);
  return checkContent(copy);
};
const paths = (problems) => problems.map((p) => p.path);

test('inhoud.json is in orde', () => {
  assert.deepEqual(checkContent(content), []);
});

test('inhoud.json staat in het vaste opslagformaat', () => {
  assert.equal(toJson(content), raw);
});

test('lege of ongeldige bedrijfsgegevens worden herkend', () => {
  const problems = variant((c) => {
    c.site.name = ' ';
    c.site.email = 'geen-mail';
    c.site.whatsapp = '+31 6 1234';
    c.site.url = 'http://bbss.to/';
    c.site.priceCap = 0;
  });
  assert.deepEqual(paths(problems).sort(), ['site.email', 'site.name', 'site.priceCap', 'site.url', 'site.whatsapp']);
});

test('dubbele codes en verwijzingen naar verwijderde modules worden herkend', () => {
  const problems = variant((c) => {
    c.catalog.modules[1].id = c.catalog.modules[0].id;
    c.catalog.defaultSelection.moduleIds = ['bestaat-niet'];
  });
  assert.ok(paths(problems).includes('catalog.modules.1.id'));
  assert.ok(paths(problems).includes('catalog.defaultSelection.moduleIds'));
});

test('ongeldige prijzen worden herkend', () => {
  const problems = variant((c) => {
    c.catalog.modules[0].price = 4.22;
    c.catalog.packages[1].price = -1;
  });
  assert.ok(paths(problems).includes('catalog.modules.0.price'));
  assert.ok(paths(problems).includes('catalog.packages.1.price'));
});

test('ontbrekende Engelse teksten worden herkend', () => {
  const problems = variant((c) => {
    delete c.copy.en.hero.title;
    c.copy.en.services.items.pop();
    c.faq.en[0].a = '';
  });
  assert.ok(paths(problems).includes('copy.en.hero.title'));
  assert.ok(paths(problems).some((p) => p.startsWith('copy.en.services.items.3')));
  assert.ok(paths(problems).includes('faq.en.0.a'));
});

test('stijl: alleen bekende thema\'s en kleine afbeeldingen als logo', () => {
  assert.deepEqual(
    paths(variant((c) => (c.style = { accent: 'roze', mode: 'licht', logo: 'https://voorbeeld.nl/logo.png' }))).sort(),
    ['style.accent', 'style.logo', 'style.mode'],
  );
  const huge = `data:image/png;base64,${'A'.repeat(500 * 1024)}`;
  assert.deepEqual(paths(variant((c) => (c.style.logo = huge))), ['style.logo']);
});

test('geen inhoudsbestand of verkeerde versie', () => {
  assert.equal(checkContent(null).length, 1);
  assert.deepEqual(paths(variant((c) => (c.schemaVersion = 99))), ['schemaVersion']);
});
