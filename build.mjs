// Bouwt de website in ./site uit ./inhoud.json.
// Gebruik: node build.mjs (of npm run build). Er zijn geen dependencies nodig.
//
// Klopt de inhoud niet, dan stopt de build met een duidelijke melding. Bij
// automatisch publiceren blijft de oude site dan gewoon online.

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { renderPage, pagePath } from './site/assets/js/render/page.js';
import { checkContent, toJson } from './site/assets/js/content.js';

const LANGS = ['nl', 'en'];
const here = dirname(fileURLToPath(import.meta.url));
const outDir = join(here, 'site');

let content;
try {
  content = JSON.parse(await readFile(join(here, 'inhoud.json'), 'utf8'));
} catch (error) {
  console.error(`inhoud.json kan niet worden gelezen: ${error.message}`);
  process.exit(1);
}

const problems = checkContent(content);
if (problems.length) {
  console.error(`inhoud.json klopt niet (${problems.length} ${problems.length === 1 ? 'probleem' : 'problemen'}):`);
  for (const { path, message } of problems) console.error(`  - ${message}${path ? `  [${path}]` : ''}`);
  process.exit(1);
}

async function write(relativePath, contents) {
  const target = join(outDir, relativePath);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, contents);
  return relativePath;
}

const written = [];
const { url } = content.site;

for (const lang of LANGS) {
  written.push(await write(join(pagePath(lang), 'index.html'), renderPage(content, lang)));
}

// De editor laadt de gepubliceerde inhoud als startpunt.
written.push(await write('inhoud.json', toJson(content)));

const alternates = LANGS.map(
  (lang) => `    <xhtml:link rel="alternate" hreflang="${lang}" href="${url}/${pagePath(lang)}"/>`,
).join('\n');

const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${LANGS.map((lang) => `  <url>\n    <loc>${url}/${pagePath(lang)}</loc>\n${alternates}\n  </url>`).join('\n')}
</urlset>
`;
written.push(await write('sitemap.xml', sitemap));

written.push(
  await write('robots.txt', `User-agent: *\nAllow: /\nDisallow: /bewerk/\n\nSitemap: ${url}/sitemap.xml\n`),
);

console.log(`Gebouwd in ${outDir}:\n${written.map((f) => `  ${f}`).join('\n')}`);
