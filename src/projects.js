/* Portable v1 project schema. File inputs are validated before replacing the current chart. */
(function (root, factory) {
  "use strict";
  if (typeof module !== "undefined" && module.exports) module.exports = factory(require("./engine.js"));
  else root.FlowProjects = factory(root.FlowAtlas);
})(globalThis, function (E) {
  "use strict";
  const palettes = {
    estuary: {
      name: ["Estuary", "入海口"],
      colors: [
        ["#125ff0", "#04a9cb", "#07af91", "#f2a137", "#f47256"],
        ["#5b51e9", "#10a7af", "#fa7d4e", "#ef5688"],
        ["#9553e5", "#138cdc", "#ef5780", "#f89d30"],
        ["#cb4cc1", "#6957ed", "#168be0", "#f4585c", "#e99b24"]
      ]
    },
    orchard: {
      name: ["Orchard", "果园"],
      colors: [
        ["#027567", "#49ab62", "#b9bd25", "#ef8826", "#de4f32"],
        ["#249765", "#c7b12c", "#e35937", "#ce5730"],
        ["#7eab2c", "#eb9818", "#df4346", "#bc4163"],
        ["#20a789", "#77ad27", "#f1a515", "#ef5b25", "#d1355b"]
      ]
    },
    solstice: {
      name: ["Solstice", "夏至"],
      colors: [
        ["#5f50db", "#bc42b3", "#e63a72", "#fb6a40", "#ffa90c"],
        ["#a854dc", "#e34080", "#ff9832", "#fe7739"],
        ["#dd489c", "#ff6c53", "#ffac19", "#f57628"],
        ["#9253c9", "#ee4989", "#fa6e37", "#f7ab18", "#ef6525"]
      ]
    },
    blueprint: {
      name: ["Blueprint", "蓝晒"],
      colors: [
        ["#182c67", "#2755c1", "#4a78dc", "#308abb", "#0aaacf"],
        ["#233e86", "#236cc4", "#1c9bbd", "#0daac1"],
        ["#1b417a", "#3380ca", "#0aacb3", "#13c2c7"],
        ["#204094", "#316ad0", "#0d9aca", "#06b6ac", "#03a88f"]
      ]
    }
  };
  const stories = [
    {
      id: "rain", title: ["Where the rain goes", "一场雨的去向"], unit: ["m³", "m³"],
      blurb: ["A district catches 10,000 m³ of rain. Two meters disagree.", "街区收集了一万立方米雨水，两处读数对不上。"],
      stages: [["Catchment", "Storage", "Treatment", "End use"], ["集水", "蓄水", "净化", "用途"]],
      nodes: [
        ["Rooftops", "Courtyards", "Parkland", "Streets", "Blue tank", "Cisterns", "Wetlands",
          "UV plant", "Sand beds", "Biofilter", "Apartments", "Schools", "Gardens", "River"],
        ["屋顶", "庭院", "绿地", "街道", "蓝水箱", "蓄水池", "湿地", "紫外净化", "砂滤床", "生物过滤", "公寓", "学校", "花园", "河流"]
      ],
      flows: [
        [0, 4, 3000], [0, 5, 1400], [1, 4, 600], [1, 5, 1900], [2, 5, 650], [2, 6, 1150], [3, 6, 1300],
        [4, 7, 3200], [4, 8, 400], [5, 7, 700], [5, 8, 2900], [5, 9, 200], [6, 8, 500], [6, 9, 1950],
        [7, 10, 3100], [7, 11, 800], [8, 11, 1150], [8, 12, 2650], [9, 12, 500], [9, 13, 1700]
      ],
      palette: "estuary"
    },
    {
      id: "market", title: ["After the night market", "夜市收摊后"], unit: ["kg", "千克"],
      blurb: ["Follow 420.5 kg of unsold food to a second home.", "420.5 千克余粮，收摊后的第二站。"],
      stages: [["Stalls", "Sorting", "New home"], ["摊位", "分拣", "新去处"]],
      nodes: [
        ["Bakers", "Fruit carts", "Alley, East", "Noodle bar", "Greengrocers", "Pantry", "Kitchen", "Compost",
          "Shelter", "Lunch club", "Town farm"],
        ["面包摊", "水果车", "小巷东侧", "面档", "蔬菜铺", "储藏室", "中央厨房", "堆肥站", "救助站", "午餐社", "社区农场"]
      ],
      flows: [
        [0, 5, 56.5], [0, 5, 8.25], [0, 6, 10.25], [1, 5, 65], [1, 6, 50.5], [2, 6, 69],
        [3, 6, 42], [3, 7, 18], [4, 6, 64], [4, 7, 37], [5, 8, 100], [5, 9, 29.75],
        [6, 8, 61], [6, 9, 174.75], [7, 10, 55]
      ],
      palette: "orchard"
    },
    {
      id: "orbit", title: ["One orbit of sunlight", "绕行一圈的阳光"], unit: ["Wh", "瓦时"],
      blurb: ["A satellite splits solar power between daylight and eclipse.", "卫星把日照时的能量留给阴影中的飞行。"],
      stages: [["Arrays", "Daylight", "Eclipse", "Systems"], ["太阳翼", "日照", "阴影", "系统"]],
      nodes: [
        ["Port", "Starboard", "Regulator", "Cells", "Camera", "Radio", "Heaters", "Losses"],
        ["左翼", "右翼", "稳压器", "电池组", "相机", "电台", "加热器", "能量损耗"]
      ],
      flows: [[0, 2, 62], [1, 2, 54], [1, 6, 10], [2, 4, 37], [2, 5, 25], [2, 3, 54],
        [3, 5, 21], [3, 6, 24], [3, 7, 9]],
      palette: "solstice"
    }
  ];
  const defaults = { palette: "estuary", bend: 50, opacity: 56, values: true, flags: true };
  function validate(p) {
    if (!p || p.format !== "FlowAtlas" || p.version !== 1) throw new E.FlowError("format");
    const title = E.clean(p.title, "title");
    const unit = E.clean(p.unit, "unit");
    const g = E.graph(p.rows, p.order);
    if (!Array.isArray(p.stages) || p.stages.length !== g.columns.length) throw new E.FlowError("caption");
    const stages = p.stages.map(v => E.clean(v, "caption"));
    const { palette, bend, opacity, values, flags } = p;
    if (typeof palette !== "string" || !Object.hasOwn(palettes, palette) ||
        !Number.isInteger(bend) || bend < 10 || bend > 80 ||
        !Number.isInteger(opacity) || opacity < 15 || opacity > 95 ||
        typeof values !== "boolean" || typeof flags !== "boolean") throw new E.FlowError("options");
    return { format: "FlowAtlas", version: 1, title, unit, stages, rows: g.rows, order: g.order,
      palette, bend, opacity, values, flags };
  }
  function fromRows(rows, title, unit = "") {
    const g = E.graph(rows);
    return validate({ format: "FlowAtlas", version: 1, title, unit, rows: g.rows, ...defaults,
      stages: g.columns.map(() => "") });
  }
  function read(text) {
    E.checkSize(text);
    let data;
    try { data = JSON.parse(text.replace(/^\uFEFF/, "")); }
    catch { throw new E.FlowError("format"); }
    return validate(data);
  }
  function example(id = "rain", lang = "en") {
    const story = stories.find(s => s.id === id);
    const i = Number(lang === "zh");
    const rows = story.flows.map(([a, b, v]) => [story.nodes[i][a], story.nodes[i][b], String(v)]);
    return validate({ ...fromRows(rows, story.title[i], story.unit[i]), stages: story.stages[i], palette: story.palette });
  }
  function replaceRows(p, rows) {
    const g = E.graph(rows);
    // Existing labels keep relative order within their old stage. New nodes follow in first-seen order.
    const order = g.order.map((names, i) => {
      const kept = (p.order[i] || []).filter(name => names.includes(name));
      return kept.concat(names.filter(name => !kept.includes(name)));
    });
    return validate({ ...p, rows: g.rows, order, stages: g.columns.map((_, i) => p.stages[i] || "") });
  }
  function move(p, stage, name, index) {
    const order = p.order.map(col => col.slice());
    const col = order[stage];
    if (!col || !col.includes(name) || !Number.isInteger(index) || index < 0 || index >= col.length)
      throw new E.FlowError("order");
    col.splice(col.indexOf(name), 1);
    col.splice(index, 0, name);
    return validate({ ...p, order });
  }
  function colors(g, palette) {
    const cols = palettes[palette].colors;
    const at = g.columns.map(() => 0);
    return g.nodes.map(n => {
      const ramp = cols[Math.round(n.stage * (cols.length - 1) / (g.columns.length - 1))];
      return ramp[at[n.stage]++ % ramp.length];
    });
  }
  function history(initial, capacity = 40) {
    let past = [], future = [], current = validate(initial);
    return {
      get value() { return current; },
      get canUndo() { return !!past.length; },
      get canRedo() { return !!future.length; },
      commit(p) {
        const safe = validate(p);
        if (JSON.stringify(safe) === JSON.stringify(current)) return false;
        past.push(current);
        if (past.length > capacity) past.shift();
        future = [];
        current = safe;
        return true;
      },
      undo() {
        if (!past.length) return false;
        future.push(current);
        current = past.pop();
        return true;
      },
      redo() {
        if (!future.length) return false;
        past.push(current);
        current = future.pop();
        return true;
      }
    };
  }
  function balanceCSV(project, lang = "en") {
    const p = validate(project);
    const g = E.graph(p.rows, p.order);
    const zh = lang === "zh" || lang === "zh-CN";
    const kinds = zh ? { source: "来源", sink: "终点", balanced: "平衡", loss: "损耗", gap: "缺口" }
      : { source: "Source", sink: "Sink", balanced: "Balanced", loss: "Loss", gap: "Gap" };
    const fields = zh ? ["阶段序号", "阶段", "节点", "状态", "单位", "流入", "流出", "差额（流入减流出）", "流入行号", "流出行号"]
      : ["Stage number", "Stage", "Node", "Status", "Unit", "In", "Out", "In minus out", "Incoming rows", "Outgoing rows"];
    const records = ids => ids.flatMap(id => g.links[id].records).sort((a, b) => a - b).join("; ");
    const cell = text => {
      // User labels are text, never spreadsheet expressions. Keep numeric deltas numeric.
      const safe = /^[\s\p{Cf}]*[=+\-@＝＋－＠]/u.test(text) ? "'" + text : text;
      return /[",\r\n]/.test(safe) ? '"' + safe.replaceAll('"', '""') + '"' : safe;
    };
    const lines = [fields.join(",")];
    for (const [index, ids] of g.columns.entries()) {
      for (const id of ids) {
        const n = g.nodes[id];
        lines.push([index + 1, cell(p.stages[index]), cell(n.name), kinds[n.kind], cell(p.unit),
          E.decimal(n.input), E.decimal(n.output), n.input && n.output ? E.decimal(n.delta) : "",
          records(n.incoming), records(n.outgoing)].join(","));
      }
    }
    return "\uFEFF" + lines.join("\r\n") + "\r\n";
  }
  return { palettes, stories, validate, fromRows, read, example, replaceRows, move, colors, history, balanceCSV };
});
