/* Optional integration harness: playwright-core + an installed Chromium. No server. */
"use strict";
const { chromium } = require("playwright-core");
const path = require("node:path");
const fs = require("node:fs");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const P = require("../src/projects.js");
const root = path.resolve(__dirname, "..");
const entry = path.resolve(process.env.STUDIO_PATH || path.join(root, "index.html"));
const out = path.resolve(process.env.QA_OUT || path.join(root, "dist", "qa"));
const output = name => path.join(out, name);
const desktop = { width: 1440, height: 970 };
const phone = { width: 390, height: 844 };
const widths = [320, 340, 360, 375, 380, 381, 390, 414, 460, 490, 491, 560, 640, 680, 681,
  712, 768, 820, 821, 900, 1024, 1080, 1081, 1120, 1180, 1181, 1280, 1440, 1680, 1920];
const report = { entry, widths, checks: [], errors: [], requests: [], warnings: [], downloads: {} };
const ok = text => { report.checks.push(text); console.log("ok:", text); };
fs.mkdirSync(out, { recursive: true });

async function screenshot(page, name) {
  await page.mouse.move(0, 0);
  await page.screenshot({ path: output(name), animations: "disabled" });
}
async function download(page, selector, name) {
  const [dl] = await Promise.all([page.waitForEvent("download"), page.locator(selector).click()]);
  await dl.saveAs(output(name));
  assert.equal(await dl.failure(), null);
  assert.equal(path.extname(dl.suggestedFilename()), path.extname(name));
  const data = fs.readFileSync(output(name));
  report.downloads[name] = { filename: dl.suggestedFilename(), bytes: data.length };
  return data;
}
async function sweep(page, lang) {
  for (const width of widths) {
    await page.setViewportSize({ width, height: 844 });
    const defects = await page.evaluate(async () => {
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const errors = [];
      for (const node of document.querySelectorAll("html,.mast,.heading,.actions,.studio,.settings,.tabs,#summary,#panel")) {
        if (node.clientWidth && node.scrollWidth > node.clientWidth + 1)
          errors.push([node.id || node.className, node.scrollWidth, node.clientWidth]);
      }
      for (const b of document.querySelectorAll("button")) {
        const r = b.getBoundingClientRect();
        if (!r.width) continue;
        if (r.left < -1 || r.right > innerWidth + 1 || !b.getAttribute("aria-label") && !b.textContent.trim())
          errors.push(["button", b.outerHTML.slice(0, 90)]);
      }
      const v = document.querySelector("#chart svg").getBoundingClientRect();
      const mobile = innerWidth <= 680;
      if ((v.height > v.width) !== mobile) errors.push(["orientation", v.width, v.height]);
      for (const el of document.querySelectorAll("#chart text")) {
        const b = el.getBoundingClientRect();
        if (b.left < v.left - 1 || b.right > v.right + 1 || b.top < v.top || b.bottom > v.bottom + 1)
          errors.push(["label", el.textContent]);
      }
      const nodeLabels = [...document.querySelectorAll(".node text:first-of-type")].map(el => el.getBoundingClientRect());
      for (let i = 0; i < nodeLabels.length; i++) for (const b of nodeLabels.slice(i + 1)) {
        const a = nodeLabels[i];
        if (Math.min(a.right, b.right) > Math.max(a.left, b.left) && Math.min(a.bottom, b.bottom) > Math.max(a.top, b.top))
          errors.push(["label overlap", i]);
      }
      return errors;
    });
    assert.deepEqual(defects, [], lang + " " + width + "px: " + JSON.stringify(defects.slice(0, 3)));
  }
  await page.setViewportSize(desktop);
  ok(lang + " charts, controls, readable label bounds @ " + widths.length + " widths");
}
async function checkExports(page) {
  await page.locator("#export").click();
  const svg = await download(page, "#svg", "rain.svg");
  assert.doesNotMatch(svg.toString(), /<script|data-(link|node)|tabindex=|NaN|Infinity/);
  assert.match(svg.toString(), /Where the rain goes/);
  assert.match(svg.toString(), /Delivered  9,900/);
  await page.locator("#export").click();
  const png = await download(page, "#png", "rain.png");
  assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  const pixels = await page.evaluate(async ({ xml, data }) => {
    const document = new DOMParser().parseFromString(xml, "image/svg+xml");
    if (document.querySelector("parsererror")) throw Error("Invalid SVG");
    const vector = document.documentElement;
    const w = Number(vector.getAttribute("width")), h = Number(vector.getAttribute("height"));
    async function decode(url) {
      const img = new Image();
      img.src = url;
      await img.decode();
      const canvas = window.document.createElement("canvas");
      canvas.width = 2 * w;
      canvas.height = 2 * h;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0, 2 * w, 2 * h);
      return { bytes: ctx.getImageData(0, 0, 2 * w, 2 * h).data,
        width: img.naturalWidth, height: img.naturalHeight };
    }
    const url = URL.createObjectURL(new Blob([xml], { type: "image/svg+xml" }));
    const a = await decode(url), b = await decode("data:image/png;base64," + data);
    URL.revokeObjectURL(url);
    let color = 0, ink = 0, changed = 0;
    for (let i = 0; i < a.bytes.length; i += 4) {
      if (b.bytes[i + 3] !== 255) throw Error("Unexpected transparency");
      if (Math.abs(b.bytes[i] - b.bytes[i + 2]) > 40) color++;
      if (b.bytes[i] < 65 && b.bytes[i + 1] < 75) ink++;
      if (Math.abs(a.bytes[i] - b.bytes[i]) > 5) changed++;
    }
    return { vector: [a.width, a.height], raster: [b.width, b.height], color, ink, changed,
      gradients: document.querySelectorAll("linearGradient").length };
  }, { xml: svg.toString(), data: png.toString("base64") });
  report.pixels = pixels;
  assert.deepEqual(pixels.raster, pixels.vector.map(v => v * 2));
  assert.deepEqual(pixels.raster, [png.readUInt32BE(16), png.readUInt32BE(20)]);
  assert.equal(pixels.gradients, 20);
  assert.ok(pixels.ink > 1000 && pixels.color > 100000 && pixels.changed < 5000, JSON.stringify(pixels));
  ok("downloaded SVG parsed, PNG decoded, pixels and 2× dimensions compared");
}
async function run() {
  const browser = await chromium.launch({ executablePath: process.env.BROWSER_EXE, headless: true });
  report.browser = browser.version();
  try {
    async function visit(locale = "en-US", mobile = false) {
      const page = await browser.newPage({ locale, viewport: mobile ? phone : desktop,
        hasTouch: mobile, acceptDownloads: true, offline: true });
      page.setDefaultTimeout(7000);
      page.on("pageerror", error => { report.errors.push(error.message); console.error(error.message); });
      page.on("request", req => { if (/^https?:/.test(req.url())) report.requests.push(req.url()); });
      page.on("console", msg => {
        if (msg.type() === "error") report.errors.push(msg.text());
        if (msg.type() === "warning") report.warnings.push(msg.text());
      });
      await page.goto(pathToFileURL(entry).href);
      assert.equal(await page.evaluate(() => navigator.onLine), false);
      assert.equal(await page.locator(".node").count(), 14);
      assert.equal(await page.locator(".link").count(), 20);
      return page;
    }
    const page = await visit();
    const find = key => page.locator(key);
    const click = key => find(key).click();
    const content = key => find(key).innerText();
    const current = () => content("#rename");
    const input = (name, data) => find("#file").setInputFiles({ name, mimeType: "text/plain", buffer: Buffer.from(data) });
    await screenshot(page, "studio-en.png");
    await sweep(page, "en");
    await click("#lang");
    assert.equal(await current(), "一场雨的去向");
    await screenshot(page, "studio-zh.png");
    await sweep(page, "zh");
    await click("#lang");
    await click("#auditTab");
    assert.match(await content(".equation"), /10,000 \+ 50 = 9,900 \+ 150/);
    await click('[data-audit="2"]');
    assert.match(await content("#summary"), /Cisterns/);
    assert.equal(await find(".link.hot").count(), 6);
    assert.ok(await find(".link.dim").count() > 0);
    await screenshot(page, "balance-en.png");
    await click("#dismiss");
    await click("#designTab");
    await find('[data-link="0"]').press("Enter");
    assert.match(await content("#summary"), /Rooftops → Blue tank/);
    assert.equal(await find(".link.hot").count(), 1);
    await page.keyboard.press("Escape");
    ok("balance equation, node and link highlighting, keyboard clear");
    await checkExports(page);
    const bar = id => find('[data-node="' + id + '"] rect:nth-of-type(2)');
    const loc = id => bar(id).boundingBox();
    const a = await loc(0), b = await loc(3);
    assert.ok(a.y < b.y);
    await page.mouse.move(a.x + 5, a.y + 15);
    await page.mouse.down();
    await page.mouse.move(b.x + 5, b.y + 30, { steps: 9 });
    await page.mouse.up();
    assert.ok((await loc(0)).y > (await loc(3)).y);
    await find('[data-node="0"]').press("ArrowUp");
    assert.ok((await loc(0)).y < (await loc(3)).y);
    await page.keyboard.press("Control+z");
    assert.ok((await loc(0)).y > (await loc(3)).y);
    await click("#redo");
    assert.ok((await loc(0)).y < (await loc(3)).y);
    await bar(0).click();
    await click('[data-shift="1"]');
    await click("#dismiss");
    await click('[data-palette="orchard"]');
    await find("#bend").press("ArrowRight");
    await find("#opacity").press("ArrowLeft");
    await find("#flags").uncheck();
    await find("#values").uncheck();
    await find('[data-stage="1"]').fill("Keep & hold");
    await find('[data-stage="1"]').press("Enter");
    await click("#rename");
    await find("#titleField").fill("Flow <West> & 水");
    await find("#unitField").fill("litres");
    await click("#apply");
    const json = await download(page, "#save", "edited.json");
    const saved = P.read(json.toString());
    assert.deepEqual(saved.order[0], ["Courtyards", "Rooftops", "Parkland", "Streets"]);
    assert.deepEqual([saved.palette, saved.flags, saved.values, saved.opacity, saved.bend],
      ["orchard", false, false, 55, 51]);
    assert.equal(saved.title, "Flow <West> & 水");
    assert.equal(saved.unit, "litres");
    assert.equal(saved.stages[1], "Keep & hold");
    await click("#examples");
    await click('[data-story="orbit"]');
    assert.equal(await current(), "One orbit of sunlight");
    await find("#file").setInputFiles(output("edited.json"));
    await find("#rename").filter({ hasText: saved.title }).waitFor();
    const repeated = await download(page, "#save", "reopened.json");
    assert.deepEqual(repeated, json);
    await click("#reset");
    assert.ok((await loc(0)).y < (await loc(3)).y);
    ok("pointer drag, keyboard moves, undo/redo, themes, sliders and byte-identical JSON reopen");
    await input("market.csv", fs.readFileSync(path.join(root, "examples/night-market.csv")));
    await find("#rename").filter({ hasText: "market" }).waitFor();
    assert.match(await content("#summary"), /420.5/);
    await input("solar.tsv", fs.readFileSync(path.join(root, "examples/solar-orbit.tsv")));
    await find("#rename").filter({ hasText: "solar" }).waitFor();
    assert.match(await content("#summary"), /126/);
    for (const [name, data, message] of [
      ["loop.csv", "A,B,1\nB,A,1", /Cycle found/],
      ["oversize.csv", "Z".repeat(524289), /512 KiB/],
      ["not-a-project.json", "{}", /FlowAtlas v1/],
      ["bad.csv", Buffer.from([255, 254, 0, 0]), /UTF-8 CSV/]
    ]) {
      await input(name, data);
      await find("#notice").filter({ hasText: message }).waitFor();
      assert.equal(await current(), "solar");
    }
    ok("CSV & TSV imports; cycles, size cap, invalid project and encoding rejected atomically");
    await click("#examples");
    await click("#blank");
    await click("#asText");
    await find("#raw").fill("A,B,3\nB,A,1");
    await click("#apply");
    assert.match(await content("#problem"), /Cycle/);
    await find("#raw").fill('source,target,value\n"A, ""Hill""",B,3.875\nB,C,2.750');
    await click("#asTable");
    assert.equal(await find("#rows input").first().inputValue(), 'A, "Hill"');
    await click("#add");
    await find("#rows .row").last().locator("button").click();
    assert.equal(await find("#rows .row").count(), 2);
    await find("#rows input").last().fill("0.0005");
    await click("#apply");
    assert.match(await content("#problem"), /Record 2/);
    await find("#rows input").last().fill("1.25");
    await click("#apply");
    assert.match(await content("#summary"), /2.625/);
    await click("#expand");
    assert.ok(await find("#panel").isHidden());
    await page.keyboard.press("Escape");
    assert.ok(await find("#panel").isVisible());
    ok("blank creation, editable table, quoted CSV paste, precision errors, expand");
    const dense = P.fromRows(Array.from({ length: 12 }, (_, r) =>
      Array.from({ length: 4 }, (_, i) => ["Full label " + "水".repeat(25) + r + "-" + i,
        "Full label " + "水".repeat(25) + r + "-" + (i + 1), r === 0 ? "0.001" : "1000000000"])).flat(),
      "🌐工程".repeat(25), "litres per shift");
    await input("dense.json", JSON.stringify(dense));
    await find("#rename").filter({ hasText: dense.title }).waitFor();
    assert.equal(await find(".node").count(), 60);
    await click("#auditTab");
    for (const width of [320, 390, 680, 850, 1440]) {
      await page.setViewportSize({ width, height: 844 });
      const pass = await page.evaluate(async () => {
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const bounds = document.querySelector("#chart svg").getBoundingClientRect();
        return document.documentElement.scrollWidth <= innerWidth + 1 &&
          [...document.querySelectorAll(".node text")].every(n => {
            const r = n.getBoundingClientRect();
            return r.left >= bounds.left - 1 && r.right <= bounds.right + 1 && r.bottom <= bounds.bottom + 1;
          });
      });
      assert.ok(pass, "dense chart: " + width);
    }
    ok("60-node stress chart: extreme weights, Unicode title, clipped labels and scroll containment");
    await page.close();

    for (const locale of ["en-US", "zh-CN"]) {
      const mobile = await visit(locale, true);
      const m = key => mobile.locator(key);
      await screenshot(mobile, "mobile-" + locale.slice(0, 2) + ".png");
      await m('[data-node="0"] rect:nth-of-type(2)').tap();
      await m('[data-shift="1"]').tap();
      const pos = id => m('[data-node="' + id + '"] rect:nth-of-type(2)').boundingBox();
      assert.ok((await pos(0)).x > (await pos(3)).x);
      await m("#dismiss").tap();
      await m("#edit").tap();
      await mobile.setViewportSize({ width: 320, height: 640 });
      assert.ok(await m("#body").evaluate(el => el.scrollWidth <= el.clientWidth + 1));
      await m("#asText").tap();
      await m("#raw").fill("A\tB\t2.5\nB\tC\t2.25");
      await m("#apply").tap();
      assert.match(await m("#summary").innerText(), /0.25/);
      await mobile.close();
    }
    ok("touch selection, reorder controls and TSV editing on both phone locales");
    assert.deepEqual(report.errors, []);
    assert.deepEqual(report.requests, []);
    assert.deepEqual(report.warnings, []);
    ok("offline: no network requests, browser errors or console warnings");
  } finally {
    fs.writeFileSync(output("browser.json"), JSON.stringify(report, null, 2) + "\n");
    await browser.close();
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
