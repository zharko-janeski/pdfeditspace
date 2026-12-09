/**
 * After Vite build: write per-route HTML with unique head tags,
 * plus robots.txt, sitemap.xml, and 404.html for Vercel static hosting.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { INFO_PAGES } from '../src/components/InfoPages';
import { SEO_PAGES } from '../src/content/seoPages';
import { listPrerenderPaths, metaForRoute, resolveRoute } from '../src/lib/routes';
import { notFoundMeta, renderHead } from '../src/lib/seo';
import { SITE_URL } from '../src/lib/site';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.resolve(__dirname, '../dist');
const templatePath = path.join(distDir, 'index.html');

const SEO_START = '<!-- seo:start -->';
const SEO_END = '<!-- seo:end -->';

function replaceSeoBlock(html: string, head: string): string {
  const start = html.indexOf(SEO_START);
  const end = html.indexOf(SEO_END);
  if (start === -1 || end === -1) {
    throw new Error('Missing <!-- seo:start/end --> markers in index.html');
  }
  return (
    html.slice(0, start + SEO_START.length) +
    `\n    ${head}\n    ` +
    html.slice(end)
  );
}

function injectNoscript(html: string, pathName: string): string {
  const route = resolveRoute(pathName);
  let text = '';

  if (route.kind === 'home') {
    text =
      'PDF EditSpace is a free online PDF editor and converter. Edit, merge, split, rotate, and convert PDF ↔ Word in your browser. Files are processed on your device.';
  } else if (route.kind === 'info') {
    const info = INFO_PAGES.find((p) => p.id === route.id);
    text = info ? `${info.title}. ${metaForRoute(route).description}` : '';
  } else if (route.kind === 'blog-index') {
    text = metaForRoute(route).description;
  } else if (route.kind === 'seo') {
    const page = route.page;
    const sectionText = page.sections
      .map((s) => `${s.title}. ${Array.isArray(s.body) ? s.body.join(' ') : s.body}`)
      .join(' ');
    text = `${page.h1}. ${page.intro} ${sectionText}`;
  } else if (route.kind === 'not-found') {
    text = 'Page not found on PDF EditSpace.';
  }

  if (!text) return html;
  const noscript = `<noscript><main><h1>${escapeHtml(
    route.kind === 'seo' ? route.page.h1 : metaForRoute(route).title,
  )}</h1><p>${escapeHtml(text)}</p></main></noscript>`;
  return html.replace('<div id="root"></div>', `<div id="root"></div>\n    ${noscript}`);
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function writeRouteHtml(template: string, routePath: string): void {
  const route = resolveRoute(routePath);
  const meta = metaForRoute(route);
  let html = replaceSeoBlock(template, renderHead(meta));
  html = injectNoscript(html, routePath);

  if (routePath === '/') {
    fs.writeFileSync(path.join(distDir, 'index.html'), html, 'utf8');
    return;
  }

  const rel = routePath.replace(/^\//, '');
  const outFile = path.join(distDir, `${rel}.html`);
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, html, 'utf8');
}

function writeRobots(): void {
  const body = `User-agent: *
Allow: /

Sitemap: ${SITE_URL}/sitemap.xml
`;
  fs.writeFileSync(path.join(distDir, 'robots.txt'), body, 'utf8');
}

function writeSitemap(): void {
  const paths = listPrerenderPaths();
  const unique = [...new Set(paths)];
  const urls = unique
    .map((p) => {
      const loc = p === '/' ? SITE_URL : `${SITE_URL}${p}`;
      return `  <url>\n    <loc>${loc}</loc>\n  </url>`;
    })
    .join('\n');
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`;
  fs.writeFileSync(path.join(distDir, 'sitemap.xml'), xml, 'utf8');
}

function main(): void {
  if (!fs.existsSync(templatePath)) {
    throw new Error(`Missing ${templatePath}. Run vite build first.`);
  }

  const template = fs.readFileSync(templatePath, 'utf8');
  const paths = listPrerenderPaths();

  for (const p of paths) {
    writeRouteHtml(template, p);
  }

  // Real 404 document for Vercel
  let notFoundHtml = replaceSeoBlock(template, renderHead(notFoundMeta()));
  notFoundHtml = injectNoscript(notFoundHtml, '/not-a-real-page-404');
  fs.writeFileSync(path.join(distDir, '404.html'), notFoundHtml, 'utf8');

  writeRobots();
  writeSitemap();

  console.log(
    `[seo] Prerendered ${paths.length} routes + 404.html, robots.txt, sitemap.xml → ${distDir}`,
  );
  console.log(`[seo] SITE_URL=${SITE_URL}`);
  console.log(`[seo] Sample paths: ${SEO_PAGES.slice(0, 3).map((p) => p.path).join(', ')}…`);
}

main();
