// Bouwt de statische site in ./site uit de content in ./src.
// Gebruik: node build.mjs (of npm run build). Er zijn geen dependencies nodig.

import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { renderPage, pagePath } from './src/render/page.js';
import { site } from './src/content/site.js';

const LANGS = ['nl', 'en'];
const outDir = join(dirname(fileURLToPath(import.meta.url)), 'site');

async function write(relativePath, contents) {
  const target = join(outDir, relativePath);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, contents);
  return relativePath;
}

const written = [];

for (const lang of LANGS) {
  written.push(await write(join(pagePath(lang), 'index.html'), renderPage(lang)));
}

const alternates = LANGS.map(
  (lang) => `    <xhtml:link rel="alternate" hreflang="${lang}" href="${site.url}/${pagePath(lang)}"/>`,
).join('\n');

const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${LANGS.map((lang) => `  <url>\n    <loc>${site.url}/${pagePath(lang)}</loc>\n${alternates}\n  </url>`).join('\n')}
</urlset>
`;
written.push(await write('sitemap.xml', sitemap));

written.push(await write('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${site.url}/sitemap.xml\n`));

console.log(`Gebouwd in ${outDir}:\n${written.map((f) => `  ${f}`).join('\n')}`);
