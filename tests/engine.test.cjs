"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const E = require("../src/engine.js");
const P = require("../src/projects.js");
const bad = (code, row) => err => err instanceof E.FlowError && err.code === code && (!row || err.row === row);
const example = id => E.graph(P.example(id).rows);
const trip = (a, b, v = "1") => [a, b, v];
const run = text => E.graph(E.parse(text));
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, a + " ≠ " + b);

test("CSV handles a UTF-8 BOM, a mixed-case header, CRLF and CR", () => {
  assert.deepEqual(E.parse("\uFEFF Source , TARGET ,Value\r\nA,B,2\rC,D,3\r\n"),
    [trip("A", "B", "2"), trip("C", "D", "3")]);
});
test("Chinese header and leading blank lines are optional", () => {
  assert.deepEqual(E.parse("\n\n来源,去向,数值\n一,二,1\n"), [trip("一", "二")]);
  assert.deepEqual(E.parse("source,target,3"), [trip("source", "target", "3")]);
});
test("commas, escaped quotes and embedded newlines inside CSV survive parsing", () => {
  const raw = E.parse('"A, ""East""","B\r\nC",1');
  assert.deepEqual(raw, [trip('A, "East"', "B\r\nC")]);
  assert.deepEqual(E.graph(raw).rows, [trip('A, "East"', "B C")]);
});
test("TSV detection ignores quoted delimiters and accepts embedded tabs", () => {
  assert.deepEqual(E.parse('"A, B"\t"line\tbreak"\t1'), [trip("A, B", "line\tbreak")]);
});
test("CSV round trip preserves arbitrary quoted field text", () => {
  const data = [trip('A "1", north', "Cafe\tde\nParis"), trip("🚀", '"')];
  assert.deepEqual(E.parse(E.toCSV(data)), data);
});
test("unclosed or misplaced quotes report the logical record", () => {
  for (const tail of ['A,"B,2', 'A,B",2', '"A"xyz,B,2'])
    assert.throws(() => E.parse('A,"X\nY",1\n' + tail), bad("quote", 2));
});
test("missing, surplus and trailing columns do not get silently dropped", () => {
  for (const row of ["A,B", "A,B,1,", "A,B,1,2,3"]) assert.throws(() => E.parse(row), bad("fields", 1));
  assert.throws(() => E.parse("A,B,1", ";"), bad("fields"));
});
test("empty, headers-only and overlong datasets fail before layout", () => {
  for (const data of ["", "  \n", "source,target,value", "A,B,1\n".repeat(257)]) assert.throws(() => E.parse(data), bad("rows"));
  assert.throws(() => E.graph([]), bad("rows"));
});
test("file size is limited in UTF-8 bytes, not JavaScript characters", () => {
  assert.doesNotThrow(() => E.checkSize("x".repeat(524288)));
  assert.throws(() => E.parse("流".repeat(175000)), bad("file"));
});
test("thousandths represent decimal addition and subtraction exactly", () => {
  assert.equal(E.ticks("0.100") + E.ticks("0.2"), E.ticks("0.3"));
  const g = run("a,x,0.1\nb,x,0.2\nx,c,0.300");
  assert.equal(g.nodes[1].delta, 0);
  assert.equal(g.nodes[1].kind, "balanced");
});
test("decimal formatter preserves leading zeros in fractional digits and strips trailing zeros", () => {
  assert.equal(E.decimal(-1000010, true), "-1,000.01");
  assert.equal(E.decimal(1), "0.001");
  assert.equal(E.decimal(0), "0");
  assert.equal(E.decimal(E.ticks(" 00042.500 ")), "42.5");
  assert.throws(() => E.decimal(1.5), TypeError);
});
test("ambiguous number syntaxes, excess precision and out-of-range values are rejected", () => {
  for (const n of [2, false, "0", "-3", "3.", ".3", "+1", "1e3", "1_000", "1,000", "0.0001", "NaN", "Infinity", "1000000000.001"])
    assert.throws(() => E.ticks(n), bad("value"));
});
test("maximum aggregate of 256 billion is exact and safe", () => {
  const g = run("A,B,1000000000\n".repeat(256));
  assert.equal(g.links.length, 1);
  assert.equal(g.total.source, 256000000000000);
  assert.ok(Number.isSafeInteger(g.total.sink));
});
test("blank, excessive, XML-incompatible and malformed Unicode labels are rejected", () => {
  for (const name of ["\0", "a\u001b", "\udfff", "\ufffe"]) assert.throws(() => E.clean(name, "name"), bad("text"));
  for (const name of ["   ", "水".repeat(65)]) assert.throws(() => E.clean(name, "name"), bad("name"));
  assert.equal(E.clean("🪐".repeat(64), "name"), "🪐".repeat(64));
});
test("NFC canonicalization, trimming and case-sensitive node identities", () => {
  const g = run(" Café ,A,1\nCafe\u0301,a,1");
  assert.equal(g.nodes.length, 3);
  assert.equal(g.nodes[0].output, 2000);
});
test("names that coincide with object keys or contain separators retain distinct identities", () => {
  const g = run("__proto__,constructor,2\nA/B,C,2\nA,B/C,3");
  assert.equal(g.links.length, 3);
  assert.equal(g.nodes.length, 6);
});
test("duplicate edges merge without losing original one-based record indexes", () => {
  const g = run("A,B,1\nB,C,4\nA,B,2");
  assert.equal(g.links[0].value, 3000);
  assert.deepEqual(g.links[0].records, [1, 3]);
  assert.equal(g.rows.length, 3);
});
test("self loops are rejected after node normalization", () => {
  assert.throws(() => run("X,Y,1\nA, A ,2"), bad("self", 2));
});
test("cycle diagnostic identifies a real cycle without including a downstream tail", () => {
  assert.throws(() => run("Source,End,2\nA,Tail,1\nA,B,1\nC,A,1\nB,C,1"), err => {
    assert.equal(err.code, "cycle");
    assert.match(err.detail, /A → B → C → A|B → C → A → B|C → A → B → C/);
    assert.doesNotMatch(err.detail, /Tail/);
    assert.match(err.describe("zh"), /循环/);
    return true;
  });
});
test("DAG layering follows longest paths even with reverse-ordered rows", () => {
  const g = run("D,E,2\nC,D,1\nA,D,1\nB,C,1\nA,B,1");
  assert.deepEqual(g.order, [["A"], ["B"], ["C"], ["D"], ["E"]]);
});
test("disconnected components and early exits share the terminal stage", () => {
  const g = run("A,B,1\nB,C,1\nD,E,2\nA,F,1");
  assert.deepEqual(g.order, [["A", "D"], ["B"], ["C", "E", "F"]]);
  assert.equal(g.total.source, g.total.sink);
});
test("8 stages are allowed; a ninth is rejected", () => {
  const path = Array.from({ length: 8 }, (_, i) => trip(String(i), String(i + 1)));
  assert.equal(E.graph(path.slice(0, 7)).columns.length, 8);
  assert.throws(() => E.graph(path), bad("stages"));
});
test("12 nodes in a stage are allowed; a thirteenth is rejected", () => {
  const edges = Array.from({ length: 13 }, (_, i) => trip("A" + i, "B"));
  assert.equal(E.graph(edges.slice(1)).columns[0].length, 12);
  assert.throws(() => E.graph(edges), bad("column"));
});
test("64 distinct nodes are allowed; the next one is rejected", () => {
  const edges = Array.from({ length: 8 }, (_, r) =>
    Array.from({ length: 7 }, (_, c) => trip(r + "-" + c, r + "-" + (c + 1)))).flat();
  assert.equal(E.graph(edges).nodes.length, 64);
  assert.throws(() => E.graph(edges.concat([trip("X", "0-1")])), bad("nodes"));
});
test("rain story: mismatches on different nodes must not cancel out", () => {
  const g = example("rain");
  assert.deepEqual(g.total, { source: 10000000, sink: 9900000, loss: 150000, gap: 50000, flagged: 2 });
  const cisterns = g.nodes.find(n => n.name === "Cisterns"), filter = g.nodes.find(n => n.name === "Biofilter");
  assert.equal(cisterns.kind, "loss");
  assert.equal(filter.kind, "gap");
  assert.equal(filter.size, 2200000);
  assert.equal(filter.delta, -50000);
});
test("balanced sample with duplicate input rows and decimals", () => {
  const g = example("market");
  assert.equal(g.total.sink, 420500);
  assert.equal(g.total.flagged, 0);
  assert.equal(g.links.length, g.rows.length - 1);
});
test("layout conserves ribbon thickness and aligns edges at bar boundaries", () => {
  const g = example("rain"), l = E.layout(g);
  for (const n of g.nodes) {
    const point = l.points[n.id], sum = ids => ids.reduce((s, i) => s + l.paths[i].t, 0);
    near(point.t, Math.max(sum(n.incoming), sum(n.outgoing)));
    for (const id of n.incoming) near(l.paths[id].to.p, point.p);
    for (const id of n.outgoing) near(l.paths[id].from.p, point.p + l.bar);
  }
});
test("skipped stages reserve an unobstructed lane for long ribbons", () => {
  const g = example("orbit");
  for (const vertical of [true, false]) {
    const l = E.layout(g, vertical);
    assert.ok(l.paths.some(path => path.via.length === 2));
    for (const path of l.paths) {
      for (const v of path.via) {
        const stage = l.stages.indexOf(v.p);
        for (const id of g.columns[stage]) {
          const n = l.points[id];
          assert.ok(v.c - path.t / 2 >= n.c + n.t / 2 - 1e-7);
        }
      }
      const d = E.ribbon(path, l, 0.5);
      assert.match(d, /^M.*Z$/);
      assert.doesNotMatch(d, /NaN|Infinity|undefined/);
      assert.equal((d.match(/C/g) || []).length, 2 * (path.via.length + 1));
    }
  }
});
test("thin ribbons have proportional width rather than a fabricated minimum", () => {
  const g = run("a,x,0.001\nb,x,1000000000");
  const l = E.layout(g);
  near(l.paths[1].t / l.paths[0].t / 1e12, 1);
  assert.ok(l.points[0].slot >= 40);
});
test("150 reproducible random DAGs conserve flow and keep all label slots within bounds", () => {
  let seed = 93;
  const random = n => (seed = (seed * 48271) % 2147483647) % n;
  for (let iter = 0; iter < 150; iter++) {
    const rows = [], stages = random(7) + 2, lanes = random(6) + 1;
    for (let j = 0; j < lanes; j++) {
      for (let i = 0; i < stages - 1; i++) {
        rows.push(trip(i + ":" + j, (i + 1) + ":" + j, String(1 + random(100000))));
        const to = i + 1 + random(stages - i - 1);
        rows.push(trip(i + ":" + j, to + ":" + random(lanes), String(1 + random(100000))));
      }
    }
    const g = E.graph(rows), t = g.total;
    assert.equal(t.source + t.gap, t.sink + t.loss);
    for (const vertical of [true, false]) {
      const l = E.layout(g, vertical);
      for (const col of g.columns) {
        let edge = l.start;
        for (const id of col) {
          const p = l.points[id];
          assert.ok(p.c - p.slot / 2 >= edge - 1e-6);
          edge = p.c + p.slot / 2;
          assert.ok(edge <= l.extent + l.start + 1e-6);
        }
      }
    }
  }
});
