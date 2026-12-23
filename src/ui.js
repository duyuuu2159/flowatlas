/* Bilingual vocabulary and shared icon grammar. */
(function (root) {
  "use strict";
  const dictionary = {
    studio: ["Sankey studio", "桑基图工作室"], project: ["Project", "项目"],
    examples: ["Examples", "示例"], open: ["Open", "打开"], openHelp: ["Open CSV, TSV or JSON", "打开 CSV、TSV 或 JSON"],
    save: ["Save", "保存"], saveHelp: ["Save project as JSON", "保存项目为 JSON"], export: ["Export", "导出"],
    canvas: ["Diagram", "流向图"], rename: ["Edit title and unit", "编辑标题与单位"], edit: ["Edit data", "编辑数据"],
    undo: ["Undo (Ctrl+Z)", "撤销 (Ctrl+Z)"], redo: ["Redo (Ctrl+Shift+Z)", "重做 (Ctrl+Shift+Z)"],
    expand: ["Expand", "放大"], collapse: ["Restore", "还原"], design: ["Design", "设计"], audit: ["Balance", "核对"],
    palette: ["Color palette", "图表配色"], flow: ["Appearance", "图表样式"], bend: ["Curvature", "曲率"],
    opacity: ["Opacity", "不透明度"], values: ["Node values", "显示节点数值"], flags: ["Balance markers", "标记损耗与缺口"],
    stages: ["Stage names", "阶段名称"], close: ["Close", "关闭"], stage: ["Stage", "阶段"],
    source: ["Source", "来源"], target: ["Target", "去向"], value: ["Value", "数值"],
    title: ["Title", "标题"], unit: ["Unit", "单位"], cancel: ["Cancel", "取消"], apply: ["Apply", "应用"],
    table: ["Table", "编辑表格"], paste: ["CSV / TSV", "CSV / TSV"], add: ["Add row", "添加行"],
    remove: ["Delete row", "删除行"], clear: ["Clear", "清空"], draw: ["Draw diagram", "绘制图表"],
    delimited: ["Paste three columns: source, target, value. Header optional. Use commas or tabs.", "粘贴来源、去向、数值三列，用逗号或制表符分隔，表头可选。"],
    limits: ["1–256 rows · Positive values, up to 3 decimals · No cycles", "1–256 行 · 正数，最多 3 位小数 · 不支持循环"],
    newTitle: ["Untitled diagram", "未命名流向图"], new: ["Start with blank data", "使用空白数据新建"],
    exampleHint: ["Illustrative data. You can undo switching examples.", "以下为虚构数据，切换后可撤销。"],
    hint: ["Drag bars to reorder · Select a node or flow to inspect", "拖动节点重排 · 点选节点或流带查看详情"],
    narrowHint: ["Tap a node to inspect or move", "轻触节点查看或调整顺序"],
    in: ["In", "流入"], out: ["Out", "流出"], loss: ["Loss", "损耗"], gap: ["Gap", "缺口"],
    supplied: ["Source total", "来源合计"], delivered: ["Delivered", "去向合计"],
    balanced: ["Balanced", "平衡"], sink: ["Sink", "终点"], node: ["Node", "节点"], delta: ["In − Out", "流入 − 流出"],
    balancedAll: ["All intermediate nodes balance.", "所有中间节点流入与流出相等。"],
    auditHint: ["Loss: more in than out. Gap: more out than in. Endpoints are excluded.", "流入多于流出为损耗，流出多于流入为缺口。起终点不计入差异。"],
    identity: ["Source + Gap = Delivered + Loss", "来源 + 缺口 = 去向 + 损耗"],
    up: ["Move up", "上移"], down: ["Move down", "下移"], left: ["Move left", "左移"], right: ["Move right", "右移"],
    dismiss: ["Clear selection", "取消选择"], inspect: ["Inspect", "查看"], rows: ["Rows", "记录"],
    balanceSheet: ["Node balances and row numbers", "节点核对表与原始行号"],
    exportHelp: ["Full diagram or all nodes. CSV row numbers start at 1 after the header.",
      "图片含完整横向图表，核对表含所有节点。行号从首条数据算起，不含表头。"],
    vector: ["Editable vector artwork", "可编辑矢量图"], raster: ["High-resolution image", "高清位图"],
    failed: ["Could not create this file. Try SVG instead.", "生成文件失败，请尝试 SVG 格式。"],
    badFile: ["Choose a UTF-8 CSV, TSV or FlowAtlas JSON file.", "请选择 UTF-8 的 CSV、TSV 或 FlowAtlas JSON 文件。"],
    reopened: ["Opened locally", "已从本地打开"], projectHint: ["Only on this device. Save JSON to keep your changes after reloading.",
      "数据仅在本机处理。刷新页面前请保存 JSON，便于继续编辑。"],
    reset: ["Reset order", "重置顺序"], restored: ["Default order restored", "已恢复默认顺序"]
  };
  const icons = {
    grid: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
    globe: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM2 12h20M12 2c-6 6-6 14 0 20 6-6 6-14 0-20Z",
    folder: "M3 18V6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v2M3 18l2.5-7H22l-2.5 8a2 2 0 0 1-2 1H5a2 2 0 0 1-2-2Z",
    save: "M4 3h13l4 4v13a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1ZM8 21v-8h8v8M8 3v6h7V3",
    download: "M12 3v12m-5-5 5 5 5-5M3 15v4a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4",
    pencil: "m4 15 11-11c3-3 7 1 4 4L8 19l-5 1Zm9-9 4 4",
    table: "M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM3 9h18M3 15h18M9 9v12",
    undo: "M9 5 3 11l6 6M3 11h10q8 0 8 8", redo: "m15 5 6 6-6 6m6-6H11q-8 0-8 8",
    expand: "M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6", collapse: "M9 3v6H3M21 9h-6V3M15 21v-6h6M3 15h6v6",
    sliders: "M3 7h4m4 0h10M3 17h10m4 0h4M7 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0Zm6 10a2 2 0 1 0 4 0 2 2 0 1 0-4 0Z",
    balance: "M4 6h16M12 3v18m-5 0h10M5 6l-3 8h6L5 6Zm14 0-3 8h6l-3-8ZM2 14q3 5 6 0m8 0q3 5 6 0",
    close: "M6 6l12 12M6 18 18 6", tick: "M5 12l5 5L20 7",
    in: "M3 12h13m-5-5 5 5-5 5M15 4h5v16h-5", out: "M21 12H8m8-5 5 5-5 5M9 4H4v16h5",
    plus: "M4 12h16M12 4v16", minus: "M4 12h16",
    delete: "M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7",
    up: "m5 12 7-7 7 7M12 5v14", down: "m5 12 7 7 7-7M12 19V5",
    left: "m12 5-7 7 7 7M5 12h14", right: "m12 5 7 7-7 7M19 12H5"
  };
  function icon(id) {
    return '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="' + icons[id] + '"/></svg>';
  }
  root.FlowUI = { dictionary, icon };
})(globalThis);
