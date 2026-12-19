/* Native SVG: independent of the studio's CSS. The static variant also drives PNG export. */
(function (root, factory) {
  "use strict";
  if (typeof module !== "undefined" && module.exports) module.exports = factory(require("./engine.js"), require("./projects.js"));
  else root.FlowChart = factory(root.FlowAtlas, root.FlowProjects);
})(globalThis, function (E, P) {
  "use strict";
  const esc = s => String(s).replace(/[&<>"']/g, ch => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;"
  })[ch]);
  const family = "Arial, Microsoft YaHei, sans-serif";
  const ink = "#16263a", slate = "#46576f", paper = "#ffffff";
  const warning = { loss: "#d46713", gap: "#dc305e" };
  const formatter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
  const ctx = typeof document !== "undefined" && document.createElement("canvas").getContext("2d");
  function measure(s, size, weight) {
    if (!ctx) return [...s].length * size;
    ctx.font = weight + " " + size + "px " + family;
    return ctx.measureText(s).width;
  }
  function clip(s, size, weight, room) {
    if (measure(s, size, weight) <= room) return s;
    let fit = "";
    for (const { segment } of formatter.segment(s)) {
      if (measure(fit + segment + "…", size, weight) > room) break;
      fit += segment;
    }
    return fit + "…";
  }
  function text(x, y, s, opts = {}) {
    const { size = 15, weight = 600, anchor = "start", color = ink, halo = 0, room = 500, exact = false } = opts;
    const width = measure(s, size, weight);
    const stretch = exact && width > room ? ' textLength="' + room + '" lengthAdjust="spacingAndGlyphs"' : "";
    const stroke = halo ? ' paint-order="stroke" stroke="' + paper + '" stroke-width="' + halo + '" stroke-linejoin="round"' : "";
    return '<text x="' + x + '" y="' + y + '" fill="' + color + '" font-size="' + size + '" font-weight="' +
      weight + '" text-anchor="' + anchor + '"' + stroke + stretch + '>' +
      esc(exact ? s : clip(s, size, weight, room)) + '</text>';
  }
  function svg(project, g, opts = {}) {
    const { interactive = false, vertical = false, lang = "en" } = opts;
    const t = (en, zh) => lang === "zh" ? zh : en;
    const num = n => E.decimal(n, true);
    const caption = (i) => project.stages[i] || t("Stage " + (i + 1), "阶段 " + (i + 1));
    const l = E.layout(g, vertical);
    const colors = P.colors(g, project.palette);
    const unit = project.unit ? " " + project.unit : "";
    const width = l.width, extra = interactive ? 0 : 156, height = l.height + extra;
    const header = interactive ? 0 : 84;
    const attr = (type, id, label) => interactive ?
      ' class="' + type + '" data-' + type + '="' + id + '" tabindex="0" role="button" aria-pressed="false" aria-label="' + esc(label) + '"' : "";
    const out = ['<svg xmlns="http://www.w3.org/2000/svg" width="' + width + '" height="' + height +
      '" viewBox="0 0 ' + width + " " + height + '" font-family="' + family + '" role="' +
      (interactive ? "group" : "img") + '" aria-label="' + esc(project.title) + '">',
      "<title>" + esc(project.title) + "</title>", '<rect width="100%" height="100%" fill="#fff"/>', "<defs>"];
    for (const e of g.links) {
      out.push('<linearGradient id="fa' + e.id + '"' + (vertical ? ' x2="0%" y2="100%"' : "") + '>' +
        '<stop stop-color="' + colors[e.a] + '"/><stop offset="1" stop-color="' + colors[e.b] + '"/></linearGradient>');
    }
    out.push("</defs>");
    if (!interactive) {
      out.push(text(28, 47, project.title, { size: 28, weight: 700, room: width - 56 }),
        text(28, 72, t("Source total: ", "来源合计：") + num(g.total.source) + unit,
          { size: 15, weight: 400, room: width - 56, color: slate }));
    }
    out.push('<g transform="translate(0 ' + header + ')">');
    for (const e of g.links) {
      const d = E.ribbon(l.paths[e.id], l, project.bend / 100);
      const label = g.nodes[e.a].name + " → " + g.nodes[e.b].name + ": " + num(e.value) + unit;
      out.push("<g" + attr("link", e.id, label) + ">", "<title>" + esc(label) + "</title>",
        '<path d="' + d + '" fill="url(#fa' + e.id + ')" fill-opacity="' + project.opacity / 100 + '"/>');
      if (interactive && l.paths[e.id].t < 7)
        out.push('<path d="' + d + '" fill="none" stroke="transparent" stroke-width="7"/>');
      out.push("</g>");
    }
    for (const [i, p] of l.stages.entries()) {
      const label = caption(i).toUpperCase(), index = String(i + 1).padStart(2, "0");
      if (vertical) {
        out.push(text(14, p - 8, index + "   " + label, { size: 11.5, color: slate, weight: 700, halo: 5, room: width - 24 }));
      } else {
        const x = i === 0 ? 22 : p - 3;
        const room = (i === l.stages.length - 1 ? width - x - 44 : 166);
        out.push(text(x, 31, index, { size: 12.5, color: "#8191a5" }),
          text(x + 27, 31, label, { size: 13, color: slate, weight: 700, room }));
        if (i < l.stages.length - 1) {
          const textWidth = Math.min(room, measure(label, 13, 700));
          const dx = Math.round((x + 27 + textWidth + l.stages[i + 1] - 3) / 2 - 8);
          out.push('<path d="M' + dx + ' 26h16m-5 -5 5 5-5 5" fill="none" stroke="#aab5c1" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>');
        }
      }
    }
    // Preserve grapheme boundaries. Disambiguate labels that would otherwise collapse
    // to the same truncated string; the original names are still in every tooltip.
    const size = vertical ? 13.8 : 16;
    const roomFor = n => vertical ? l.points[n.id].slot + 3 : n.stage && n.kind !== "sink" ? 175 : 126;
    const labels = g.nodes.map(n => clip(n.name, size, 700, roomFor(n)));
    const duplicates = new Set(labels.filter((s, i) => labels.indexOf(s) !== i));
    for (const n of g.nodes) {
      const point = l.points[n.id], c = point.c, p = point.p, thick = point.t;
      const color = colors[n.id], mark = project.flags && warning[n.kind];
      const anchor = vertical ? "middle" : !n.stage ? "end" : "start";
      const x = vertical ? c : !n.stage ? p - 14 : p + l.bar + 14;
      const y = vertical ? p + l.bar + 21 : c + (project.values ? -2 : 5);
      const maxWidth = roomFor(n);
      const prefix = duplicates.has(labels[n.id]) ? (n.id + 1) + "·" : "";
      const label = n.name + ": " + t("In ", "流入 ") + num(n.input) + ", " + t("Out ", "流出 ") + num(n.output) + unit;
      const rect = (start, span, prop) => '<rect x="' + (vertical ? start : p) + '" y="' + (vertical ? p : start) +
        '" width="' + (vertical ? span : l.bar) + '" height="' + (vertical ? l.bar : span) + '" ' + prop + "/>";
      out.push("<g" + attr("node", n.id, label) + ">", "<title>" + esc(label) + "</title>");
      if (interactive) {
        const hit = Math.max(28, thick);
        out.push(rect(c - hit / 2, hit, 'fill="transparent" stroke="transparent" stroke-width="9"'));
      }
      out.push(rect(c - thick / 2, thick, 'rx="2" fill="' + color + '"'));
      if (interactive) {
        const ring = Math.max(16, thick);
        out.push(rect(c - ring / 2, ring, 'class="ring" rx="3" fill="none" stroke="transparent" stroke-width="3"'));
      }
      if (mark) {
        const mid = p + l.bar / 2;
        const bottom = c + thick / 2;
        const px = vertical ? bottom : mid, py = vertical ? mid : bottom;
        out.push('<circle cx="' + px + '" cy="' + py + '" r="9" fill="' + mark + '" stroke="white" stroke-width="2"/>',
          '<path d="M' + (px - 3.5) + " " + py + "h7" + (n.kind === "gap" ? "m-3.5 -3.5v7" : "") +
          '" stroke="white" stroke-width="2" stroke-linecap="round"/>');
      }
      out.push(text(x, y, prefix + n.name, { size, weight: 700, anchor, halo: 4.6, room: maxWidth }));
      if (project.values) {
        out.push(text(x, y + (vertical ? 17 : 20), num(n.size), {
          size: vertical ? 13 : 14.5, color: slate, weight: 500, anchor, halo: 4, room: maxWidth, exact: true
        }));
      }
      out.push("</g>");
    }
    out.push("</g>");
    if (!interactive) {
      const stats = [
        t("Delivered", "去向") + "  " + num(g.total.sink),
        t("Loss", "损耗") + "  " + num(g.total.loss),
        t("Gap", "缺口") + "  " + num(g.total.gap)
      ];
      out.push('<path d="M28 ' + (height - 58) + 'H' + (width - 28) + '" stroke="#dfe4ea"/>',
        text(28, height - 26, stats.join("     /     "), { size: 14, weight: 600, color: slate, room: width - 56, exact: true }));
    }
    out.push("</svg>");
    return { markup: out.join(""), width, height, layout: l };
  }
  return { esc, clip, svg };
});
