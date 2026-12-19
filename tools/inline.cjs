#!/usr/bin/env node
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const base = path.resolve(__dirname, "..");
const read = name => fs.readFileSync(path.join(base, name), "utf8");
const output = process.argv[2] || "flowatlas.html";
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
