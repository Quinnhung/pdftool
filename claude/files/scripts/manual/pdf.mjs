// npm run manual:pdf   → public/guide/pdf-workspace-manual.pdf, and guide/manual.json (chapter of the guide → page)
// Prints doc/manual/manual.html with the pictures of guide/img. Take those first: npm run manual:images
import fs from 'node:fs';
import { chromium } from '@playwright/test';
import { PDFName } from 'pdf-lib';
import { plainText } from './plain-text.mjs';

const root = new URL('../../', import.meta.url), read = name => fs.readFileSync(new URL(name, root));
const { version } = JSON.parse(read('package.json')), shots = JSON.parse(read('guide/img/shots.json'));
const TITLE = "Qu's PDF 工作台 使用手冊", DENSITY = 1.7, QUALITY = .86;
// The picture drawn by hand keeps its size and rings in guide/index.html only.
{ const [, w, h, rings] = /app-install\.svg" width="(\d+)" height="(\d+)" data-rings="([^"]*)"/.exec(read('guide/index.html')); shots['app-install'] = { w: +w, h: +h, rings: rings.split(' ').map(r => r.split(',').map(Number)), file: 'app-install.svg' }; }

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
page.on('pageerror', e => { throw e; });
await page.goto(new URL('doc/manual/manual.html', root).href);

// Pictures: cut out, and only as large as the page needs. As JPEG, or the PDF would be four times the size.
for (const figure of await page.locator('figure[data-shot]').all()) {
  const { shot: name, w: width, crop, norings } = await figure.evaluate(f => { if ('small' in f.dataset) f.classList.add('small-rings'); return { ...f.dataset, norings: 'norings' in f.dataset }; });
  const shot = shots[name]; if (!shot) throw new Error(`No such picture: ${name}`);
  const [x, y, w, h] = crop ? crop.split(',').map(Number) : [0, 0, shot.w, shot.h], file = shot.file || `${name}.webp`;
  await figure.evaluate(async (f, { data, x, y, w, h, full, width, density, quality, rings }) => {
    const source = new Image(); source.src = data; await source.decode();
    const k = source.naturalWidth / full, c = document.createElement('canvas'), out = Math.min(Math.round(width * density), data.includes('svg') ? 9999 : Math.round(w * k));
    c.width = out; c.height = Math.round(out * h / w);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(source, x * k, y * k, w * k, h * k, 0, 0, c.width, c.height);
    const img = new Image(); img.alt = ''; img.width = width; img.height = Math.round(width * h / w); img.src = c.toDataURL('image/jpeg', quality); await img.decode();
    f.style.width = `${width}px`; f.append(img);
    rings.forEach((r, i) => { if (r) f.insertAdjacentHTML('beforeend', `<i class="ring" style="left:${(r[0] - x) / w * 100}%;top:${(r[1] - y) / h * 100}%">${i + 1}</i>`); });
  }, { data: `data:image/${file.endsWith('svg') ? 'svg+xml' : 'webp'};base64,${read(`guide/img/${file}`).toString('base64')}`, x, y, w, h, full: shot.w, width: +width, density: DENSITY, quality: QUALITY, rings: norings ? [] : shot.rings });
}

// Page numbers, the name of the chapter at the foot, the list of contents (the worked examples have long names).
const { pages, map, long } = await page.evaluate(({ version, date }) => {
  const all = [...document.querySelectorAll('.s')], map = {}, chapters = []; let chapter = null;
  document.getElementById('version').textContent = version; document.getElementById('date').textContent = date;
  all.forEach((s, i) => {
    const title = s.querySelector('h3'), n = i + 1;
    if (!title) return;
    s.id ||= `p${n}`; s.insertAdjacentHTML('beforeend', `<p class="no">${n}</p>`);
    if (s.id === 'contents') return;
    if (s.dataset.chapter) chapters.push(chapter = { name: s.dataset.chapter, pages: [] });
    // A heading on the first page of a chapter (a bookmark), plain text on the others.
    const foot = document.createElement(s.dataset.chapter ? 'h2' : 'div'); foot.className = 'chapter'; foot.textContent = chapter.name; s.prepend(foot);
    if (s.dataset.guide) map[s.dataset.guide] = n;
    chapter.pages.push([s.id, title.textContent, n]);
  });
  document.getElementById('toc').innerHTML = chapters.map(c => `<div${c.name.includes('案例') ? ' class="wide"' : ''}><p>${c.name}</p>${c.pages.map(([id, t, n]) => `<a href="#${id}"><span>${t}</span><span>${n}</span></a>`).join('')}</div>`).join('');
  document.querySelectorAll('[data-page-of]').forEach(x => { x.textContent = all.findIndex(s => s.id === x.dataset.pageOf) + 1; });
  // Pages whose content does not fit.
  const long = all.flatMap((s, i) => { const foot = s.getBoundingClientRect().bottom - 66; const low = Math.max(...[...s.querySelectorAll('p:not(.no),li,td,figure,h4')].map(e => e.getBoundingClientRect().bottom)); return !s.matches('.cover') && low > foot ? [`${i + 1}: ${Math.round(low - foot)} px`] : []; });
  return { pages: all.length, map, long };
}, { version: `V${version}`, date: new Date().toLocaleDateString('sv') });
if (long.length) console.warn('Too long:', long.join(', '));
await page.evaluate(() => document.fonts.ready);

const printed = await page.pdf({ width: '1600px', height: '900px', printBackground: true, outline: true, tagged: true });
await browser.close();
const bytes = await plainText(printed, pdf => {
  if (pdf.getPageCount() !== pages) throw new Error(`${pdf.getPageCount()} pages for ${pages} sections`);
  pdf.setTitle(TITLE, { showInWindowTitleBar: true }); pdf.setLanguage('zh-TW'); pdf.setCreator(TITLE); pdf.setProducer('');
  pdf.catalog.set(PDFName.of('PageMode'), PDFName.of('UseOutlines'));
});
fs.mkdirSync(new URL('public/guide/', root), { recursive: true });
fs.writeFileSync(new URL('public/guide/pdf-workspace-manual.pdf', root), bytes);
fs.writeFileSync(new URL('guide/manual.json', root), `${JSON.stringify(map)}\n`);
console.log(`${pages} pages, ${(bytes.length / 1048576).toFixed(1)} MB`, map);
