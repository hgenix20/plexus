// Opens docs/index.html in a real browser, at desktop and phone size, and checks the basics.
const fs = require("fs"), http = require("http"), path = require("path");
const { chromium } = require("playwright");
const docs = path.join(__dirname, "..", "docs");
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".svg": "image/svg+xml" };
const problems = [];
const need = (ok, what) => { if (!ok) problems.push(what); };
(async () => {
  const server = http.createServer((q, r) => {
    const f = path.join(docs, q.url.split("?")[0] === "/" ? "index.html" : decodeURIComponent(q.url.split("?")[0]));
    if (!f.startsWith(docs) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { "content-type": types[path.extname(f)] || "application/octet-stream" }); r.end(fs.readFileSync(f));
  }).listen(0);
  const base = `http://localhost:${server.address().port}/`;
  need(WebAssembly.Module.imports(new WebAssembly.Module(fs.readFileSync(path.join(docs, "plexus.wasm")))).length === 0, "plexus.wasm must need nothing from outside");
  const browser = await chromium.launch();
  for (const [name, width, height, touch] of [["desktop", 1280, 800, false], ["phone", 390, 844, true]]) {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: touch, isMobile: touch });
    page.on("pageerror", e => problems.push(`${name}: ${e.message}`));
    page.on("console", m => { if (m.type() === "error" && !/favicon/.test(m.text() + m.location().url)) problems.push(`${name} console: ${m.text()}`); });
    page.on("request", q => { if (!q.url().startsWith(base) && !/^(data|blob):/.test(q.url())) problems.push(`${name}: outside request ${q.url()}`); });
    await page.goto(base); await page.waitForTimeout(2500);
    const first = await page.screenshot();
    await (touch ? page.touchscreen.tap(width * 0.7, height * 0.4) : page.mouse.click(width * 0.7, height * 0.4));
    await page.waitForTimeout(2500);
    const second = await page.screenshot();
    // A blank screen compresses to almost nothing.
    need(first.length > 20000, `${name}: the page looks empty after 2.5 seconds`);
    need(!first.equals(second), `${name}: nothing changed on screen in 2.5 seconds`);
    need(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name}: the page scrolls sideways`);
    need((await page.title()).includes("Plexus"), `${name}: the title must include Plexus`);
    await page.close();
  }
  await browser.close(); server.close();
  if (problems.length) { console.log([...new Set(problems)].join("\n")); process.exit(1); }
  console.log("page: ok at desktop and phone size");
})().catch(e => { console.log(e.message); process.exit(1); });
