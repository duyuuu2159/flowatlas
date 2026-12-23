/* FlowAtlas studio. Persistent state is always a validated project, never a partially edited draft. */
(function (E, P, C, UI) {
  "use strict";
  const $ = id => document.getElementById(id);
  const { esc } = C, { icon } = UI;
  const fmt = n => E.decimal(n, true);
  const media = matchMedia("(max-width: 680px)");
  let lang = /^zh\b/i.test(navigator.language) ? "zh" : "en";
  const zh = () => lang === "zh";
  const t = key => UI.dictionary[key][Number(zh())];
  let history = P.history(P.example("rain", lang));
  const project = () => history.value;
  let g, drawing, selection = null, drag = null, timer, lastHighlight;
  const dialog = $("dialog");
  const button = (key, image, attrs = "") =>
    '<button type="button" aria-label="' + t(key) + '" title="' + t(key) + '" ' + attrs + ">" + icon(image) + "</button>";
  function notice(message) {
    clearTimeout(timer);
    $("notice").textContent = message;
    $("notice").hidden = false;
    timer = setTimeout(() => { $("notice").hidden = true; }, 4000);
  }
  function problem(err) {
    const msg = err instanceof E.FlowError ? err.describe(lang) : String(err);
    if (dialog.open) {
      $("problem").textContent = msg;
      $("problem").hidden = false;
    } else notice(msg);
  }
  function commit(p, keep = false) {
    const changed = history.commit(p);
    if (!keep) selection = null;
    render();
    return changed;
  }
  function locale() {
    document.documentElement.lang = zh() ? "zh-CN" : "en";
    document.title = "FlowAtlas · " + t("studio");
    for (const el of document.querySelectorAll("[data-t]")) el.textContent = t(el.dataset.t);
    for (const el of document.querySelectorAll("[data-name]")) {
      el.setAttribute("aria-label", t(el.dataset.name));
      if (el.matches("button")) el.title = t(el.dataset.name);
    }
    $("lang").querySelector("span").textContent = zh() ? "EN" : "中文";
    $("lang").title = zh() ? "English" : "简体中文";
  }
  function draw(p = project()) {
    drag = null;
    $("tooltip").hidden = true;
    drawing = C.svg(p, g, { interactive: true, lang, vertical: media.matches });
    const svg = $("chart");
    svg.innerHTML = drawing.markup;
    lastHighlight = null;
    svg.style.minWidth = Math.ceil(drawing.width * (media.matches ? 0.75 : 0.72)) + "px";
    svg.style.maxWidth = media.matches ? "" : Math.round(drawing.width * 1.4) + "px";
    highlight(selection);
  }
  function render() {
    const p = project();
    g = E.graph(p.rows, p.order);
    $("rename").querySelector("span").textContent = p.title;
    const parts = zh() ? [g.columns.length + " 个阶段", g.nodes.length + " 个节点", g.links.length + " 条流向"] :
      [g.columns.length + " stages", g.nodes.length + " nodes", g.links.length + (g.links.length === 1 ? " flow" : " flows")];
    if (p.unit) parts.push((zh() ? "单位：" : "Unit: ") + p.unit);
    $("meta").textContent = parts.join("   ·   ");
    $("instructions").textContent = t(media.matches ? "narrowHint" : "hint");
    $("undo").disabled = !history.canUndo;
    $("redo").disabled = !history.canRedo;
    $("count").textContent = g.total.flagged;
    $("count").hidden = !g.total.flagged;
    renderDesign();
    renderAudit();
    renderSummary();
    draw();
  }
  function renderDesign() {
    const p = project();
    $("palettes").innerHTML = Object.entries(P.palettes).map(([id, palette]) => {
      const colors = [palette.colors[0][0], palette.colors[0][1], palette.colors[0][2],
        palette.colors[0][3], palette.colors[2][2], palette.colors[3][0]];
      return '<button data-palette="' + id + '" aria-pressed="' + (p.palette === id) + '">' +
        '<span class="swatch">' + colors.map(c => '<i style="background:' + c + '"></i>').join("") + "</span>" +
        palette.name[Number(zh())] + icon("tick") + "</button>";
    }).join("");
    for (const key of ["opacity", "bend"]) {
      $(key).value = p[key];
      updateRange(key);
    }
    for (const key of ["flags", "values"]) $(key).checked = p[key];
    $("stages").innerHTML = p.stages.map((s, i) => {
      const hint = t("stage") + " " + (i + 1);
      return '<label><span>0' + (i + 1) + '</span><input aria-label="' + hint + '" placeholder="' + hint +
        '" value="' + esc(s) + '" data-stage="' + i + '"></label>';
    }).join("") + '<button id="reset">' + icon("undo") + t("reset") + "</button>";
    $("reset").disabled = JSON.stringify(p.order) === JSON.stringify(E.graph(p.rows).order);
  }
  function updateRange(key) {
    const range = $(key);
    const fill = (Number(range.value) - Number(range.min)) / (Number(range.max) - Number(range.min));
    range.style.setProperty("--fill", (100 * fill) + "%");
    $(key + "Val").value = range.value + "%";
  }
  function renderAudit() {
    const totals = g.total;
    const cell = n => "<span>" + fmt(n) + "</span>";
    const row = n => {
      const kind = ["loss", "gap"].includes(n.kind);
      return '<button data-audit="' + n.id + '"><strong>' + esc(n.name) + "</strong>" +
        cell(n.input) + cell(n.output) + '<span class="' + n.kind + '">' +
        (kind ? fmt(n.delta) : (n.kind === "balanced" ? "0" : "—")) + "</span></button>";
    };
    const equation = fmt(totals.source) + " + " + fmt(totals.gap) + " = " + fmt(totals.sink) + " + " + fmt(totals.loss);
    $("audit").innerHTML = '<div class="equation"><b>' + t("identity") + "</b><p>" + equation + "</p></div><p>" +
      t(totals.flagged ? "auditHint" : "balancedAll") + '</p><div class="audit-grid">' +
      '<div class="keys">' + ["node", "in", "out", "delta"].map(k => "<span>" + t(k) + "</span>").join("") + "</div>" +
      g.columns.map((col, i) => "<h3>" + esc(project().stages[i] || t("stage") + " " + (i + 1)) + "</h3>" +
        col.map(id => row(g.nodes[id])).join("")).join("") + "</div>";
  }
  function renderSummary() {
    const summary = $("summary");
    const p = project(), unit = p.unit ? " <small>" + esc(p.unit) + "</small>" : "";
    const stat = (key, n, symbol, style = "") => '<div class="stat ' + style + '"><span>' +
      (symbol ? icon(symbol) : "") + t(key) + "</span><b>" + fmt(n) + unit + "</b></div>";
    summary.classList.toggle("focused", !!selection);
    for (const row of $("audit").querySelectorAll("[data-audit]"))
      row.setAttribute("aria-pressed", selection?.type === "node" && selection.id === +row.dataset.audit);
    if (!selection) {
      summary.innerHTML = stat("supplied", g.total.source, "in") + stat("delivered", g.total.sink, "out") +
        stat("loss", g.total.loss, "minus", "loss") + stat("gap", g.total.gap, "plus", "gap");
      return;
    }
    let html;
    if (selection.type === "node") {
      const n = g.nodes[selection.id];
      const col = g.columns[n.stage], i = col.indexOf(n.id);
      const earlier = media.matches ? "left" : "up", later = media.matches ? "right" : "down";
      html = '<div class="pick"><strong>' + esc(n.name) + "</strong><div>" +
        button(earlier, earlier, 'data-shift="-1" ' + (i === 0 ? "disabled" : "")) +
        button(later, later, 'data-shift="1" ' + (i === col.length - 1 ? "disabled" : "")) +
        "</div></div>" + stat("in", n.input) + stat("out", n.output) +
        (n.kind === "gap" || n.kind === "loss" ? stat(n.kind, Math.abs(n.delta), null, n.kind) :
          '<strong class="kind">' + t(n.kind) + "</strong>");
    } else {
      const e = g.links[selection.id];
      html = '<strong class="route">' + esc(g.nodes[e.a].name) + " → " + esc(g.nodes[e.b].name) +
        "</strong>" + stat("value", e.value) + '<div class="records">' + t("rows") + ": " + e.records.join(", ") + "</div>";
    }
    summary.innerHTML = html + button("dismiss", "close", 'id="dismiss"');
  }
  function target(el) {
    const node = el.closest("[data-node]"), link = el.closest("[data-link]");
    return node ? { type: "node", id: +node.dataset.node } : link ? { type: "link", id: +link.dataset.link } : null;
  }
  function highlight(item) {
    const key = [item?.type, item?.id, selection?.type, selection?.id].join(":");
    if (key === lastHighlight) return;
    lastHighlight = key;
    const liveNodes = new Set(), liveLinks = new Set();
    if (item) {
      const n = g.nodes[item.id];
      const edges = item.type === "link" ? [item.id] : n.incoming.concat(n.outgoing);
      for (const i of edges) {
        liveLinks.add(i);
        liveNodes.add(g.links[i].a);
        liveNodes.add(g.links[i].b);
      }
    }
    for (const el of $("chart").querySelectorAll(".node,.link")) {
      const q = target(el);
      const active = (q.type === "node" ? liveNodes : liveLinks).has(q.id);
      el.classList.toggle("dim", !!item && !active);
      el.classList.toggle("hot", !!item && active);
      el.setAttribute("aria-pressed", selection?.type === q.type && selection.id === q.id);
    }
  }
  function select(item) {
    selection = item;
    $("tooltip").hidden = true;
    renderSummary();
    highlight(item);
  }
  function toggle(item) {
    select(item && item.type === selection?.type && item.id === selection.id ? null : item);
  }
  function move(id, index) {
    const n = g.nodes[id];
    if (!n || index < 0 || index >= g.columns[n.stage].length) return;
    selection = { type: "node", id };
    commit(P.move(project(), n.stage, n.name, index), true);
    $("chart").querySelector('[data-node="' + id + '"]').focus({ preventScroll: true });
  }
  $("chart").addEventListener("keydown", ev => {
    const item = target(ev.target);
    if (!item) return;
    if (ev.key === " " || ev.key === "Enter") {
      ev.preventDefault();
      toggle(item);
    } else if (item.type === "node" && /^Arrow/.test(ev.key)) {
      ev.preventDefault();
      const n = g.nodes[item.id];
      const offset = ["ArrowLeft", "ArrowUp"].includes(ev.key) ? -1 : 1;
      move(n.id, g.columns[n.stage].indexOf(n.id) + offset);
    }
  });
  $("chart").addEventListener("pointerdown", ev => {
    const item = target(ev.target);
    if (!ev.isPrimary || ev.button !== 0 || item?.type !== "node") return;
    const layer = $("chart");
    layer.setPointerCapture(ev.pointerId);
    drag = { item, x: ev.clientX, y: ev.clientY, dest: null, pointer: ev.pointerId };
    $("tooltip").hidden = true;
  });
  $("chart").addEventListener("pointermove", ev => {
    if (drag) {
      if (ev.pointerId !== drag.pointer || Math.hypot(ev.clientX - drag.x, ev.clientY - drag.y) < 6) return;
      const svg = $("chart").firstElementChild;
      const { x, y } = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(svg.getScreenCTM().inverse());
      const axis = drawing.layout.vertical ? x : y;
      const ids = g.columns[g.nodes[drag.item.id].stage];
      const distance = id => Math.abs(drawing.layout.points[id].c - axis);
      const nearest = ids.reduce((a, b) => distance(a) < distance(b) ? a : b);
      drag.dest = ids.indexOf(nearest);
      for (const el of svg.querySelectorAll(".node")) el.classList.toggle("drop", +el.dataset.node === nearest);
      return;
    }
    if (ev.pointerType === "touch") return;
    const item = target(ev.target);
    highlight(item || selection);
    const tip = $("tooltip");
    tip.hidden = !item;
    if (!item) return;
    tip.textContent = ev.target.closest(".node,.link").getAttribute("aria-label");
    tip.style.left = Math.max(6, Math.min(ev.clientX + 14, innerWidth - tip.offsetWidth - 9)) + "px";
    tip.style.top = Math.max(6, Math.min(ev.clientY + 17, innerHeight - tip.offsetHeight - 8)) + "px";
  });
  $("chart").addEventListener("pointerleave", () => {
    $("tooltip").hidden = true;
    highlight(selection);
  });
  $("chart").addEventListener("pointercancel", () => {
    drag = null;
    $("chart").querySelectorAll(".drop").forEach(el => el.classList.remove("drop"));
  });
  $("chart").addEventListener("pointerup", ev => {
    if (drag && drag.pointer === ev.pointerId) {
      const { item, dest } = drag;
      drag = null;
      if (dest === null) toggle(item);
      else move(item.id, dest);
    } else if (!drag && ev.isPrimary && ev.button === 0) toggle(target(ev.target));
  });
  $("summary").addEventListener("click", ev => {
    const el = ev.target.closest("button");
    if (!el) return;
    if (el.id === "dismiss") select(null);
    else {
      const n = g.nodes[selection.id];
      move(n.id, g.columns[n.stage].indexOf(n.id) + +el.dataset.shift);
    }
  });
  function tab(audit) {
    $("designTab").setAttribute("aria-pressed", !audit);
    $("auditTab").setAttribute("aria-pressed", audit);
    $("design").hidden = audit;
    $("audit").hidden = !audit;
  }
  $("designTab").onclick = () => tab(false);
  $("auditTab").onclick = () => tab(true);
  $("audit").onclick = ev => {
    const el = ev.target.closest("[data-audit]");
    if (!el) return;
    const id = +el.dataset.audit;
    select({ type: "node", id });
    $("chart").querySelector('[data-node="' + id + '"]').scrollIntoView({ block: "nearest", inline: "nearest" });
  };
  $("palettes").onclick = ev => {
    const el = ev.target.closest("button");
    if (!el) return;
    commit({ ...project(), palette: el.dataset.palette }, true);
    $("palettes").querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
  };
  for (const key of ["bend", "opacity"]) {
    $(key).oninput = () => { updateRange(key); draw({ ...project(), [key]: +$(key).value }); };
    $(key).onchange = () => commit({ ...project(), [key]: +$(key).value }, true);
  }
  for (const key of ["flags", "values"]) {
    $(key).onchange = () => commit({ ...project(), [key]: $(key).checked }, true);
  }
  $("stages").onchange = ev => {
    const el = ev.target, i = +el.dataset.stage;
    if (!Number.isInteger(i)) return;
    const stages = project().stages.slice();
    stages[i] = el.value;
    try {
      // Do not replace sibling inputs on blur: the next focus/click may be going to one of them.
      history.commit({ ...project(), stages });
      el.value = project().stages[i];
      $("undo").disabled = !history.canUndo;
      $("redo").disabled = !history.canRedo;
      renderAudit();
      draw();
    } catch (err) { el.value = project().stages[i]; problem(err); }
  };
  $("stages").onkeydown = ev => { if (ev.key === "Enter" && ev.target.matches("input")) ev.target.blur(); };
  $("stages").onclick = ev => {
    if (ev.target.closest("#reset")) {
      if (commit({ ...project(), order: E.graph(project().rows).order }, true)) notice(t("restored"));
    }
  };

  // Dialog drafts stay local until every field passes the same validation as an imported project.
  function modal(title, markup, apply, label = "apply") {
    $("dialogTitle").textContent = t(title);
    $("body").innerHTML = markup;
    $("problem").hidden = true;
    $("footer").hidden = !apply;
    $("footer").innerHTML = apply ?
      '<button id="cancel">' + t("cancel") + '</button><button id="apply" class="primary">' + t(label) + "</button>" : "";
    if (apply) {
      $("cancel").onclick = () => dialog.close();
      $("apply").onclick = () => {
        try { apply(); dialog.close(); }
        catch (err) { problem(err); }
      };
    }
    dialog.classList.toggle("wide", title === "edit");
    if (!dialog.open) dialog.showModal();
    $("body").scrollTop = 0;
  }
  $("close").onclick = () => dialog.close();
  $("rename").onclick = () => {
    const p = project();
    modal("rename", '<label class="field">' + t("title") + '<input id="titleField" value="' + esc(p.title) +
      '"></label><label class="field">' + t("unit") + '<input id="unitField" value="' + esc(p.unit) +
      '"></label><p>' + t("projectHint") + "</p>",
    () => commit({ ...p, title: $("titleField").value, unit: $("unitField").value }, true));
    $("titleField").select();
  };
  $("examples").onclick = () => {
    const text = P.stories.map(s => '<button class="option" data-story="' + s.id + '">' +
      '<span class="mini">' + P.palettes[s.palette].colors[0].slice(0, 4).map(c => '<i style="background:' + c + '"></i>').join("") +
      '</span><span><b>' + esc(s.title[Number(zh())]) + "</b><small>" + esc(s.blurb[Number(zh())]) +
      "</small></span>" + icon("right") + "</button>").join("");
    modal("examples", text + '<button id="blank">' + icon("plus") + t("new") + '</button><p>' + t("exampleHint") + "</p>");
    for (const el of $("body").querySelectorAll("[data-story]")) el.onclick = () => {
      commit(P.example(el.dataset.story, lang));
      dialog.close();
    };
    $("blank").onclick = () => editor(true);
  };
  function editor(fresh = false) {
    const p = project();
    let mode = "table";
    const names = ["source", "target", "value"];
    const body = '<div class="modes"><button id="asTable" aria-pressed="true">' + t("table") +
      '</button><button id="asText" aria-pressed="false">' + t("paste") + '</button><button id="clear">' + t("clear") +
      '</button></div><p>' + t("limits") + '</p><div id="grid"><div class="row keys"><span>#</span>' +
      names.map(n => "<span>" + t(n) + "</span>").join("") + '</div><div id="rows"></div></div>' +
      '<div id="delimited" hidden><label for="raw">' + t("delimited") + '</label><textarea spellcheck="false" id="raw"></textarea></div>' +
      '<datalist id="names">' + (fresh ? "" : g.nodes.map(n => '<option value="' + esc(n.name) + '"></option>').join("")) + "</datalist>";
    const read = () => mode === "text" ? E.parse($("raw").value) :
      [...$("rows").children].map(row => [...row.querySelectorAll("input")].map(el => el.value));
    const addRow = values => {
      const row = document.createElement("div");
      row.className = "row";
      row.innerHTML = "<span></span>" + values.map((value, i) => '<input value="' +
        esc(value.replace(/[\t\r\n]+/g, " ")) + '" ' + (i === 2 ? 'inputmode="decimal"' : 'list="names"') +
        ' autocomplete="off">').join("") + button("remove", "delete");
      $("rows").appendChild(row);
      return row;
    };
    function numberRows() {
      [...$("rows").children].forEach((row, i) => {
        row.firstElementChild.textContent = i + 1;
        row.querySelectorAll("input").forEach((el, k) => el.setAttribute("aria-label", t(names[k]) + " " + (i + 1)));
        row.querySelector("button").setAttribute("aria-label", t("remove") + " " + (i + 1));
      });
      $("add").disabled = $("rows").childElementCount >= E.limits.rows;
    }
    function fill(rows) {
      $("rows").replaceChildren();
      rows.forEach(addRow);
      numberRows();
    }
    function modeTo(next) {
      if (mode === next) return;
      $("problem").hidden = true;
      const text = next === "text";
      try {
        if (text) $("raw").value = E.toCSV(read());
        else fill(read());
      } catch (err) { problem(err); return; }
      mode = next;
      $("grid").hidden = $("add").hidden = text;
      $("delimited").hidden = !text;
      $("asTable").setAttribute("aria-pressed", !text);
      $("asText").setAttribute("aria-pressed", text);
      if (text) $("raw").select();
    }
    modal("edit", body, () => {
      try {
        const rows = read();
        commit(fresh ? P.fromRows(rows, t("newTitle")) : P.replaceRows(p, rows));
      } catch (err) {
        if (mode === "table" && err.row) {
          const row = $("rows").children[err.row - 1];
          if (row) {
            row.classList.add("invalid");
            row.scrollIntoView({ block: "center" });
          }
        }
        throw err;
      }
    }, "draw");
    $("footer").insertAdjacentHTML("afterbegin", '<button id="add">' + icon("plus") + t("add") + "</button>");
    $("asText").onclick = () => modeTo("text");
    $("asTable").onclick = () => modeTo("table");
    $("add").onclick = () => {
      addRow(["", "", ""]).querySelector("input").focus();
      numberRows();
    };
    $("clear").onclick = () => {
      $("problem").hidden = true;
      if (mode === "text") { $("raw").value = ""; $("raw").focus(); }
      else { fill([["", "", ""]]); $("rows").querySelector("input").focus(); }
    };
    $("rows").onclick = ev => {
      if (!ev.target.closest("button")) return;
      ev.target.closest(".row").remove();
      numberRows();
    };
    $("rows").oninput = ev => {
      ev.target.closest(".row").classList.remove("invalid");
      $("problem").hidden = true;
    };
    $("raw").oninput = () => { $("problem").hidden = true; };
    fill(fresh ? [["", "", ""]] : p.rows);
  }
  $("edit").onclick = () => editor();
  function download(blob, suffix) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.download = "flowatlas-" + [...project().title.replace(/[^\p{L}\p{N}_-]+/gu, "-")].slice(0, 44).join("") + suffix;
    a.href = url;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 15000);
  }
  $("save").onclick = () => download(new Blob([JSON.stringify(project(), null, 2) + "\n"],
    { type: "application/json;charset=utf-8" }), ".json");
  $("open").onclick = () => $("file").click();
  $("file").onchange = async () => {
    const file = $("file").files[0];
    $("file").value = "";
    if (!file) return;
    try {
      if (file.size > E.limits.bytes) throw new E.FlowError("file");
      if (!/\.(json|csv|tsv)$/i.test(file.name)) throw new Error();
      const text = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
      const title = [...file.name.replace(/\.[^.]+$/, "").trim()].slice(0, E.limits.title).join("") || t("newTitle");
      const next = /\.json$/i.test(file.name) ? P.read(text) : P.fromRows(E.parse(text), title);
      commit(next);
      notice(t("reopened") + " · " + next.title);
    } catch (err) {
      problem(err instanceof E.FlowError ? err : t("badFile"));
    }
  };
  async function raster(blob, width, height) {
    const url = URL.createObjectURL(blob);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      canvas.getContext("2d").drawImage(image, 0, 0, width, height);
      const result = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
      if (!result) throw new Error();
      return result;
    } finally { URL.revokeObjectURL(url); }
  }
  $("export").onclick = () => {
    const art = C.svg(project(), g, { lang });
    const blob = new Blob([art.markup], { type: "image/svg+xml;charset=utf-8" });
    const option = (format, key, scale) => '<button class="option" id="' + format +
      '"><span><b>' + format.toUpperCase() + "</b><small>" + t(key) + " · " + art.width * scale +
      " × " + art.height * scale + " px</small></span>" + icon("download") + "</button>";
    const balance = '<button class="option" id="balanceCSV"><span><b>CSV</b><small>' +
      t("balanceSheet") + "</small></span>" + icon("download") + "</button>";
    modal("export", option("svg", "vector", 1) + option("png", "raster", 2) + balance + "<p>" + t("exportHelp") + "</p>");
    $("balanceCSV").onclick = () => {
      download(new Blob([P.balanceCSV(project(), lang)], { type: "text/csv;charset=utf-8" }), ".balance.csv");
      dialog.close();
    };
    $("svg").onclick = () => { download(blob, ".svg"); dialog.close(); };
    $("png").onclick = async () => {
      const el = $("png");
      el.disabled = true;
      try {
        const png = await raster(blob, art.width * 2, art.height * 2);
        if (el.isConnected && dialog.open) { download(png, ".png"); dialog.close(); }
      } catch { problem(t("failed")); }
      finally { el.disabled = false; }
    };
  };
  function revise(action) {
    if (!history[action]()) return;
    selection = null;
    render();
  }
  $("undo").onclick = () => revise("undo");
  $("redo").onclick = () => revise("redo");
  $("expand").onclick = () => {
    const expanded = $("workspace").classList.toggle("expanded");
    const name = expanded ? "collapse" : "expand";
    $("expand").innerHTML = icon(name) + '<span data-t="' + name + '">' + t(name) + "</span>";
    $("expand").dataset.name = name;
    $("expand").title = t(name);
    $("expand").setAttribute("aria-label", t(name));
  };
  $("lang").onclick = () => {
    // Do not translate user data. Only localize the untouched initial example.
    const starter = !history.canUndo && !history.canRedo &&
      JSON.stringify(project()) === JSON.stringify(P.example("rain", lang));
    lang = zh() ? "en" : "zh";
    if (starter) history = P.history(P.example("rain", lang));
    locale();
    render();
  };
  document.addEventListener("keydown", ev => {
    if (dialog.open) return;
    if (ev.key === "Escape") {
      if (selection) select(null);
      else if ($("workspace").classList.contains("expanded")) $("expand").click();
    }
    if ((!ev.ctrlKey && !ev.metaKey) || ev.altKey) return;
    const key = ev.key.toLowerCase();
    if (key === "s") {
      ev.preventDefault();
      if (ev.target.matches("input")) ev.target.blur();
      $("save").click();
    } else if (!ev.target.matches("input,textarea") && (key === "z" || key === "y")) {
      ev.preventDefault();
      revise(key === "y" || ev.shiftKey ? "redo" : "undo");
    }
  });
  for (const el of document.querySelectorAll("[data-icon]")) el.innerHTML = icon(el.dataset.icon);
  media.addEventListener("change", render);
  locale();
  render();
})(window.FlowAtlas, window.FlowProjects, window.FlowChart, window.FlowUI);
