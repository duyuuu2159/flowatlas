#!/usr/bin/env node
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const base = path.resolve(__dirname, "..");
const read = name => fs.readFileSync(path.join(base, name), "utf8");
const usage = "Usage: node tools/inline.cjs [--help | new-output.html]";
function main(args) {
  if (args.length === 1 && ["-h", "--help"].includes(args[0])) {
    console.log(usage);
    return 0;
  }
  if (args.length > 1) throw Error("Expected at most one output path.");
  const output = args.length ? args[0] : "flowatlas.html";
  if (path.extname(output).toLowerCase() !== ".html") throw Error("Choose a new .html file.");
  const scripts = [];
  const html = read("index.html")
    .replace('<link rel="stylesheet" href="src/style.css">', () => "<style>\n" + read("src/style.css") + "</style>")
    .replace(/<script defer src="(src\/[a-z]+\.js)"><\/script>/g, (_, name) => {
      scripts.push("<script>\n" + read(name).replace(/<\/script/ig, "<\\/script") + "</script>");
      return "";
    })
    .replace("</body>", () => scripts.join("\n") + "\n<!--\n" + read("LICENSE") + "-->\n</body>");
  if (scripts.length !== 5 || !html.includes("<style>") || /\b(?:href|src)="src\//.test(html))
    throw Error("Unexpected studio sources; no file written.");
  fs.writeFileSync(output, html, { flag: "wx" });
  console.log(path.resolve(output), Buffer.byteLength(html), "bytes");
  return 0;
}
try {
  process.exitCode = main(process.argv.slice(2));
} catch (error) {
  console.error("flowatlas: " + error.message);
  console.error(usage);
  process.exitCode = 2;
}
