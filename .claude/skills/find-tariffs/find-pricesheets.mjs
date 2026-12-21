#!/usr/bin/env node
// Sucht auf den Websites der Netzbetreiber nach Preisblättern für ein Jahr.
// Aufruf: PLAYWRIGHT_DIR=<Ordner mit node_modules> node find-pricesheets.mjs <jahr> [id ...]
import { createRequire } from "module";
import { readFileSync, readdirSync } from "fs";
import { join, resolve } from "path";
const { chromium } = createRequire(resolve(process.env.PLAYWRIGHT_DIR ?? ".", "x.js"))("playwright");

const [year, ...only] = process.argv.slice(2);
if (!/^\d{4}$/.test(year ?? "")) { console.error("Aufruf: find-pricesheets.mjs <jahr> [id ...]"); process.exit(1); }
const DIR = join(process.cwd(), "operators/de");
const MAX_PAGES = Number(process.env.MAX_PAGES ?? 30);
const ops = readdirSync(DIR).filter(f => f.endsWith(".yaml")).map(f => ({
  id: f.replace(".yaml", ""),
  web: readFileSync(join(DIR, f), "utf8").match(/^website: "?([^"\s]+)/m)[1],
})).filter(o => !only.length || only.includes(o.id));

const WEIGHTS = [[/netzentgelt/, 10], [/netznutzung/, 8], [/preisbl/, 8], [/netzzugang/, 6], [/versorgungsbetrieb/, 6],
  [/14a|steuerbar/, 5], [/ver(ö|oe)ffentlichung/, 5], [/download|dokument/, 5], [/strom/, 3], [/netz/, 3],
  [/partner|lieferant/, 3], [new RegExp(year), 8],
  [/gas|wasser|w(ä|ae)rme/, -6], [/karriere|job|presse|aktuell|impressum|datenschutz|agb|login|kontakt/, -6]];
const decode = s => { try { return decodeURIComponent(s); } catch { return s; } };
const score = s => { const t = decode(s).toLowerCase(); return WEIGHTS.reduce((n, [r, w]) => n + (r.test(t) ? w : 0), 0); };
const site = u => new URL(u).hostname.split(".").slice(-2).join(".");
const isDoc = u => /\.(pdf|xlsx?)(\?|$)/i.test(u) || /\/download-/i.test(u);
const yy = year.slice(2);
const YEAR = new RegExp(`${year}|[_\\-. ]${yy}[_\\-. ]|01${yy}`);
const NOISE = /erdgas|\bgas\b|gasnetz|\/gas\/|wasser|hochlast|verlust|konzession|fiktiv|typisiert/i;

async function run(browser, op) {
  const page = await (await browser.newContext({ locale: "de-DE" })).newPage();
  const seen = new Set(), docs = new Map(), queue = [{ u: op.web, s: 99 }];
  let host = site(op.web), pages = 0;
  while (queue.length && pages < MAX_PAGES) {
    queue.sort((a, b) => b.s - a.s);
    const { u } = queue.shift();
    if (seen.has(u)) continue;
    seen.add(u);
    let res;
    try { res = await page.goto(u, { waitUntil: "domcontentloaded", timeout: 25000 }); await page.waitForTimeout(1200); } catch { continue; }
    if (++pages === 1) {
      host = site(page.url());
      // Bot-Schutz wird nicht umgangen: melden und aufhören.
      if ([401, 403, 429].includes(res?.status())) { console.log(`== ${op.id}: GESPERRT (${res.status()}) – im eigenen Browser öffnen: ${op.web}`); return; }
    }
    // textContent statt innerText: sonst fehlen Links in zugeklappten Accordions
    const links = await page.$$eval("a[href]", as => as.map(a => [a.href.split("#")[0], (a.textContent || a.title).trim().replace(/\s+/g, " ").slice(0, 120)])).catch(() => []);
    for (const [h, t] of links) {
      if (!h.startsWith("http")) continue;
      if (isDoc(h)) {
        // dieselbe Datei ist oft mehrfach verlinkt (Icon ohne Text): Texte sammeln statt überschreiben
        const old = docs.get(h) ?? "";
        if (!old.includes(t)) docs.set(h, `${old} ${t}`.trim());
        continue;
      }
      const s = score(h + " " + t);
      if (site(h) === host && !seen.has(h) && s > 2) queue.push({ u: h, s });
    }
  }
  const hits = [...docs].filter(([h, t]) => { const x = decode(h) + " " + t; return YEAR.test(x) && /preisbl|entgelt|nne|modul|strom/i.test(x) && !NOISE.test(x); });
  console.log(`== ${op.id}: ${pages} Seiten, ${docs.size} Dokumente, ${hits.length} Treffer\n` + hits.map(([h, t]) => `   ${h}  «${t}»`).join("\n"));
}

const browser = await chromium.launch();
const todo = [...ops];
await Promise.all(Array.from({ length: 6 }, async () => {
  while (todo.length) { const o = todo.shift(); try { await run(browser, o); } catch (e) { console.log(`== ${o.id}: FEHLER ${e.message}`); } }
}));
await browser.close();
