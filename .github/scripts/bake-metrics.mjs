// Bake extras_js results into the metrics svg as static markup.
//
// Why: GitHub renders README/profile embeds as <img src="…svg"> (camo-proxied).
// An SVG loaded through <img> runs in "secure static mode": scripts inside it
// never execute and external subresources are not fetched. Everything the
// workflow's extras_js builds at view time — the SupineArt telegram card, the
// badge corner, the month-resampled smooth stargazers curve — therefore never
// appears on the profile page, only when the svg is opened as a document.
//
// This step closes the gap: it loads the committed svg in headless Chrome (the
// same engine the metrics action's resize step uses), lets extras_js run once,
// inlines the remote shields.io badge images as data-URIs (also blocked in
// <img> context), removes the <script> tag so the document view cannot double-
// apply the transforms, and writes the static svg back. Re-running on an
// already-baked file is a no-op (detected by the missing <script> tag).
//
// Usage: node .github/scripts/bake-metrics.mjs <path-to-svg>
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const [svgPath] = process.argv.slice(2);
if (!svgPath) {
  console.error('usage: node bake-metrics.mjs <path-to-svg>');
  process.exit(2);
}

// --- load puppeteer (core preferred; fall back to full puppeteer) ---------
async function loadPuppeteer() {
  const { createRequire } = await import('node:module');
  const bases = [
    import.meta.url,
    path.join(process.cwd(), 'bake-resolve-base.js'),
    path.join(process.cwd(), '.github', 'scripts', 'bake-resolve-base.js'),
  ];
  for (const spec of ['puppeteer-core', 'puppeteer']) {
    for (const base of bases) {
      try {
        const resolved = createRequire(base).resolve(spec);
        return await import(pathToFileURL(resolved).href);
      } catch { /* try next */ }
    }
  }
  throw new Error('neither puppeteer-core nor puppeteer is resolvable');
}

// The committed svg carries extras_js only as workflow config: the metrics
// action runs it during its resize/measure step but strips it from the output,
// so a headless page loading the raw svg has nothing to execute. Pull the code
// straight out of the workflow YAML (single source of truth) and inject it.
function extractExtrasJs() {
  const yamlPath = process.env.BAKE_EXTRAS_FILE
    || path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'workflows', 'metrics.yml');
  const lines = fs.readFileSync(yamlPath, 'utf8').split('\n');
  const key = lines.findIndex(l => /^\s*extras_js: \|/.test(l));
  if (key < 0) throw new Error('extras_js block not found in ' + yamlPath);
  const keyIndent = lines[key].search(/\S/);
  const body = [];
  for (let i = key + 1; i < lines.length; i++) {
    const l = lines[i];
    if (l.trim() && l.search(/\S/) <= keyIndent) break;
    body.push(l);
  }
  // literal block scalar: block indent is keyIndent+2; deeper lines keep
  // their relative indentation
  const ded = keyIndent + 2;
  return body.map(l => (l.startsWith(' '.repeat(ded)) ? l.slice(ded) : l)).join('\n');
}

const puppeteer = await loadPuppeteer();

const CHROME_CANDIDATES = [
  process.env.BAKE_CHROME,
  '/usr/bin/google-chrome-stable',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium-browser',
  '/usr/bin/chromium',
].filter(Boolean);
const executablePath = CHROME_CANDIDATES.find(p => fs.existsSync(p));

const src = fs.readFileSync(svgPath, 'utf8');
// Baked = static card markup present AND no live <script> left to re-apply it.
// (The <style> block always mentions .tg-card as a selector, so match the
// markup attribute, not the bare class name.)
if (!/<script/.test(src) && /class="tg-card"/.test(src)) {
  console.log('bake: svg already baked (static tg-card markup, no <script>) — nothing to do');
  process.exit(0);
}

const browser = await puppeteer.launch({
  executablePath,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
});
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 600, height: 1400 });
  // Load the svg inside an HTML wrapper, not as a bare document: extras_js
  // assigns innerHTML fragments, and an XML document parses those with the
  // strict XML parser (throws on `<img ...>` without a closing tag). In an
  // HTML body the svg parses as foreign content with lenient HTML semantics —
  // the same environment the design was validated in.
  await page.setContent(`<!doctype html><html><head><meta charset="utf-8"></head><body style="margin:0">${src}</body></html>`, { waitUntil: 'networkidle2', timeout: 60000 });
  // Run the workflow's extras_js against the loaded document — exactly what
  // the metrics action's puppeteer resize step does before measuring.
  await page.evaluate(extractExtrasJs());
  await page.waitForSelector('.tg-card', { timeout: 30000 });
  await new Promise(r => setTimeout(r, 800));

  // Inline remote badge images as data-URIs: <img>-context svg cannot fetch
  // external resources, so the committed file must carry them itself.
  const badgeSrcs = await page.evaluate(() =>
    [...document.querySelectorAll('.badge-corner img')].map(i => i.getAttribute('src')));
  for (const url of badgeSrcs) {
    if (!url || url.startsWith('data:')) continue;
    const res = await fetch(url);
    if (!res.ok) { console.warn('bake: badge fetch failed', res.status, url); continue; }
    const buf = Buffer.from(await res.arrayBuffer());
    const dataUri = `data:image/svg+xml;base64,${buf.toString('base64')}`;
    await page.evaluate((u, d) => {
      for (const i of document.querySelectorAll('.badge-corner img'))
        if (i.getAttribute('src') === u) i.setAttribute('src', d);
    }, url, dataUri);
  }

  // Drop the script so a document view cannot re-apply the transforms.
  await page.evaluate(() => document.querySelectorAll('script').forEach(s => s.remove()));

  // Two repairs the template cannot do for itself:
  // 1) height: extras_js appends content (TG card, badge corner) below the
  //    sections the template measured, so the height attribute clips the
  //    bottom of the drawing (reactions ring). Measure the real painted
  //    bottom and grow the canvas.
  // 2) clickable links: an HTML <a> inside foreignObject never navigates in
  //    a standalone svg document (Chrome), but an SVG <a> does. Overlay a
  //    transparent SVG <a> on every HTML link region so the card and badge
  //    links work when the svg is opened as a document. (Inside an <img>
  //    nothing in an svg is clickable at all — browser limitation.)
  await page.evaluate(() => {
    const svg = document.querySelector('svg');
    const NS = 'http://www.w3.org/2000/svg';
    const r = svg.getBoundingClientRect();
    let bottom = 0;
    for (const el of svg.querySelectorAll('*')) {
      const b = el.getBoundingClientRect().bottom - r.top;
      if (b > bottom) bottom = b;
    }
    // +13 = 9px user-requested headroom (fonts render taller on other
    // machines, pushing the reactions gauges past the fixed height) plus
    // the original 4px margin.
    const need = Math.ceil(bottom) + 13;
    const cur = parseInt(svg.getAttribute('height'), 10);
    if (need > cur) {
      svg.setAttribute('height', String(need));
      if (svg.hasAttribute('viewBox'))
        svg.setAttribute('viewBox', `0 0 ${svg.getAttribute('width')} ${need}`);
    }
    // 3) background: the dark gradient lives on the HTML .items-wrapper div,
    //    which only spans the content; the headroom strip below it would
    //    render white/transparent. Paint a full-canvas rect in the wrapper's
    //    bottom colour underneath everything — the wrapper gradient ends in
    //    exactly that colour, so the seam is invisible.
    const bg = document.createElementNS(NS, 'rect');
    bg.setAttribute('x', '0');
    bg.setAttribute('y', '0');
    bg.setAttribute('width', svg.getAttribute('width') || '480');
    bg.setAttribute('height', String(Math.max(need, cur)));
    bg.setAttribute('fill', '#0a0e15');
    svg.insertBefore(bg, svg.firstChild);
    const fo = svg.querySelector('foreignObject');
    if (!fo) return;
    for (const a of fo.querySelectorAll('a[href]')) {
      const ar = a.getBoundingClientRect();
      if (!ar.width || !ar.height) continue;
      const sa = document.createElementNS(NS, 'a');
      sa.setAttribute('href', a.getAttribute('href'));
      const rect = document.createElementNS(NS, 'rect');
      rect.setAttribute('x', String(ar.left - r.left));
      rect.setAttribute('y', String(ar.top - r.top));
      rect.setAttribute('width', String(ar.width));
      rect.setAttribute('height', String(ar.height));
      rect.setAttribute('fill', 'transparent');
      rect.setAttribute('pointer-events', 'all');
      rect.setAttribute('style', 'cursor:pointer');
      sa.appendChild(rect);
      svg.appendChild(sa);
    }
  });

  const baked = await page.evaluate(() => new XMLSerializer().serializeToString(document.querySelector('svg')));
  fs.writeFileSync(svgPath, baked.endsWith('\n') ? baked : baked + '\n');
  console.log(`bake: wrote static svg (${baked.length} chars, ${badgeSrcs.length} badges inlined)`);
} finally {
  await browser.close();
}