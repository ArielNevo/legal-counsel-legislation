// Browser checks of the running site: axe on every view (desktop and phone, light and dark), then a keyboard-only walk.
//   node scripts/test_site.mjs [http://localhost:8796/]
import { createRequire } from "node:module"; import os from "node:os"; import path from "node:path";
const q = createRequire(path.join(os.homedir(), ".cache/ariel-site/x.js")), { chromium } = q("playwright-core"), Axe = q("@axe-core/playwright").default;
const url = process.argv[2] || "http://localhost:8796/", b = await chromium.launch({channel: "chrome"}); let bad = 0;
const wait = (p, ms) => p.waitForTimeout(ms), say = (ok, t) => { if (!ok) bad++; console.log(ok ? "ok  " : "FAIL", t); };
for (const [w, h, dark] of [[1280, 860, 0], [375, 800, 0], [375, 800, 1], [1280, 860, 1]]) {
  const c = await b.newContext({viewport: {width: w, height: h}, colorScheme: dark ? "dark" : "light", reducedMotion: "reduce", locale: "he-IL", bypassCSP: true});
  for (const v of ["", "#view=sources", "#view=guides", "#view=support", "#view=memos", "#view=court", "#view=links", "#view=trends", "#view=analysis", "#view=analysis&p=tool%3Dcompare", "#view=analysis&p=tool%3Dmap", "#view=analysis&p=tool%3Dmap%26z%3D6", "#view=analysis&p=tool%3Dfindings", "#view=analysis&p=tool%3Dtable", "#view=body", "#view=films", "#view=about", "#view=quality", "#q=חנינה&mode=exact", "DOC", "DRAWER", "GUIDE", "accessibility.html"]) {
    const p = await c.newPage(), errs = []; p.on("pageerror", e => errs.push(e.message));
    await p.goto(url + (v === "DOC" ? "#doc=gl-a354c531" : /^[A-Z]+$/.test(v) ? "" : v)); await wait(p, 1800);
    if (v === "DRAWER") await p.click("#adv"); if (v === "GUIDE") await p.click("#syntax-btn"); await wait(p, 300);
    if (w < 400) { const o = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (o > 0) errs.push("sideways " + o); }
    const r = await new Axe({page: p}).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    say(!r.violations.length && !errs.length, `${w}${dark ? " dark" : ""} ${v || "home"} ${errs.join(" | ")} ${r.violations.map(x => `${x.id}(${x.nodes.length}): ${x.nodes.slice(0, 2).map(n => n.target.join(" ") + " " + (n.any[0]?.message || "").slice(0, 130)).join(" ; ")}`).join(" || ")}`);
    await p.close();
  }
  await c.close();
}
{ // keyboard only
  for (const w of [1280, 375]) {
    const p = await (await b.newContext({viewport: {width: w, height: 800}, locale: "he-IL", reducedMotion: "reduce"})).newPage(); await p.goto(url); await wait(p, 1200);
    const at = () => p.evaluate(() => { const e = document.activeElement; return (e.id || e.dataset.open || e.className || e.tagName) + ""; }), tab = async (f, n = 80) => { for (let i = 0; i < n; i++) { await p.keyboard.press("Tab"); if (await p.evaluate(f)) return true; } return false; };
    say(await tab(() => document.activeElement.dataset.mode === "smart" || document.activeElement.id === "q"), `${w} keyboard: the search box is reached`);
    await p.evaluate(() => document.querySelector("[data-mode=exact]").click()); await p.focus("#q"); await p.keyboard.type("ניגוד עניינים"); await p.keyboard.press("Enter"); await wait(p, 2500);
    say(/\d/.test(await p.textContent("#count")), `${w} keyboard: results: ${await p.textContent("#count")}`);
    say(await tab(() => document.activeElement.id === "open-filters"), `${w} keyboard: the filter button`); await p.keyboard.press("Enter"); await wait(p, 300);
    say(await tab(() => document.activeElement.matches("#f-k input")), `${w} keyboard: a filter checkbox`); const before = await p.textContent("#count"); await p.keyboard.press("Space"); await wait(p, 300); await p.keyboard.press("Escape");
    say(await p.evaluate(() => document.querySelector("#drawer").hidden) && await at() === "open-filters" && before !== await p.textContent("#count"), `${w} keyboard: filtered, closed with Escape, focus back: ${await p.textContent("#count")}`);
    say(await tab(() => document.activeElement.matches("#list h3 a")), `${w} keyboard: the first result`); await p.keyboard.press("Enter"); await wait(p, 1500);
    say(await p.evaluate(() => document.querySelector("#doc").open), `${w} keyboard: the document opened`); await p.keyboard.press("Escape"); await wait(p, 300);
    say(await p.evaluate(() => !document.querySelector("#doc").open && document.activeElement.matches("#list h3 a")), `${w} keyboard: closed with Escape, focus back on the result`);
  }
}
await b.close(); console.log(bad ? `${bad} problems` : "all passed"); process.exit(bad ? 1 : 0);
