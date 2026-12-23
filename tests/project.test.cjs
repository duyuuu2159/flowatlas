"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const E = require("../src/engine.js");
const P = require("../src/projects.js");
const C = require("../src/chart.js");
const root = path.resolve(__dirname, "..");
const read = file => fs.readFileSync(path.resolve(root, file), "utf8");
const bad = code => err => err instanceof E.FlowError && err.code === code;
const p = P.example();
const render = (project = p, opts) => C.svg(project, E.graph(project.rows, project.order), opts);

test("all bilingual examples round-trip via versioned JSON", () => {
  for (const lang of ["en", "zh"]) {
    for (const story of P.stories) {
      const sample = P.example(story.id, lang);
      assert.deepEqual(P.read("\ufeff" + JSON.stringify(sample)), sample);
      assert.deepEqual(E.graph(sample.rows).total, E.graph(P.example(story.id).rows).total);
    }
  }
});
test("public sample files are synchronized with their built-in datasets", () => {
  assert.deepEqual(P.read(read("examples/rain.json")), p);
  assert.deepEqual(P.read(read("examples/rain.zh-CN.json")), P.example("rain", "zh"));
  assert.deepEqual(E.parse(read("examples/night-market.csv")), P.example("market").rows);
  assert.deepEqual(E.parse(read("examples/solar-orbit.tsv")), P.example("orbit").rows);
});
test("invalid JSON and unsupported versions are rejected", () => {
  for (const input of ["{", "null", "{}", "[]", '{"format":"FlowAtlas","version":2}']) assert.throws(() => P.read(input), bad("format"));
});
test("missing, invalid and out-of-range display controls are rejected", () => {
  for (const patch of [{ bend: 9 }, { bend: 81 }, { bend: 0.4 }, { opacity: 96 }, { opacity: 14 }, { opacity: "20" },
    { flags: null }, { values: 1 }, { palette: "constructor" }, { palette: "unknown" }])
    assert.throws(() => P.validate({ ...p, ...patch }), bad("options"));
});
test("stage caption count and title/unit lengths are enforced", () => {
  assert.throws(() => P.validate({ ...p, stages: [] }), bad("caption"));
  assert.throws(() => P.validate({ ...p, stages: ["x".repeat(25), "", "", ""] }), bad("caption"));
  assert.throws(() => P.validate({ ...p, title: "" }), bad("title"));
  assert.throws(() => P.validate({ ...p, title: "雨".repeat(81) }), bad("title"));
  assert.throws(() => P.validate({ ...p, unit: "a".repeat(17) }), bad("unit"));
  assert.equal(P.validate({ ...p, title: "  Atlas  " }).title, "Atlas");
});
test("unknown project properties are discarded, not copied into state", () => {
  assert.deepEqual(P.validate({ ...p, hidden: [123], script: "<script>" }), p);
});
test("Chinese node balances have numeric deltas and exact editor row numbers", () => {
  const csv = P.balanceCSV(P.example("rain", "zh"), "zh");
  assert.ok(csv.startsWith("\uFEFF阶段序号,阶段,节点,状态,单位,流入,流出,"));
  const lines = csv.trimEnd().split("\r\n");
  assert.equal(lines.length, 15);
  assert.ok(lines.includes("2,蓄水,蓄水池,损耗,m³,3950,3800,150,2; 4; 5,10; 11; 12"));
  assert.ok(lines.includes("3,净化,生物过滤,缺口,m³,2150,2200,-50,12; 14,19; 20"));
  assert.ok(lines.includes("1,集水,屋顶,来源,m³,0,4400,,,1; 2"));
  assert.ok(lines.includes("4,用途,河流,终点,m³,1700,0,,20,"));
});
test("balance CSV keeps duplicate and interleaved record ids, sort order and thousandths", () => {
  const q = P.fromRows([["A","B","0.01"],["D","B","0.002"],["A","B","0.003"],["B","C","0.016"]], "Totals");
  const r = P.move(q, 0, "D", 0);
  const before = JSON.stringify(r);
  const lines = P.balanceCSV(r).split("\r\n");
  assert.equal(lines[1], "1,,D,Source,,0,0.002,,,2");
  assert.equal(lines[3], "2,,B,Gap,,0.015,0.016,-0.001,1; 2; 3,4");
  assert.equal(JSON.stringify(r), before);
});
test("quotes and protects spreadsheet labels without changing a balanced zero", () => {
  const q = P.fromRows([['=A, "B"', "@X", "2"], ["@X", "End", "2"]], "Totals", "+kg");
  q.stages[0] = "-Test";
  const csv = P.balanceCSV(q);
  assert.ok(csv.includes("1,'-Test,\"'=A, \"\"B\"\"\",Source,'+kg,0,2,,,1\r\n"));
  assert.ok(csv.includes("2,,'@X,Balanced,'+kg,2,2,0,1,2\r\n"));
});
test("manually ranked nodes preserve stage membership, color, and original source rows", () => {
  const q = P.move(p, 0, "Rooftops", 3);
  assert.deepEqual(q.order[0], ["Courtyards", "Parkland", "Streets", "Rooftops"]);
  assert.equal(p.order[0][0], "Rooftops");
  assert.deepEqual(q.rows, p.rows);
  const g = E.graph(q.rows, q.order);
  assert.deepEqual(P.colors(g, p.palette), P.colors(E.graph(p.rows), p.palette));
  assert.ok(E.layout(g).points[0].c > E.layout(E.graph(p.rows)).points[0].c);
});
test("duplicate, cross-stage or missing entries are not valid permutations", () => {
  for (const order of [null, [], 5, [p.order[0]], [["Rooftops", "Rooftops", "Parkland", "Streets"], ...p.order.slice(1)],
    [["Cisterns", "Courtyards", "Parkland", "Streets"], ...p.order.slice(1)]])
    assert.throws(() => P.validate({ ...p, order }), bad("order"));
  assert.throws(() => P.move(p, 0, "A", 1), bad("order"));
  assert.throws(() => P.move(p, 0, "Streets", -1), bad("order"));
});
test("data editing preserves the user order of surviving nodes and appends new ones", () => {
  const q = P.move(p, 0, "Courtyards", 0);
  const next = P.replaceRows(q, [...q.rows.filter(row => row[0] !== "Parkland"), ["Hills", "Blue tank", "6"]]);
  assert.deepEqual(next.order[0], ["Courtyards", "Rooftops", "Streets", "Hills"]);
  assert.deepEqual(next.stages, p.stages);
  assert.deepEqual(P.replaceRows(q, [["A", "B", "1"]]).stages, p.stages.slice(0, 2));
});
test("failed commits leave history and redo state untouched", () => {
  const h = P.history(p);
  assert.equal(h.commit(p), false);
  assert.equal(h.canUndo, false);
  assert.equal(h.commit({ ...p, title: "Next" }), true);
  h.undo();
  assert.throws(() => h.commit({ ...p, rows: [["A", "A", "1"]] }), bad("self"));
  assert.ok(h.canRedo);
  assert.deepEqual(h.value, p);
  assert.ok(h.redo());
  assert.equal(h.value.title, "Next");
});
test("bounded history drops only the oldest step and branches clear redo", () => {
  const h = P.history(p, 2);
  for (const title of ["a", "b", "c"]) h.commit({ ...p, title });
  h.undo(); h.undo();
  assert.equal(h.value.title, "a");
  assert.equal(h.undo(), false);
  h.commit({ ...p, title: "d" });
  assert.equal(h.redo(), false);
});
test("label clipping respects whole graphemes", () => {
  const s = C.clip("🌎🌏🌍🚀", 10, 600, 24);
  assert.equal(s, "🌎…");
  assert.equal(C.clip("ABC", 10, 600, 40), "ABC");
});
test("export escapes label text and attribute values, retaining no editor controls", () => {
  const name = '"><script> & \'';
  const q = P.fromRows([[name, "Q", "1"]], name, "<kg>");
  const art = render(q);
  assert.match(art.markup, /&quot;&gt;&lt;script&gt; &amp; &apos;/);
  assert.doesNotMatch(art.markup, /<script|tabindex|data-node|data-link|class="ring"/);
  assert.match(art.markup, /&lt;kg&gt;/);
});
test("full export contains diagram title, typed summary, and one gradient per unique edge", () => {
  const art = render();
  assert.match(art.markup, /Source total: 10,000 m³/);
  assert.match(art.markup, /Delivered  9,900/);
  assert.equal((art.markup.match(/<linearGradient/g) || []).length, 20);
  assert.equal((art.markup.match(/<circle/g) || []).length, 2);
  assert.doesNotMatch(art.markup, /NaN|undefined|Infinity/);
});
test("vertical interactive variant exposes every link and node to keyboard users", () => {
  const art = render(p, { interactive: true, vertical: true, lang: "zh" });
  assert.ok(art.width < art.height);
  assert.equal((art.markup.match(/tabindex="0"/g) || []).length, 34);
  assert.match(art.markup, /流入/);
  assert.match(art.markup, /y2="100%"/);
});
test("changing style affects only the intended visible elements", () => {
  const normal = render();
  const styled = render({ ...p, opacity: 78, flags: false, values: false, bend: 80 });
  assert.match(styled.markup, /fill-opacity="0.78"/);
  assert.doesNotMatch(styled.markup, /<circle/);
  assert.equal(styled.markup.match(/<text /g).length, normal.markup.match(/<text /g).length - 14);
  assert.notEqual(normal.markup.match(/<path d="([^"]+)"/)[1], styled.markup.match(/<path d="([^"]+)"/)[1]);
});
test("portable builder embeds sources and license and refuses overwrite or wrong extension", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "flowatlas-"));
  const file = path.join(dir, "chart.html");
  const run = dest => spawnSync(process.execPath, [path.join(root, "tools/inline.cjs"), dest], { encoding: "utf8" });
  try {
    const result = run(file);
    assert.equal(result.status, 0, result.stderr);
    const html = read(file);
    assert.ok(html.includes(read("LICENSE").trim()));
    assert.equal(html.match(/<script>/g).length, 5);
    assert.doesNotMatch(html, /<script[^>]+src=|<link[^>]+href=/);
    assert.notEqual(run(file).status, 0);
    assert.equal(read(file), html);
    assert.notEqual(run(path.join(dir, "app.js")).status, 0);
    assert.deepEqual(fs.readdirSync(dir), ["chart.html"]);
  } finally {
    if (fs.existsSync(file)) fs.unlinkSync(file);
    fs.rmdirSync(dir);
  }
});
test("portable builder prints help and rejects extra arguments cleanly", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "flowatlas-cli-"));
  const script = path.join(root, "tools/inline.cjs");
  const run = (...args) => spawnSync(process.execPath, [script, ...args], { encoding: "utf8" });
  try {
    const help = run("--help");
    assert.equal(help.status, 0, help.stderr);
    assert.match(help.stdout, /Usage: node tools\/inline\.cjs/);
    assert.equal(help.stderr, "");
    const first = path.join(dir, "kept.html"), ignored = path.join(dir, "ignored.html");
    const extra = run(first, ignored);
    assert.equal(extra.status, 2);
    assert.equal(extra.stdout, "");
    assert.match(extra.stderr, /Expected at most one output path/);
    assert.match(extra.stderr, /Usage:/);
    assert.doesNotMatch(extra.stderr, /\n\s+at /);
    assert.equal(fs.existsSync(first), false);
    assert.equal(fs.existsSync(ignored), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("visually identical clipped labels receive separate numeric identifiers", () => {
  const prefix = "Shared long label that will definitely clip ";
  const q = P.fromRows([[prefix + "alpha", "sink", "15"], [prefix + "beta", "sink", "25"]], "Test");
  const svg = render(q).markup;
  assert.match(svg, /1·Shar…/);
  assert.match(svg, /3·Shar…/);
  assert.match(svg, /definitely clip alpha/);
  assert.match(svg, /definitely clip beta/);
});
