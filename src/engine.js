/* Geometry and accounting have no DOM dependency. All quantities are integer thousandths. */
(function (root, factory) {
  "use strict";
  if (typeof module !== "undefined" && module.exports) module.exports = factory();
  else root.FlowAtlas = factory();
})(globalThis, function () {
  "use strict";
  const limits = Object.freeze({
    bytes: 524288, rows: 256, nodes: 64, stages: 8, column: 12,
    name: 64, title: 80, unit: 16, caption: 24, amount: 1000000000
  });
  const errors = {
    file: ["Use a UTF-8 file up to 512 KiB.", "请选择 512 KiB 以内的 UTF-8 文件。"],
    format: ["Expected a FlowAtlas v1 project.", "需要 FlowAtlas v1 项目文件。"],
    options: ["Invalid palette or display option.", "配色或显示选项无效。"],
    order: ["Node order does not match the stages.", "节点顺序与阶段不符。"],
    rows: ["Use 1–256 data rows.", "需要 1–256 条记录。"],
    quote: ["Invalid or unclosed quoted field.", "引号未闭合或位置错误。"],
    fields: ["Expected exactly three columns: source, target, value.", "每条记录须恰有三列：来源、去向、数值。"],
    text: ["Invalid text or unsupported control character.", "文本无效或含不支持的控制字符。"],
    name: ["Use a name of 1–64 characters.", "节点名称须为 1–64 个字符。"],
    title: ["Use a title of 1–80 characters.", "标题须为 1–80 个字符。"],
    unit: ["Unit must be at most 16 characters.", "单位不超过 16 个字符。"],
    caption: ["Use one caption per stage, at most 24 characters each.", "按阶段填写名称，每项不超过 24 个字符。"],
    value: ["Use a positive decimal ≤ 1,000,000,000 with up to 3 decimal places.", "数值须为正数，不超过 10 亿，最多 3 位小数。"],
    self: ["A node cannot flow into itself.", "节点不能流向自身。"],
    cycle: ["Cycle found. Use distinct names for repeated stages.", "存在循环。不同阶段的同名节点请分别命名。"],
    nodes: ["At most 64 distinct nodes.", "最多 64 个不同节点。"],
    stages: ["At most 8 stages.", "最多 8 个阶段。"],
    column: ["At most 12 nodes in any stage.", "每阶段最多 12 个节点。"]
  };
  class FlowError extends Error {
    constructor(code, row, detail) {
      super(errors[code][0]);
      this.code = code;
      this.row = row;
      this.detail = detail;
    }
    describe(lang) {
      const prefix = this.row ? (lang === "zh" ? "记录 " : "Record ") + this.row + ": " : "";
      return prefix + errors[this.code][Number(lang === "zh")] + (this.detail ? " " + this.detail : "");
    }
  }
  function fail(...args) { throw new FlowError(...args); }
  function clean(s, field, row) {
    if (typeof s !== "string" || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\ud800-\udfff\ufffe\uffff]/u.test(s)) fail("text", row);
    const v = s.replace(/[\n\r\t]+/g, " ").trim().normalize("NFC");
    if ((!v && (field === "name" || field === "title")) || [...v].length > limits[field]) fail(field, row);
    return v;
  }
  function ticks(value, row) {
    if (typeof value !== "string") fail("value", row);
    const m = /^(\d+)(?:\.(\d{1,3}))?$/.exec(value.trim());
    if (!m) fail("value", row);
    const n = Number(m[1]) * 1000 + Number((m[2] || "").padEnd(3, "0"));
    if (!n || n > limits.amount * 1000) fail("value", row);
    return n;
  }
  function decimal(n, grouped = false) {
    if (!Number.isSafeInteger(n)) throw new TypeError("Expected integer thousandths");
    const a = Math.abs(n);
    const whole = String(Math.floor(a / 1000));
    const frac = String(a % 1000).padStart(3, "0").replace(/0+$/, "");
    return (n < 0 ? "-" : "") + (grouped ? whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",") : whole) +
      (frac ? "." + frac : "");
  }
  function checkSize(text) {
    if (typeof text !== "string" || text.length > limits.bytes || new TextEncoder().encode(text).length > limits.bytes) fail("file");
  }

  // Inspect the first non-empty record only. Delimiters in quoted fields never vote.
  function detect(text) {
    let quoted = false;
    for (let i = 0; i < text.length; i++) {
      if (text[i] === '"') quoted = !quoted;
      else if (!quoted && (text[i] === "," || text[i] === "\t")) return text[i];
    }
    return ",";
  }
  function parse(text, delimiter) {
    checkSize(text);
    text = text.replace(/^\uFEFF/, "");
    const sep = delimiter || detect(text);
    if (sep !== "," && sep !== "\t") fail("fields");
    let field = "", record = [], state = "start", row = 1;
    const rows = [];
    function push() {
      record.push(field);
      if (record.length > 3) fail("fields", row);
      state = "start";
      field = "";
    }
    function finish() {
      if (!record.length && state !== "closed" && !field.trim()) {
        state = "start";
        field = "";
        return;
      }
      push();
      if (record.length !== 3) fail("fields", row);
      const header = record.map(s => s.trim().toLowerCase()).join(",");
      if (row !== 1 || !["source,target,value", "来源,去向,数值"].includes(header)) rows.push(record);
      if (rows.length > limits.rows) fail("rows");
      row++;
      record = [];
    }
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (state === "quoted") {
        if (ch !== '"') field += ch;
        else if (text[i + 1] === '"') { field += '"'; i++; }
        else state = "closed";
      } else if (ch === sep) push();
      else if (ch === "\n" || ch === "\r") {
        finish();
        if (ch === "\r" && text[i + 1] === "\n") i++;
      } else if (ch === '"' && state === "start") state = "quoted";
      else if (state === "closed" || ch === '"') fail("quote", row);
      else { field += ch; state = "bare"; }
    }
    if (state === "quoted") fail("quote", row);
    finish();
    if (!rows.length) fail("rows");
    return rows;
  }
  function toCSV(rows) {
    const quote = s => /[",\r\n\t]/.test(s) ? '"' + s.replaceAll('"', '""') + '"' : s;
    return "source,target,value\r\n" + rows.map(row => row.map(quote).join(",")).join("\r\n") + "\r\n";
  }

  function graph(input, order) {
    if (!Array.isArray(input) || !input.length || input.length > limits.rows) fail("rows");
    const byName = new Map(), byPair = new Map();
    const nodes = [], links = [], rows = [];
    function get(name) {
      if (!byName.has(name)) {
        if (nodes.length === limits.nodes) fail("nodes");
        const n = { id: nodes.length, name, stage: 0, incoming: [], outgoing: [], input: 0, output: 0 };
        nodes.push(n);
        byName.set(name, n);
      }
      return byName.get(name);
    }
    for (const [i, record] of input.entries()) {
      if (!Array.isArray(record) || record.length !== 3) fail("fields", i + 1);
      const a = get(clean(record[0], "name", i + 1));
      const b = get(clean(record[1], "name", i + 1));
      if (a === b) fail("self", i + 1, a.name);
      const value = ticks(record[2], i + 1);
      rows.push([a.name, b.name, decimal(value)]);
      const key = a.id + "/" + b.id;
      if (!byPair.has(key)) {
        const e = { id: links.length, a: a.id, b: b.id, value: 0, records: [] };
        links.push(e);
        byPair.set(key, e);
        a.outgoing.push(e.id);
        b.incoming.push(e.id);
      }
      const e = byPair.get(key);
      e.value += value;
      e.records.push(i + 1);
      a.output += value;
      b.input += value;
    }

    // Kahn's algorithm computes the longest upstream path; all sinks share the right boundary.
    const remaining = nodes.map(n => n.incoming.length);
    const queue = nodes.filter(n => !n.incoming.length);
    for (const a of queue) {
      for (const index of a.outgoing) {
        const b = nodes[links[index].b];
        b.stage = Math.max(a.stage + 1, b.stage);
        if (!--remaining[b.id]) queue.push(b);
      }
    }
    if (queue.length !== nodes.length) {
      // Walk backwards through unconsumed predecessors to report an actual cycle, not a downstream tail.
      let n = nodes.find(n => remaining[n.id]);
      const trace = [];
      while (!trace.includes(n)) {
        trace.push(n);
        n = nodes[links[n.incoming.find(i => remaining[links[i].a])].a];
      }
      fail("cycle", 0, trace.slice(trace.indexOf(n)).concat(n).reverse().map(v => v.name).join(" → "));
    }
    const last = Math.max(...nodes.map(n => n.stage));
    if (last >= limits.stages) fail("stages");
    const columns = Array.from({ length: last + 1 }, () => []);
    const total = { source: 0, sink: 0, loss: 0, gap: 0, flagged: 0 };
    for (const n of nodes) {
      n.size = Math.max(n.input, n.output);
      n.delta = n.input - n.output;
      if (!n.input) {
        n.kind = "source";
        total.source += n.output;
      } else if (!n.output) {
        n.kind = "sink";
        total.sink += n.input;
        n.stage = last;
      } else {
        n.kind = n.delta > 0 ? "loss" : n.delta < 0 ? "gap" : "balanced";
        if (n.delta) { total[n.kind] += Math.abs(n.delta); total.flagged++; }
      }
      columns[n.stage].push(n.id);
      if (columns[n.stage].length > limits.column) fail("column");
    }
    if (order !== undefined) {
      if (!Array.isArray(order) || order.length !== columns.length) fail("order");
      for (const [i, col] of columns.entries()) {
        const names = order[i];
        if (!Array.isArray(names) || names.length !== col.length || new Set(names).size !== col.length ||
            !names.every(name => byName.get(name)?.stage === i)) fail("order");
        columns[i] = names.map(name => byName.get(name).id);
      }
    }
    return { rows, nodes, links, columns, total, order: columns.map(col => col.map(id => nodes[id].name)) };
  }

  // Train of cross-sections in logical coordinates: p = downstream; c = across the flow.
  // Long links reserve their own invisible passage through every skipped stage.
  function layout(g, vertical = false) {
    const bar = vertical ? 9 : 14;
    const margin = vertical ? 31 : 148;
    const pitch = vertical ? 122 : g.columns.length === 2 ? 510 : g.columns.length === 3 ? 325 : 250;
    const minSlot = vertical ? 70 : 43;
    const gap = vertical ? 10 : 24;
    const start = vertical ? 12 : 68;
    const end = vertical ? 12 : 28;
    const last = g.columns.length - 1;
    const length = margin * 2 + bar + last * pitch + (vertical ? 21 : 0);
    const through = g.columns.map((_, i) => g.links.filter(e => g.nodes[e.a].stage < i && g.nodes[e.b].stage > i));
    const passing = through.map(edges => edges.reduce((sum, e) => sum + e.value, 0));
    const dense = Math.max(...g.columns.map(col => col.length));
    const preferred = dense === 1 ? 170 : dense === 2 ? 310 : 470;
    const extent = Math.max(vertical ? 336 : preferred, dense * (minSlot + gap + (vertical ? 12 : 22)));
    const real = (col, k) => col.reduce((s, id) => s + Math.max(minSlot, g.nodes[id].size * k), 0);
    const spacing = (col, i) => (col.length - 1 + Number(!!passing[i])) * gap;
    let lo = 0, hi = extent / Math.max(...g.nodes.map(n => n.size));
    for (let it = 0; it < 55; it++) {
      const k = (lo + hi) / 2;
      if (g.columns.every((col, i) => real(col, k) + spacing(col, i) + passing[i] * k <= extent)) lo = k;
      else hi = k;
    }
    const scale = lo;
    const points = [], stages = [], waypoints = g.links.map(() => []);
    for (const [i, col] of g.columns.entries()) {
      const p = margin + i * pitch;
      stages.push(p);
      const extra = Math.max(0, extent - real(col, scale) - spacing(col, i) - passing[i] * scale);
      const spread = extra / (col.length + Number(!!passing[i]));
      let c = start + spread / 2;
      for (const id of col) {
        const t = g.nodes[id].size * scale;
        const slot = Math.max(minSlot, t);
        points[id] = { p, c: c + slot / 2, t, slot };
        c += slot + gap + spread;
      }
      for (const e of through[i]) {
        const t = e.value * scale;
        waypoints[e.id].push({ p, c: c + t / 2 });
        c += t;
      }
    }
    const paths = g.links.map(e => ({ id: e.id, t: e.value * scale, via: waypoints[e.id] }));
    for (const n of g.nodes) {
      const point = points[n.id];
      const other = (i, out) => {
        const via = paths[i].via;
        return (via.length ? via[out ? 0 : via.length - 1] : points[out ? g.links[i].b : g.links[i].a]).c;
      };
      for (const out of [true, false]) {
        const indices = (out ? n.outgoing : n.incoming).slice().sort((i, j) => other(i, out) - other(j, out));
        let offset = point.c - point.t / 2;
        for (const i of indices) {
          const path = paths[i];
          path[out ? "from" : "to"] = { p: out ? point.p + bar : point.p, c: offset + path.t / 2 };
          offset += path.t;
        }
      }
    }
    const across = extent + start + end;
    return { vertical, bar, start, extent, stages, points, paths, scale,
      width: vertical ? across : length, height: vertical ? length : across };
  }
  function ribbon(path, layout, bend) {
    const xy = (p, c) => layout.vertical ? c + "," + p : p + "," + c;
    function trace(sign) {
      const forward = sign === -1;
      const offset = sign * path.t / 2;
      let a = forward ? path.from : path.to;
      const via = forward ? path.via : path.via.slice().reverse();
      let d = (forward ? "M" : "L") + xy(a.p, a.c + offset);
      for (let i = 0; i <= via.length; i++) {
        const stop = i === via.length;
        const b = stop ? (forward ? path.to : path.from) : via[i];
        const p = b.p + (!forward && !stop ? layout.bar : 0);
        const delta = (p - a.p) * bend;
        d += "C" + xy(a.p + delta, a.c + offset) + " " + xy(p - delta, b.c + offset) + " " + xy(p, b.c + offset);
        if (!stop) {
          a = { p: b.p + (forward ? layout.bar : 0), c: b.c };
          d += "L" + xy(a.p, a.c + offset);
        }
      }
      return d;
    }
    return trace(-1) + trace(1) + "Z";
  }
  return { limits, FlowError, clean, ticks, decimal, checkSize, parse, toCSV, graph, layout, ribbon };
});
