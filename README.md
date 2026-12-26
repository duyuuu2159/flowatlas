> **Development has moved.** [Open the maintained project](https://github.com/duyuuu2159/duyu-offline/tree/main/apps/flowatlas). This repository preserves the original versions and history.

# FlowAtlas

[简体中文](README.zh-CN.md) · [Examples](examples/) · [Layout & file format](docs/model.md) · [MIT](LICENSE)

**Turn three columns of data into a Sankey diagram, then check where the numbers stop adding up.** FlowAtlas runs entirely on your device. No account, server, remote fonts, analytics or third-party runtime dependencies.

![FlowAtlas desktop studio showing a four-stage rainwater network](docs/studio-en.png)

## Start with the rain

Double-click **index.html** in the source folder or open a standalone **flowatlas.html** build. Use a modern browser with JavaScript, SVG, native dialogs and `Intl.Segmenter`. The top bar switches between English and simplified Chinese.

1. Open **Balance** and select **Cisterns**. The three incoming ribbons carry 3,950 m³. The outgoing ribbons account for 3,800 m³. The difference is a **150 m³ loss**.
2. Select **Biofilter**. Here 2,150 m³ arrive, but 2,200 m³ leave. That **50 m³ gap** is not an extra source automatically invented by the chart.
3. Clear the selection. The district collected 10,000 m³ and delivered 9,900 m³. Merely subtracting the two would hide one of the discrepancies: **10,000 + 50 = 9,900 + 150**.

[See the selected node](docs/balance-en.png) · [Open the exported SVG](docs/rain.svg) · [Load the project](examples/rain.json)

## Make your own

**Export → CSV** writes a UTF-8 node balance sheet in diagram order. Intermediate deltas are inflow minus outflow; sources and sinks have no delta. Incoming and outgoing references are one-based editor rows, including duplicates. Formula-like labels get a leading apostrophe. Save JSON to reopen the diagram; the balance sheet is not a three-column import file.

- **Examples → Start with blank data** creates a new diagram. **Edit data** changes the current one: add or remove table rows, or switch to **CSV / TSV** and paste. **Open** reads a local CSV, TSV or project JSON. Invalid data leaves the previous diagram intact.
- Click the title to set a name and unit. In **Design**, change stage captions, choose one of four palettes and tune curvature, opacity, node values and discrepancy markers.
- Click a ribbon to see its value and original row numbers. Click a bar to highlight its immediate neighbors and inspect inputs and outputs. Drag within the stage to reorder, or use the move buttons. **Reset order** restores first appearance.
- **Save** downloads editable JSON. **Export** downloads a standalone SVG or a white-background 2× PNG with title and balance totals. Exports always use the full horizontal layout, not the current selection or scroll position.

**Save before closing.** The studio keeps up to 40 undo steps in memory, but has no autosave. Reopening JSON restores the diagram, not the session history, language or selection. Switching interface language does not translate your own data.

### Input contract

```csv
source,target,value
"Roof, east",Tank,12.375
Roof west,Tank,7.625
Tank,Garden,19.5
```

The tank receives 20 and sends 19.5, so its loss is 0.5. Both the English header above and `来源,去向,数值` are optional. Use UTF-8, commas or tabs, and double quotes for fields containing delimiters or line breaks. Double a literal quote inside a quoted field. A repeated source/target pair becomes one ribbon; the source rows remain editable.

| Limit | Behavior |
| --- | --- |
| 512 KiB per input, 1–256 data rows | Exactly three fields. No spreadsheet formulas or unit conversion. |
| 64 distinct nodes, 8 stages, 12 nodes per stage | Only directed acyclic graphs. A self-loop or cycle is rejected with a diagnostic. |
| 0.001 to 1,000,000,000 per row | Positive base-10 amounts, decimal point, up to 3 fractional digits. No signs, exponents or thousands separators. Calculations use exact integer thousandths. |
| 64 code points per node name | Names are case sensitive after whitespace cleanup and Unicode NFC normalization. Reuse a name only for the same node. |
| 80 for the title, 24 for stage captions, 16 for the unit | Long labels may be ellipsized. Select the node or use Balance to read its full name. |

Bars use the larger of inflow and outflow. The minus and plus markers indicate unexplained loss and missing input at **intermediate nodes**. They are accounting flags, not a diagnosis. Very small ribbons can be subpixel; Balance and the table retain the exact values.

### Keyboard and mobile

<img src="docs/mobile-en.png" alt="FlowAtlas with a vertical layout on a phone" width="310">

At 680 px and below the flow runs top to bottom. Dense charts scroll inside the canvas. Tap a node and use the arrows to move it. Tab to bars or ribbons; Enter or Space selects, arrow keys move a focused node, and Escape clears selection or closes a dialog. Ctrl/Cmd+Z undoes, Ctrl/Cmd+Shift+Z redoes, and Ctrl/Cmd+S saves the project outside dialogs.

### More stories

All examples are original, illustrative datasets, not readings from real systems.

- [After the night market](examples/night-market.csv): 420.5 kg of leftovers, two bakery deliveries with the same route and a quoted comma in a name. No discrepancy.
- [One orbit of sunlight](examples/solar-orbit.tsv): a 126 Wh satellite energy budget. Several links skip a stage; energy explicitly routed to **Losses** is an accounted-for endpoint.
- [一场雨的去向](examples/rain.zh-CN.json): Chinese project with custom stage captions. The built-in **Examples** menu also provides localized versions of all three stories.

## Develop

Node 20+ with full ICU. The core and build tools use only the standard library.

```sh
npm test
node tools/inline.cjs flowatlas.html
npm pack --dry-run
```

The builder embeds all styles, scripts and the MIT license. It requires a **new** HTML path and refuses to overwrite existing files. The package entry point is the CommonJS flow engine:

```js
const { parse, graph, decimal } = require("./src/engine.js");
const model = graph(parse("A,B,0.125\nB,C,0.1"));
console.log(decimal(model.total.loss)); // 0.025
```

For optional integration QA, make `playwright-core` resolvable by Node and set `BROWSER_EXE` to a local Chromium executable. Set `STUDIO_PATH` to the HTML to verify (default: source index), and `QA_OUT` to a **dedicated disposable folder** for downloads, screenshots and a JSON report (default: `dist/qa`). Run `node tests/browser.cjs`. It loads a real file with networking disabled, tests both locales across 30 widths, exercises touch and desktop interactions, reopens a saved file and compares the rendered SVG against downloaded PNG pixels.

Contributions: keep the layout and arithmetic independent of the DOM, include boundary tests for format changes, update both languages and check a narrow viewport.
