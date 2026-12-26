import './guide.css';
import deck from './manual.json';

// The guide (詳細說明). The text is in index.html; this adds the list of contents, the search, the numbered
// rings on the pictures, and the page numbers of the PDF manual.
const $ = (s, root = document) => root.querySelector(s), $$ = (s, root = document) => [...root.querySelectorAll(s)];
const clean = s => s.replace(/\s+/g, ' ').trim();
const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

for (const id of ['stampVersion', 'version']) $(`#${id}`).textContent = __APP_VERSION__;

// ---------- light and dark, shared with the app ----------
const root = document.documentElement, themeButton = $('#theme');
function showTheme() {
  const dark = root.classList.contains('dark');
  themeButton.setAttribute('aria-label', dark ? '切換淺色模式' : '切換深色模式');
  themeButton.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${dark ? 'M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10ZM12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4' : 'M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z'}"/></svg>`;
}
themeButton.onclick = () => {
  const dark = root.classList.toggle('dark'); showTheme();
  try { localStorage.setItem('qpdf-theme', dark ? 'dark' : 'light'); } catch { /* not allowed to keep anything: only this visit */ }
};
showTheme();

// ---------- contents ----------
// A topic is one heading of a chapter: { id, title, chapter, node, keys }.
const chapters = $$('.chapter').map(node => {
  const h2 = $('h2', node), title = clean(h2.textContent), chapter = { id: node.id, title, chapter: '', node, keys: node.dataset.keys || '' };
  h2.innerHTML = `<span class="t">${esc(title)}</span>`;
  if (deck[node.id]) h2.insertAdjacentHTML('beforeend', `<a class="page-of" href="./pdf-workspace-manual.pdf#page=${deck[node.id]}" target="_blank" rel="noopener">簡報版第 ${deck[node.id]} 頁</a>`);
  chapter.topics = $$('article', node).map(a => { const h3 = $('h3', a); return { id: a.id || h3.id, title: clean(h3.textContent), chapter: title, node: a, keys: a.dataset.keys || '' }; });
  return chapter;
});
const entry = t => `<a href="#${t.id}">${esc(t.title)}</a>`;
const toc = $('#toc');
toc.innerHTML = `<ol>${chapters.map(c => `<li>${entry(c)}${c.topics.length ? `<ol>${c.topics.map(t => `<li>${entry(t)}</li>`).join('')}</ol>` : ''}</li>`).join('')}</ol>`;

// Where the reader is: the last heading above the upper third of the window.
const places = chapters.flatMap(c => [c, ...c.topics]);
let here = null, waiting = false;
function spot() {
  waiting = false;
  const line = innerHeight / 3, end = scrollY + innerHeight >= root.scrollHeight - 4;
  const now = (end ? places : places.filter(p => p.node.getBoundingClientRect().top <= line)).slice(-1)[0] || null;
  if (now === here) return;
  here = now;
  $$('[aria-current]', toc).forEach(a => a.removeAttribute('aria-current')); $$('.on', toc).forEach(li => li.classList.remove('on'));
  if (!now) return;
  const link = $(`a[href="#${now.id}"]`, toc), chapter = $(`a[href="#${(chapters.find(c => c === now || c.topics.includes(now))).id}"]`, toc);
  link.setAttribute('aria-current', 'true'); chapter.parentElement.classList.add('on');
  // Only the list itself is moved, never the page.
  const box = $('#side'), top = link.offsetTop;
  if (top < box.scrollTop + 90 || top > box.scrollTop + box.clientHeight - 60) box.scrollTop = top - box.clientHeight / 3;
}
addEventListener('scroll', () => { if (!waiting) { waiting = true; requestAnimationFrame(spot); } }, { passive: true });
addEventListener('resize', spot);

// ---------- on phones the list covers the page ----------
const side = $('#side'), sideButton = $('#sideBtn');
function openSide(on) { side.classList.toggle('open', on); sideButton.setAttribute('aria-expanded', String(on)); sideButton.textContent = on ? '關閉' : '目錄和搜尋'; document.body.style.overflow = on ? 'hidden' : ''; if (on) { here = undefined; spot(); } }
sideButton.onclick = () => openSide(!side.classList.contains('open'));
side.addEventListener('click', e => { if (e.target.closest('a')) openSide(false); });

// ---------- search ----------
const plain = s => clean(s.normalize('NFKC').toLowerCase());
const wordsOf = node => { const copy = node.cloneNode(true); $$('h2,h3,article,figure>img', copy).forEach(x => x.remove()); return clean([...copy.querySelectorAll('p,li,tr')].filter(x => !x.parentElement.closest('p,li,tr')).map(x => x.cells ? [...x.cells].map(c => c.textContent).join('：') : x.textContent).join('　')); };
const index = places.map(p => { const text = wordsOf(p.node); return { ...p, text, find: { title: plain(p.title), keys: plain(p.keys), text: plain(text) } }; });
// Words people type around what they are looking for.
const FILLER = /怎麼樣|怎麼|怎樣|如何|請問|可以|可不可以|能不能|我想要|我想|想要|我要|要|為什麼|什麼|一下|嗎|呢|的/g;
const score = (p, word) => (p.find.title.includes(word) ? 100 - Math.min(40, p.find.title.indexOf(word) * 4) : 0) || (p.find.keys.includes(word) ? 45 : 0) || (p.find.text.includes(word) ? 12 : 0);
function search(query) {
  const words = plain(query).split(' ').filter(Boolean);
  let hits = index.map(p => { const s = words.map(w => score(p, w)); return { p, words, s: s.every(Boolean) ? s.reduce((a, b) => a + b, 0) : 0 }; }).filter(h => h.s);
  if (hits.length) return hits.sort((a, b) => b.s - a.s);
  // A whole question: go by pairs of characters. The rarer a pair, the more it says; keep what matches best.
  const pairs = [...new Set(plain(query).replace(FILLER, ' ').split(' ').flatMap(w => w.length < 3 ? [w] : [...w].slice(1).map((c, i) => w[i] + c)))].filter(w => w.length > 1);
  const weight = new Map(pairs.map(w => [w, Math.log(index.length / Math.max(1, index.filter(p => score(p, w)).length))]));
  hits = index.map(p => { const found = pairs.filter(w => score(p, w)); return { p, words: found, s: found.reduce((a, w) => a + score(p, w) * weight.get(w), 0) }; }).filter(h => h.s >= 40).sort((a, b) => b.s - a.s);
  return hits.filter(h => h.s >= hits[0].s * .5);
}
function snippet(p, words) {
  const at = words.map(w => p.find.text.indexOf(w)).filter(i => i >= 0), from = at.length ? Math.max(0, Math.min(...at) - 12) : 0;
  // The searchable text and the text shown have the same length except for a few special characters.
  let part = esc((from ? '…' : '') + p.text.slice(from, from + 46) + (p.text.length > from + 46 ? '…' : ''));
  for (const w of words) part = part.replace(new RegExp(esc(w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), m => `<mark>${m}</mark>`);
  return part;
}
const find = $('#find'), list = $('#hits'), found = $('#found');
function showHits() {
  const query = find.value.trim(), hits = query ? search(query).slice(0, 12) : [];
  toc.hidden = Boolean(query); list.hidden = !query;
  found.textContent = !query ? '' : hits.length ? `找到 ${hits.length} 項` : `找不到「${query}」。可以換個說法，例如「簽名」、「變小」、「合併」。`;
  list.innerHTML = hits.map(({ p, words }) => `<li><a href="#${p.id}"><b>${esc(p.title)}${p.chapter ? `<small>　${esc(p.chapter)}</small>` : ''}</b><span>${snippet(p, words)}</span></a></li>`).join('');
}
find.addEventListener('input', showHits);
find.addEventListener('keydown', e => {
  if (e.key === 'Enter' && !e.isComposing) { const first = $('a', list); if (first) { first.click(); } }
  if (e.key === 'Escape' && find.value) { e.preventDefault(); find.value = ''; showHits(); }
});

// ---------- pictures ----------
const zoom = $('#zoom');
for (const img of $$('.shot img, .phones img')) {
  const w = Number(img.getAttribute('width')), h = Number(img.getAttribute('height')), large = w > 620;
  // data-rings: "x,y x,y …" in the pixels of the picture; the rings themselves do not shrink with it.
  const rings = (img.dataset.rings || '').split(' ').filter(Boolean).map(at => at.split(',')).map(([x, y], i) => `<i class="ring" aria-hidden="true" style="left:${(x / w * 100).toFixed(2)}%;top:${(y / h * 100).toFixed(2)}%">${i + 1}</i>`).join('');
  const frame = document.createElement(large ? 'button' : 'span');
  frame.className = 'pic'; img.replaceWith(frame); frame.append(img); frame.insertAdjacentHTML('beforeend', rings);
  if (!large) continue;
  frame.type = 'button'; frame.title = '點一下放大';
  frame.onclick = () => {
    const copy = document.createElement('div'); copy.className = 'pic'; copy.innerHTML = frame.innerHTML; copy.style.setProperty('--w', `${w}px`); $('img', copy).loading = 'eager';
    $('.zoom-in', zoom).replaceChildren(copy); zoom.showModal();
  };
}
zoom.onclick = () => zoom.close();

spot();
// The pictures above keep their room while loading, but the headings only get their final place now.
if (location.hash.length > 1) document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView();
