// Real screens of the site for the two guides, with the place of every element that the camera or the pointer goes to.
// Usage, with "python3 scripts/serve.py 8796" running: node video/shoot.mjs   ->  video/shots/*.jpg, video/shots/shots.json
import { createRequire } from 'node:module'; import { mkdirSync, writeFileSync } from 'node:fs'; import os from 'node:os'; import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(os.homedir() + '/.cache/ariel-site/x.js')('playwright-core'), OUT = fileURLToPath(new URL('./shots/', import.meta.url)), SITE = 'http://localhost:8796/';
mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' }), p = await b.newPage({ viewport: { width: 1440, height: 810 }, deviceScaleFactor: 2, reducedMotion: 'reduce', locale: 'he-IL' }), all = {};
p.on('pageerror', (e) => console.error('ERROR', e.message));
const go = async (u, w = 1500) => { await p.goto('about:blank'); await p.goto(SITE + u, { waitUntil: 'networkidle' }); await p.waitForTimeout(w); };
const top = async (l, gap = 130) => { await l.evaluate((e, g) => { document.documentElement.style.scrollBehavior = 'auto'; window.scrollTo(0, e.getBoundingClientRect().top + scrollY - g); }, gap); await p.waitForTimeout(700); };
const shot = async (k, boxes = {}) => { await p.screenshot({ path: `${OUT}${k}.jpg`, type: 'jpeg', quality: 93 }); const o = {}; for (const [n, l] of Object.entries(boxes)) { const r = await l.first().boundingBox(); if (!r) throw new Error(`${k}: no ${n}`); o[n] = [r.x, r.y, r.width, r.height].map(Math.round); } all[k] = o; console.log(k, JSON.stringify(o)); };
const $ = (s) => p.locator(s), Q = 'מי זכאי לקבל מידע מרשות ציבורית', words = Q.split(' ');

await go('', 1000); await $('#q').evaluate((e) => { e.placeholder = ''; }); await shot('home', { box: $('.prompt-in'), go: $('.prompt .send') });
for (const [i] of words.entries()) { await $('#q').fill(words.slice(0, i + 1).join(' ')); await shot(`type${i + 1}`, { box: $('.prompt-in'), go: $('.prompt .send') }); }
await $('.prompt .send').click(); await $('#answer .extract p').first().waitFor({ timeout: 120000 }); await p.waitForTimeout(2500); await top($('#answer'), 90);
await shot('answer', { box: $('#answer'), quote: $('#answer .extract p'), cite: $('#answer .cite'), filters: $('#open-filters'), list: $('#list') });
await top($('#list'), 190); await shot('results', { first: $('#list .item'), filters: $('#open-filters'), count: $('#count') });
await top($('#answer'), 90); await $('#answer .cite').first().click(); await p.waitForTimeout(2500); await shot('doc', { head: $('#doc .doc-head'), side: $('#doc-side'), source: $('#doc a[target=_blank]') });
await p.keyboard.press('Escape'); await p.waitForTimeout(500); await top($('#list'), 190); await $('#open-filters').click(); await p.waitForTimeout(900); await shot('filter', { panel: $('#drawer .panel'), years: $('#drawer .years'), kinds: $('#f-k'), law: $('#law-in') }); await $('#law-in').evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' })); await p.waitForTimeout(400); await shot('filter2', { law: $('#law-in') });
await go('#view=support'); await shot('support', {}); const q1 = $('#view-support .finder, #view-support form').first(); await top($('#view-support h2').filter({ hasText: 'במה' }).or($('#view-support').getByText('במה אתם עוסקים?')).first(), 110); await shot('support2', { ask: $('#view-support').getByText('במה אתם עוסקים?') });
const pick = $('#view-support button').filter({ hasText: /^ילדים ונוער/ }).first(), act = $('#view-support button').filter({ hasText: /^תרבות ואמנות/ }).first();
await act.click(); await p.waitForTimeout(700); await shot('support3', { act, list: $('#view-support').getByText(/מבחנים/).first() });
await go('#view=memos'); await shot('memos', {}); await top($('#view-memos h2').first(), 100); await shot('memos2', { card: $('#view-memos .mm').first(), left: $('#view-memos .mm-left').first(), write: $('#view-memos a').filter({ hasText: 'כתיבת הערה' }).first() });
await go('#view=analysis&p=tool%3Dfindings', 3000); await shot('findings', { one: $('.an-find .fig').first(), check: $('.an-find .fig').first().getByText('לבדיקה בנתונים') });
await go('#view=analysis', 3000); await shot('build', {}); const sel = $('#view-analysis .fig select, #view-analysis figure select'); await top($('#view-analysis').getByText('תחום לפי סוג המסמך').first(), 90);
await shot('build2', { rows: $('#view-analysis label').filter({ hasText: 'שורות' }).first(), cols: $('#view-analysis label').filter({ hasText: 'עמודות' }).first(), table: $('#view-analysis table').first(), cell: $('#view-analysis td button').first() });
await go('#view=analysis&p=tool%3Dmap', 3000); await top($('#view-analysis').getByText('אילו מקומות בארץ').first(), 90); await shot('map', { map: $('#view-analysis svg').first() });
await go('#view=analysis&p=tool%3Dtable', 3000); await top($('#view-analysis').getByText('טבלה עם העמודות שבחרתם').first(), 90); await shot('table', { excel: $('#view-analysis button').filter({ hasText: 'Excel' }).first(), link: $('#view-analysis td button, #view-analysis td a').first() });
await go('#view=links', 3000); await shot('links', {}); await go('#view=about', 2500); await shot('about', { notice: $('#view-about .notice') });
writeFileSync(OUT + 'shots.json', JSON.stringify(all)); await b.close();
