# FlowAtlas model / 数据模型

The engine uses **integer thousandths** for every amount, node total and difference. Floating point enters only when assigning coordinates. All examples are invented. See [the rain project](../examples/rain.json) or [the Chinese variant](../examples/rain.zh-CN.json).

## 1. Records → graph

`FlowAtlas.parse(text)` returns three-string records. It consumes an optional UTF-8 BOM and optional English or Chinese header, accepts LF, CRLF or CR, and skips blank lines. The first comma or tab outside quotes sets the delimiter. A quoted field starts with a double quote and must be followed by the delimiter, a line ending or end of input. Double quotes within it must be doubled. Syntax errors count logical records including the header; graph validation counts data records without the header.

`graph(rows, order?)` trims names, replaces runs of line breaks and tabs with spaces and applies Unicode NFC. Other ASCII control codes, unpaired surrogates and invalid XML characters are rejected. Names are global, case-sensitive keys in a Map. Parallel records share a ribbon but retain their one-based indexes in `link.records`.

Every value must match a sequence of decimal digits followed by an optional decimal point and one to three digits, after trimming. It is converted directly from the two digit groups, not rounded from a floating point amount. One row contributes at most 10¹² thousandths; even all 256 rows combined cannot exceed 2.56 × 10¹⁴, below the exact integer limit of JavaScript numbers.

## 2. Accounting

For a node with incoming sum **I** and outgoing sum **O**:

| Role | Condition | Contribution |
| --- | --- | --- |
| Source | I = 0 | O to source total |
| Sink | O = 0 | I to delivered total |
| Intermediate | I > O > 0 | I − O to loss |
| Intermediate | O > I > 0 | O − I to gap |
| Intermediate | I = O > 0 | No discrepancy |

All rows are positive, so there are no isolated nodes. Each link contributes once to the sum of inputs and once to the sum of outputs. Separating the endpoint terms gives:

**source + gap = delivered + loss**

The equality is a bookkeeping identity, not evidence that the observations are correct. For example, an explicit edge to a waste sink counts as delivered to that sink. An unrecorded difference at a processing stage counts as a loss or gap. The chart does not infer physical causes or manufacture compensating links.

## 3. Graph → geometry

- A topological traversal propagates the longest upstream distance to each node. All sinks then move to the last stage. If unprocessed nodes remain, following unconsumed predecessors identifies a concrete cycle to report. Self-loops are diagnosed earlier.
- Within each stage the initial order is first appearance. Manual edits change only the permutation. Each bar represents `max(I, O)`. A link spanning multiple stages reserves a separate through-lane below the visible nodes at each skipped stage.
- The engine searches for one scale factor shared by the whole diagram. For every stage the sum of `max(labelSlot, nodeSize × scale)`, inter-node gaps and through-lane thickness must fit. A tiny node gets a larger label slot, **not** fabricated flow. Subpixel links may be hard to see.
- Incident ribbons follow their neighbors' transverse positions; cubic segments join the two boundaries. Reordering can reduce crossings, but the engine does not guarantee a crossing minimum. The vertical layout swaps the two logical axes and recomputes spacing for phone labels.
- Browser labels use local font measurement and grapheme-aware ellipses. If two clipped labels coincide, their numeric node indexes are prefixed. The selection, tooltips and audit list preserve complete names. SVG contains live text and uses system fonts; exact type metrics may differ across machines. PNG freezes the rendered result.

## 4. Version 1 project

```json
{
  "format": "FlowAtlas",
  "version": 1,
  "title": "Tank ledger",
  "unit": "m³",
  "stages": ["From", "Storage", "Use"],
  "rows": [["Roof", "Tank", "10.25"], ["Tank", "Garden", "10"]],
  "order": [["Roof"], ["Tank"], ["Garden"]],
  "palette": "estuary",
  "bend": 50,
  "opacity": 56,
  "values": true,
  "flags": true
}
```

The unit is a display string. Values in `rows` must be **decimal strings**, not JSON numbers. The `order` array is optional on import and must be a permutation of that stage's names when given. There must be one stage caption per column; an empty caption shows the localized default. Palette names: `estuary`, `orchard`, `solstice`, `blueprint`. Bend and opacity are integers in [10, 80] and [15, 95] respectively. Unknown properties are discarded. Input is validated again on every open. The version number, not the filename, identifies the schema.

## 中文速览

解析器先识别引号外的逗号或制表符，保留空白行以外的逻辑记录。语法诊断包含表头，数据校验与流带编号只计算数据行。清理节点名并做 NFC 规范化之后，同名节点合并，同起终点的多行记录汇总成一条流带。数值按十进制两部分直接换算为整数千分单位；上限内的合计不会超过安全整数范围。

拓扑遍历按最长上游路径分层，将所有终点放到最后一列。遇到环，沿未处理的上游边反向追溯，给出一条真实循环。跨层流带在中间阶段预留独立空间；整张图共享换算比例，标签最小间距不会改变流带数值。允许手动调整同层顺序，不承诺自动消除所有交叉。

中间节点流入多于流出记作损耗，流出多于流入记作缺口。**来源合计 + 缺口 = 去向合计 + 损耗** 是账面恒等式，不代表原始记录无误。JSON 中数值必须是十进制字符串，阶段名称数组与列数相同，排序数组可省略；若提供，则必须逐列完整列出该阶段的所有节点且不能重复。
